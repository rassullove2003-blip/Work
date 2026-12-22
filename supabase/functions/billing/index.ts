// Edge Function «billing»: оплата тарифов UNIGO через Stripe.
// Действия (POST JSON {action, ...}):
//   checkout {plan}  — ссылка на оплату (Plus/Pro — подписка, Max — разовая оплата после одобрения заявки);
//   portal           — личный кабинет Stripe: смена тарифа, отмена, карты, чеки;
//   setup            — (админ) создать в Stripe товары и цены по таблице plans, настройки кабинета и вебхук;
//   status           — (админ) настроен ли ключ и в каком режиме (тест / боевой).
// Секретный ключ Stripe хранится только в секретах Edge Functions (STRIPE_SECRET_KEY), не в коде и не в приложении.
import { createClient } from 'npm:@supabase/supabase-js@2';

declare const Deno: { env: { get(name: string): string | undefined }; serve(h: (r: Request) => Response | Promise<Response>): void };

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const STRIPE_KEY = Deno.env.get('STRIPE_SECRET_KEY') ?? '';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (message: string, status = 400) => json({ error: message }, status);

type Params = Record<string, string | number | boolean | undefined>;

/** Запрос к Stripe REST API (form-encoded). */
async function stripe<T = any>(method: 'GET' | 'POST', path: string, params: Params = {}): Promise<T> {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) body.append(k, String(v));
  const url = `https://api.stripe.com/v1/${path}${method === 'GET' && [...body].length ? `?${body}` : ''}`;
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${STRIPE_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'POST' ? body : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Stripe: ${data?.error?.message ?? res.status}`);
  return data as T;
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

async function setting(key: string): Promise<any> {
  const { data } = await admin.from('app_settings').select('value').eq('key', key).maybeSingle();
  return data?.value ?? null;
}
async function saveSetting(key: string, value: unknown) {
  await admin.from('app_settings').upsert({ key, value });
}

async function customerFor(userId: string, email: string | undefined): Promise<string> {
  const { data } = await admin.from('billing_customers').select('stripe_customer_id').eq('user_id', userId).maybeSingle();
  if (data) return data.stripe_customer_id;
  const c = await stripe('POST', 'customers', { email, 'metadata[user_id]': userId }, );
  await admin.from('billing_customers').insert({ user_id: userId, stripe_customer_id: c.id });
  return c.id;
}

async function returnUrl(path: string): Promise<string> {
  const web = await setting('web_url');
  if (typeof web !== 'string' || !/^https:\/\//.test(web)) throw new Error('Не указан адрес веб-версии (web_url) — обратитесь к администратору');
  return web.replace(/\/$/, '') + path;
}

async function checkout(userId: string, email: string | undefined, plan: string) {
  const { data: p } = await admin.from('plans').select('*').eq('id', plan).maybeSingle();
  if (!p || p.id === 'free') return fail('Неизвестный тариф');
  if (!p.stripe_price_id) return fail('Оплата этого тарифа ещё не подготовлена администратором', 409);

  if (p.billing === 'one_time') {
    // Max — только после одобрения заявки на сопровождение.
    const { count } = await admin.from('consultation_requests').select('id', { count: 'exact', head: true })
      .eq('user_id', userId).eq('kind', 'max').eq('max_approved', true);
    if (!count) return fail('Сначала оставьте заявку на UNIGO Max — оплата откроется после её одобрения', 403);
  } else {
    // Уже есть подписка — смена тарифа и отмена через личный кабинет Stripe (без двойной оплаты).
    const { data: subs } = await admin.from('entitlements').select('id').eq('user_id', userId)
      .eq('source', 'stripe_subscription').in('status', ['active', 'trialing', 'past_due']);
    if (subs?.length) return portal(userId, 'Подписка уже оформлена — сменить тариф можно в кабинете оплаты');
  }

  const customer = await customerFor(userId, email);
  const params: Params = {
    mode: p.billing === 'monthly' ? 'subscription' : 'payment',
    customer,
    client_reference_id: userId,
    'line_items[0][price]': p.stripe_price_id,
    'line_items[0][quantity]': 1,
    allow_promotion_codes: true,
    locale: 'auto',
    'metadata[user_id]': userId,
    'metadata[plan]': p.id,
    success_url: await returnUrl('/billing-return?result=success'),
    cancel_url: await returnUrl('/billing-return?result=cancel'),
  };
  if (p.billing === 'monthly') {
    params['subscription_data[metadata][user_id]'] = userId;
    params['subscription_data[metadata][plan]'] = p.id;
  } else {
    params['payment_intent_data[metadata][user_id]'] = userId;
    params['payment_intent_data[metadata][plan]'] = p.id;
    params['invoice_creation[enabled]'] = true; // электронный чек
  }
  const session = await stripe('POST', 'checkout/sessions', params);
  return json({ url: session.url, livemode: session.livemode });
}

async function portal(userId: string, message?: string) {
  const { data } = await admin.from('billing_customers').select('stripe_customer_id').eq('user_id', userId).maybeSingle();
  if (!data) return fail('Оплат ещё не было — кабинет оплаты появится после первой оплаты', 404);
  const configuration = await setting('stripe_portal_config');
  const s = await stripe('POST', 'billing_portal/sessions', {
    customer: data.stripe_customer_id,
    return_url: await returnUrl('/plans'),
    configuration: typeof configuration === 'string' ? configuration : undefined,
  });
  return json({ url: s.url, message });
}

/** Админ: товары и цены в Stripe по таблице plans, настройки кабинета, вебхук. Повторный запуск безопасен. */
async function setup() {
  const { data: plans } = await admin.from('plans').select('*').neq('id', 'free').order('rank');
  const result: Record<string, string> = {};
  const productByPlan: Record<string, string> = {};
  for (const p of plans ?? []) {
    const lookup = `unigo_${p.id}_${p.billing}_${p.currency}_${p.price_cents}`;
    const found = await stripe('GET', 'prices', { 'lookup_keys[]': lookup, active: true, limit: 1 });
    let price = found.data?.[0];
    if (!price) {
      const product = await stripe('POST', 'products', { name: p.name, 'metadata[plan]': p.id });
      const params: Params = { product: product.id, currency: p.currency, unit_amount: p.price_cents, lookup_key: lookup, transfer_lookup_key: true, 'metadata[plan]': p.id };
      if (p.billing === 'monthly') params['recurring[interval]'] = 'month';
      price = await stripe('POST', 'prices', params);
    }
    productByPlan[p.id] = typeof price.product === 'string' ? price.product : price.product.id;
    await admin.from('plans').update({ stripe_price_id: price.id, updated_at: new Date().toISOString() }).eq('id', p.id);
    result[p.id] = price.id;
  }

  // Кабинет оплаты: смена Plus ↔ Pro, отмена в конце периода, история счетов, смена карты.
  const portalParams: Params = {
    'business_profile[headline]': 'UNIGO — управление подпиской',
    'features[invoice_history][enabled]': true,
    'features[payment_method_update][enabled]': true,
    'features[subscription_cancel][enabled]': true,
    'features[subscription_cancel][mode]': 'at_period_end',
    'features[subscription_update][enabled]': true,
    'features[subscription_update][proration_behavior]': 'create_prorations',
    'features[subscription_update][default_allowed_updates][0]': 'price',
    default_return_url: await returnUrl('/plans'),
  };
  let i = 0;
  for (const p of (plans ?? []).filter((x) => x.billing === 'monthly')) {
    portalParams[`features[subscription_update][products][${i}][product]`] = productByPlan[p.id];
    portalParams[`features[subscription_update][products][${i}][prices][0]`] = result[p.id];
    i++;
  }
  const existing = await setting('stripe_portal_config');
  const cfg = typeof existing === 'string'
    ? await stripe('POST', `billing_portal/configurations/${existing}`, portalParams)
    : await stripe('POST', 'billing_portal/configurations', portalParams);
  await saveSetting('stripe_portal_config', cfg.id);

  // Вебхук: события проверяются повторным запросом в Stripe, поэтому секрет подписи не нужен.
  const hookUrl = `${SUPABASE_URL}/functions/v1/stripe-webhook`;
  const hooks = await stripe('GET', 'webhook_endpoints', { limit: 100 });
  const events = ['checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated',
    'customer.subscription.deleted', 'invoice.paid', 'invoice.payment_failed', 'charge.refunded'];
  if (!hooks.data.some((h: any) => h.url === hookUrl)) {
    const hp: Params = { url: hookUrl, description: 'UNIGO' };
    events.forEach((e, k) => (hp[`enabled_events[${k}]`] = e));
    await stripe('POST', 'webhook_endpoints', hp);
  }
  return json({ ok: true, mode: STRIPE_KEY.startsWith('sk_live') || STRIPE_KEY.startsWith('rk_live') ? 'live' : 'test', prices: result, webhook: hookUrl });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail('Method not allowed', 405);
  try {
    const auth = req.headers.get('Authorization') ?? '';
    const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: u } = await userClient.auth.getUser();
    if (!u?.user) return fail('Нужно войти в аккаунт', 401);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? '');

    if (action === 'status' || action === 'setup') {
      const { data: isAdmin } = await userClient.rpc('is_admin');
      if (!isAdmin) return fail('Только для администратора', 403);
      if (action === 'status') {
        return json({ configured: !!STRIPE_KEY, mode: !STRIPE_KEY ? null : /^(sk|rk)_live/.test(STRIPE_KEY) ? 'live' : 'test', web_url: await setting('web_url') });
      }
    }
    if (!STRIPE_KEY) return fail('Оплата ещё не подключена: администратор не добавил ключ Stripe', 503);
    if (action === 'setup') return await setup();
    if (action === 'checkout') return await checkout(u.user.id, u.user.email, String(body.plan ?? ''));
    if (action === 'portal') return await portal(u.user.id);
    return fail('Неизвестное действие');
  } catch (e) {
    console.error(e);
    return fail((e as Error).message || 'Ошибка оплаты', 500);
  }
});
