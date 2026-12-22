import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ENTITLEMENT_SOURCE_LABELS, PLAN_FEATURES, formatDateRu, type PlanId } from '@uniitalia/shared';
import { supabase } from '../../lib/supabase';
import {
  billingSetup, billingStatus, getSettings, grantPlan, listPlans, revokeEntitlement, saveSetting, updatePlan, userEntitlements,
  type Entitlement, type Plan,
} from '../../lib/billing';
import { confirmAction, notify } from '../../lib/links';
import { StaffGuard } from '../../components/admin/EditScreen';
import { Button, FilterChip, FormField, LoadingState, Notice, ScreenHeader, SearchInput, Section, ui } from '../../components/ui';
import { colors, font, radius, spacing } from '../../theme';

type UserRow = { user_id: string; email: string; full_name: string | null };

function StripeBlock() {
  const [status, setStatus] = useState<{ configured: boolean; mode: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    billingStatus().then(setStatus).catch((e: Error) => setError(e.message));
  }, []);
  const setup = async () => {
    setBusy(true);
    try {
      const r = await billingSetup();
      notify('Stripe подготовлен', `Режим: ${r.mode === 'live' ? 'боевой' : 'тестовый'}. Цены созданы, вебхук подключён.`);
    } catch (e) {
      notify('Не получилось', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={[ui.card, { gap: spacing.sm }]} testID="stripe-status">
      {error ? (
        <Text style={ui.muted}>Сервер оплаты недоступен: {error}</Text>
      ) : !status ? (
        <Text style={ui.muted}>Проверка…</Text>
      ) : !status.configured ? (
        <>
          <Text style={ui.h3}>Ключ Stripe не добавлен</Text>
          <Text style={ui.muted}>
            Stripe → Developers → API keys → Secret key (в тестовом режиме начинается с sk_test_). Добавьте его в Supabase → Edge Functions → Secrets под именем STRIPE_SECRET_KEY. Ключ не вводится в приложении.
          </Text>
        </>
      ) : (
        <>
          <Text style={ui.h3}>Stripe подключён · {status.mode === 'live' ? 'боевой режим' : 'тестовый режим'}</Text>
          <Text style={ui.muted}>
            {status.mode === 'live' ? 'Платежи настоящие.' : 'Платежи тестовые: деньги не списываются. Для проверки используйте тестовую карту Stripe 4242 4242 4242 4242.'}
          </Text>
          <Button title="Подготовить Stripe (цены, кабинет, вебхук)" icon="construct-outline" onPress={setup} loading={busy} testID="stripe-setup" />
          <Text style={ui.muted}>Нажмите после добавления ключа и после каждого изменения цены. Повторный запуск безопасен.</Text>
        </>
      )}
    </View>
  );
}

function PlanRow({ plan, onSaved }: { plan: Plan; onSaved: () => void }) {
  const [price, setPrice] = useState(String(plan.price_cents / 100));
  const [msgs, setMsgs] = useState(plan.curator_messages_per_month == null ? '' : String(plan.curator_messages_per_month));
  const [reviews, setReviews] = useState(String(plan.monthly_reviews_per_month));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const p = Number(price.replace(',', '.'));
    if (!(p >= 0) || !/^\d+([.,]\d{1,2})?$/.test(price.trim())) return notify('Цена — число, например 5 или 9,99');
    if (msgs.trim() && !/^\d{1,4}$/.test(msgs.trim())) return notify('Лимит сообщений — целое число (пусто — без ограничения)');
    if (!/^\d$|^10$/.test(reviews.trim())) return notify('Проверок в месяц — от 0 до 10');
    setBusy(true);
    try {
      await updatePlan(plan.id, {
        price_cents: Math.round(p * 100),
        curator_messages_per_month: msgs.trim() ? Number(msgs.trim()) : null,
        monthly_reviews_per_month: Number(reviews.trim()),
      });
      notify('Сохранено', Math.round(p * 100) !== plan.price_cents ? 'Цена изменилась — нажмите «Подготовить Stripe», чтобы создать новую цену. Действующие подписки сохранят старую цену.' : undefined);
      onSaved();
    } catch (e) {
      notify('Ошибка', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={[ui.card, { gap: spacing.xs, marginBottom: spacing.md }]}>
      <Text style={ui.h3}>{plan.name}</Text>
      {plan.id !== 'free' ? <FormField label={plan.billing === 'monthly' ? 'Цена в месяц, €' : `Цена за ${plan.access_months ?? 12} мес., €`} value={price} onChangeText={setPrice} keyboardType="decimal-pad" /> : null}
      <FormField label="Сообщений куратору в месяц (пусто — без ограничения)" value={msgs} onChangeText={setMsgs} keyboardType="number-pad" />
      <FormField label="Ежемесячных проверок" value={reviews} onChangeText={setReviews} keyboardType="number-pad" />
      <Button title="Сохранить" variant="outline" onPress={save} loading={busy} />
    </View>
  );
}

function GrantBlock() {
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<UserRow[]>([]);
  const [picked, setPicked] = useState<UserRow | null>(null);
  const [ents, setEnts] = useState<Entitlement[]>([]);
  const [plan, setPlan] = useState<PlanId>('plus');
  const [days, setDays] = useState('30');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2 || !supabase) return;
    const t = setTimeout(async () => {
      const { data } = await supabase!.rpc('admin_list_users', { search: q.trim() });
      setUsers(((data ?? []) as UserRow[]).slice(0, 8));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const loadEnts = useCallback((u: UserRow) => userEntitlements(u.user_id).then(setEnts).catch(() => setEnts([])), []);
  const pick = (u: UserRow) => {
    setPicked(u);
    loadEnts(u);
  };

  const grant = async () => {
    if (!picked) return;
    if (days.trim() && !/^\d{1,4}$/.test(days.trim())) return notify('Срок — число дней (пусто — без срока)');
    const d = days.trim() ? Number(days.trim()) : null;
    if (!(await confirmAction('Выдать тариф?', `${picked.email}: ${PLAN_FEATURES[plan].title}, ${d ? `${d} дн.` : 'без срока'}`, 'Выдать'))) return;
    setBusy(true);
    try {
      await grantPlan(picked.user_id, plan, d, note);
      setNote('');
      loadEnts(picked);
      notify('Тариф выдан', 'Студент получил уведомление.');
    } catch (e) {
      notify('Ошибка', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[ui.card, { gap: spacing.sm }]} testID="grant-plan">
      <SearchInput value={q} onChangeText={setQ} placeholder="Email или имя студента" onClear={() => setQ('')} />
      {(q.trim().length < 2 ? [] : users).map((u) => (
        <FilterChip key={u.user_id} label={`${u.full_name || 'Без имени'} · ${u.email}`} selected={picked?.user_id === u.user_id} onPress={() => pick(u)} />
      ))}
      {picked ? (
        <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
          <Text style={styles.label}>{picked.email}</Text>
          {ents.length ? (
            ents.map((e) => (
              <View key={e.id} style={styles.ent}>
                <Text style={[ui.body, { flex: 1 }]}>
                  {PLAN_FEATURES[e.plan].title} · {ENTITLEMENT_SOURCE_LABELS[e.source]} · {e.status}
                  {e.expires_at ? ` · до ${formatDateRu(e.expires_at)}` : ' · без срока'}
                </Text>
                {e.source === 'admin' && e.status === 'active' ? (
                  <Button
                    title="Отозвать"
                    variant="ghost"
                    onPress={async () => {
                      if (!(await confirmAction('Отозвать тариф?', 'Доступ закончится сразу.', 'Отозвать'))) return;
                      revokeEntitlement(e.id).then(() => loadEnts(picked)).catch((err: Error) => notify('Ошибка', err.message));
                    }}
                  />
                ) : null}
              </View>
            ))
          ) : (
            <Text style={ui.muted}>Платных тарифов нет (Free).</Text>
          )}
          <View style={ui.wrap}>
            {(['plus', 'pro', 'max'] as PlanId[]).map((p) => (
              <FilterChip key={p} label={PLAN_FEATURES[p].title} selected={plan === p} onPress={() => setPlan(p)} />
            ))}
          </View>
          <FormField label="Срок, дней (пусто — без срока)" value={days} onChangeText={setDays} keyboardType="number-pad" />
          <FormField label="Комментарий (например, «оплата наличными», «промо»)" value={note} onChangeText={setNote} maxLength={500} />
          <Button title="Выдать тариф" icon="gift-outline" onPress={grant} loading={busy} testID="grant-submit" />
        </View>
      ) : null}
    </View>
  );
}

function Billing() {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [links, setLinks] = useState({ web_url: '', telegram_url: '', whatsapp_url: '' });

  const load = useCallback(() => {
    listPlans().then(setPlans).catch((e: Error) => notify('Ошибка', e.message));
    getSettings()
      .then((s) => {
        setSettings(s);
        setLinks({
          web_url: typeof s.web_url === 'string' ? s.web_url : '',
          telegram_url: typeof s.telegram_url === 'string' ? s.telegram_url : '',
          whatsapp_url: typeof s.whatsapp_url === 'string' ? s.whatsapp_url : '',
        });
      })
      .catch((e: Error) => notify('Ошибка', e.message));
  }, []);
  useFocusEffect(load);

  if (!plans || !settings) return <LoadingState />;
  const enforced = settings.enforce_plans === true;

  const toggleEnforce = async () => {
    const ok = await confirmAction(
      enforced ? 'Выключить ограничения?' : 'Включить ограничения тарифов?',
      enforced
        ? 'Все функции снова станут доступны всем пользователям.'
        : 'Пользователи Free потеряют доступ к трекеру, документам, напоминаниям и чату с куратором. Включайте, когда оплата работает по-настоящему.',
      enforced ? 'Выключить' : 'Включить',
    );
    if (!ok) return;
    saveSetting('enforce_plans', !enforced).then(load).catch((e: Error) => notify('Ошибка', e.message));
  };

  const saveLinks = async () => {
    for (const [k, v] of Object.entries(links)) {
      if (v.trim() && !/^https:\/\//.test(v.trim())) return notify('Ссылки должны начинаться с https://');
      await saveSetting(k, v.trim()).catch((e: Error) => notify('Ошибка', e.message));
    }
    notify('Сохранено');
    load();
  };

  return (
    <View style={ui.screen}>
      <ScreenHeader title="Тарифы и оплата" back />
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <Section title="Stripe">
          <StripeBlock />
        </Section>

        <Section title="Ограничения тарифов">
          <View style={[ui.card, { gap: spacing.sm }]}>
            <Text style={ui.h3}>{enforced ? 'Включены' : 'Выключены — всё открыто для всех'}</Text>
            <Text style={ui.muted}>Проверка выполняется на сервере: при включении Free не сможет сохранять вузы, вести заявки, загружать документы, получать напоминания и писать куратору.</Text>
            <Button title={enforced ? 'Выключить ограничения' : 'Включить ограничения'} variant={enforced ? 'outline' : 'danger'} onPress={toggleEnforce} testID="toggle-enforce" />
          </View>
        </Section>

        <Section title="Выдать тариф вручную">
          <GrantBlock />
        </Section>

        <Section title="Цены и лимиты">
          {plans.map((p) => (
            <PlanRow key={`${p.id}-${p.price_cents}-${p.curator_messages_per_month}-${p.monthly_reviews_per_month}`} plan={p} onSaved={load} />
          ))}
        </Section>

        <Section title="Ссылки">
          <View style={ui.card}>
            <FormField label="Адрес веб-версии (сюда Stripe возвращает после оплаты)" value={links.web_url} onChangeText={(v) => setLinks({ ...links, web_url: v })} autoCapitalize="none" placeholder="https://…" />
            <FormField label="Telegram для UNIGO Max" value={links.telegram_url} onChangeText={(v) => setLinks({ ...links, telegram_url: v })} autoCapitalize="none" placeholder="https://t.me/…" />
            <FormField label="WhatsApp" value={links.whatsapp_url} onChangeText={(v) => setLinks({ ...links, whatsapp_url: v })} autoCapitalize="none" placeholder="https://wa.me/…" />
            <Button title="Сохранить ссылки" variant="outline" onPress={saveLinks} />
          </View>
        </Section>
        <View style={{ marginTop: spacing.lg }}>
          <Notice text="Промокоды создаются в Stripe → Product catalog → Coupons; студент вводит их на странице оплаты." />
        </View>
      </ScrollView>
    </View>
  );
}

export default function BillingRoute() {
  return (
    <StaffGuard adminOnly title="Тарифы и оплата">
      <Billing />
    </StaffGuard>
  );
}

const styles = StyleSheet.create({
  label: { ...font.bodyBold, color: colors.text },
  ent: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, paddingBottom: 4, borderRadius: radius.sm },
});
