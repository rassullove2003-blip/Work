// Edge Function «stripe-webhook»: события оплаты от Stripe.
// Тело запроса не используется как источник правды: по id события мы заново запрашиваем
// событие и объекты в Stripe своим секретным ключом. Поддельный запрос ничего не изменит.
import { createClient } from 'npm:@supabase/supabase-js@2';

declare const Deno: { env: { get(name: string): string | undefined }; serve(h: (r: Request) => Response | Promise<Response>): void };

const STRIPE_KEY = Deno.env.get('STRIPE_SECRET_KEY') ?? '';
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

async function stripe<T = any>(path: string): Promise<T> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, { headers: { Authorization: `Bearer ${STRIPE_KEY}` } });
  const data = await res.json();
  if (!res.ok) throw new Error(`Stripe: ${data?.error?.message ?? res.status}`);
  return data as T;
}

const iso = (sec: number | null | undefined) => (sec ? new Date(sec * 1000).toISOString() : null);
const idOf = (x: any): string | null => (x == null ? null : typeof x === 'string' ? x : x.id ?? null);

async function userByCustomer(customer: string | null, fallback?: string | null): Promise<string | null> {
  if (customer) {
    const { data } = await admin.from('billing_customers').select('user_id').eq('stripe_customer_id', customer).maybeSingle();
    if (data) return data.user_id;
  }
  return fallback ?? null;
}

async function planByPrice(priceId: string | null, fallback?: string | null): Promise<string | null> {
  if (priceId) {
    const { data } = await admin.from('plans').select('id').eq('stripe_price_id', priceId).maybeSingle();
    if (data) return data.id;
    const price = await stripe(`prices/${priceId}`);
    if (price?.metadata?.plan) return price.metadata.plan;
  }
  return fallback ?? null;
}

async function notify(userId: string, title: string, body: string) {
  await admin.from('notifications').insert({ user_id: userId, kind: 'status', title, body, link: '/plans', send_at: new Date().toISOString() });
}

const SUB_STATUS: Record<string, string> = {
  active: 'active', trialing: 'trialing', past_due: 'past_due', unpaid: 'unpaid', incomplete: 'incomplete',
  incomplete_expired: 'canceled', canceled: 'canceled', paused: 'canceled',
};

async function syncSubscription(subId: string) {
  const sub = await stripe(`subscriptions/${subId}`);
  const item = sub.items?.data?.[0];
  const userId = await userByCustomer(idOf(sub.customer), sub.metadata?.user_id);
  const plan = await planByPrice(idOf(item?.price), sub.metadata?.plan);
  if (!userId || !plan) throw new Error(`subscription ${subId}: не найден пользователь или тариф`);
  const periodEnd = item?.current_period_end ?? sub.current_period_end;
  const status = SUB_STATUS[sub.status] ?? 'canceled';
  const { data: before } = await admin.from('entitlements').select('status, plan').eq('stripe_subscription_id', subId).maybeSingle();
  const row = {
    user_id: userId, plan, source: 'stripe_subscription', status,
    starts_at: iso(sub.start_date) ?? new Date().toISOString(),
    expires_at: status === 'canceled' ? iso(sub.ended_at) ?? new Date().toISOString() : iso(periodEnd),
    cancel_at_period_end: !!sub.cancel_at_period_end || !!sub.cancel_at,
    stripe_subscription_id: subId, updated_at: new Date().toISOString(),
  };
  const { error } = await admin.from('entitlements').upsert(row, { onConflict: 'stripe_subscription_id' });
  if (error) throw error;
  const { data: p } = await admin.from('plans').select('name').eq('id', plan).maybeSingle();
  if (['active', 'trialing'].includes(status) && (before?.status !== status || before?.plan !== plan)) {
    await notify(userId, `Тариф ${p?.name ?? plan} подключён`, 'Подписка оформлена. Продлевается автоматически, отменить можно в разделе «Тарифы».');
  } else if (status === 'canceled' && before?.status !== 'canceled') {
    await notify(userId, `Подписка ${p?.name ?? plan} завершена`, 'Доступ к платным функциям закончился. Оформить снова можно в разделе «Тарифы».');
  }
}

async function onCheckoutCompleted(sessionId: string) {
  const s = await stripe(`checkout/sessions/${sessionId}`);
  const userId = await userByCustomer(idOf(s.customer), s.client_reference_id ?? s.metadata?.user_id);
  if (!userId) throw new Error(`session ${sessionId}: пользователь не найден`);
  if (s.mode === 'subscription' && s.subscription) return syncSubscription(idOf(s.subscription)!);
  if (s.mode !== 'payment' || s.payment_status !== 'paid') return;

  const plan = s.metadata?.plan as string;
  const { data: p } = await admin.from('plans').select('*').eq('id', plan).maybeSingle();
  if (!p) throw new Error(`session ${sessionId}: тариф ${plan} не найден`);
  const { data: done } = await admin.from('entitlements').select('id').eq('stripe_checkout_session_id', sessionId).maybeSingle();
  if (done) return; // событие уже обработано (повторная доставка)
  const expires = new Date();
  expires.setMonth(expires.getMonth() + (p.access_months ?? 12));
  await admin.from('entitlements').upsert({
    user_id: userId, plan, source: 'stripe_payment', status: 'active', expires_at: expires.toISOString(),
    stripe_checkout_session_id: sessionId, note: 'Разовая оплата',
  }, { onConflict: 'stripe_checkout_session_id' });

  let receipt: string | null = null;
  if (s.invoice) receipt = (await stripe(`invoices/${idOf(s.invoice)}`)).hosted_invoice_url ?? null;
  if (!receipt && s.payment_intent) {
    const pi = await stripe(`payment_intents/${idOf(s.payment_intent)}?expand[]=latest_charge`);
    receipt = pi.latest_charge?.receipt_url ?? null;
  }
  await admin.from('payments').upsert({
    user_id: userId, plan, amount_cents: s.amount_total ?? 0, currency: s.currency ?? 'eur', status: 'paid',
    description: `${p.name} — ${p.access_months ?? 12} мес. сопровождения`, stripe_checkout_session_id: sessionId,
    stripe_payment_intent_id: idOf(s.payment_intent), receipt_url: receipt, livemode: !!s.livemode,
  }, { onConflict: 'stripe_checkout_session_id' });
  await notify(userId, `Оплата ${p.name} получена`, 'Спасибо! Куратор свяжется с вами. Чек — в разделе «Тарифы».');
}

async function onInvoice(invoiceId: string, failed: boolean) {
  const inv = await stripe(`invoices/${invoiceId}`);
  const subId = idOf(inv.parent?.subscription_details?.subscription) ?? idOf(inv.subscription);
  if (!subId) return; // разовые оплаты учитываются в checkout.session.completed
  const userId = await userByCustomer(idOf(inv.customer));
  if (!userId) throw new Error(`invoice ${invoiceId}: пользователь не найден`);
  const line = inv.lines?.data?.[0];
  const priceId = idOf(line?.pricing?.price_details?.price) ?? idOf(line?.price);
  const plan = await planByPrice(priceId, inv.parent?.subscription_details?.metadata?.plan);
  await admin.from('payments').upsert({
    user_id: userId, plan, amount_cents: failed ? inv.amount_due ?? 0 : inv.amount_paid ?? 0, currency: inv.currency ?? 'eur',
    status: failed ? 'failed' : 'paid', description: line?.description ?? 'Подписка UNIGO', stripe_invoice_id: invoiceId,
    receipt_url: inv.hosted_invoice_url ?? null, livemode: !!inv.livemode,
  }, { onConflict: 'stripe_invoice_id' });
  if (failed) await notify(userId, 'Не удалось списать оплату подписки', 'Проверьте карту в кабинете оплаты (раздел «Тарифы»). Stripe попробует ещё раз.');
  await syncSubscription(subId);
}

async function onRefund(chargeId: string) {
  const ch = await stripe(`charges/${chargeId}`);
  if (!ch.refunded) return;
  const pi = idOf(ch.payment_intent);
  if (pi) await admin.from('payments').update({ status: 'refunded' }).eq('stripe_payment_intent_id', pi);
  const inv = idOf(ch.invoice);
  if (inv) await admin.from('payments').update({ status: 'refunded' }).eq('stripe_invoice_id', inv);
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok');
  if (!STRIPE_KEY) return new Response('not configured', { status: 503 });
  let id = '';
  try {
    id = String((await req.json())?.id ?? '');
  } catch { /* пусто */ }
  if (!/^evt_[A-Za-z0-9]+$/.test(id)) return new Response('bad request', { status: 400 });
  try {
    const ev = await stripe(`events/${id}`); // подлинное событие из Stripe
    const obj = ev.data?.object ?? {};
    switch (ev.type) {
      case 'checkout.session.completed': await onCheckoutCompleted(obj.id); break;
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': await syncSubscription(obj.id); break;
      case 'invoice.paid': await onInvoice(obj.id, false); break;
      case 'invoice.payment_failed': await onInvoice(obj.id, true); break;
      case 'charge.refunded': await onRefund(obj.id); break;
    }
    return new Response(JSON.stringify({ received: true }), { headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    console.error(id, e);
    return new Response('error', { status: 500 }); // Stripe повторит доставку
  }
});
