import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  ENTITLEMENT_SOURCE_LABELS, PAYMENT_STATUS_LABELS, PLAN_FEATURES, PLAN_ORDER, PLAN_RANK, formatDateRu, formatPrice,
  planPriceLabel, type PlanId,
} from '@uniitalia/shared';
import { useAuth } from '../lib/auth';
import { listPayments, openBillingPortal, startCheckout, useBilling, type Payment, type Plan } from '../lib/billing';
import { notify, openOfficial } from '../lib/links';
import { Button, ErrorState, LoadingState, Notice, ScreenHeader, Section, ui } from '../components/ui';
import { colors, font, radius, spacing } from '../theme';

function PlanCard({ plan, current, onChoose, busy }: { plan: Plan; current: boolean; onChoose: () => void; busy: boolean }) {
  const f = PLAN_FEATURES[plan.id];
  const highlight = plan.id === 'pro';
  let action: React.ReactNode = null;
  if (current) action = <View style={styles.currentBadge}><Text style={styles.currentText}>Ваш тариф</Text></View>;
  else if (plan.id === 'max') action = <Button title="Подробнее о Max" icon="arrow-forward" variant="outline" onPress={() => router.push('/max' as never)} testID="plan-max" />;
  else if (plan.id !== 'free') action = <Button title={`Оформить ${f.title}`} onPress={onChoose} loading={busy} testID={`plan-buy-${plan.id}`} />;

  return (
    <View style={[styles.card, highlight && styles.cardHighlight]} testID={`plan-${plan.id}`}>
      <View style={[ui.row, { justifyContent: 'space-between', alignItems: 'flex-start' }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.planName}>{f.title}</Text>
          <Text style={ui.muted}>{f.tagline}</Text>
        </View>
        <Text style={styles.price}>{planPriceLabel(plan)}</Text>
      </View>
      {f.includes ? <Text style={styles.includes}>Всё из {PLAN_FEATURES[f.includes].title}, а также:</Text> : null}
      <View style={{ gap: 6 }}>
        {f.items.map((it) => (
          <View key={it} style={styles.item}>
            <Ionicons name="checkmark-circle" size={18} color={colors.secondary} />
            <Text style={[ui.body, { flex: 1 }]}>{it}</Text>
          </View>
        ))}
      </View>
      {plan.id === 'plus' || plan.id === 'pro' ? (
        <Text style={ui.muted}>
          Сообщений куратору в месяц: {plan.curator_messages_per_month ?? 'без ограничения'}
          {plan.monthly_reviews_per_month ? ` · проверок в месяц: ${plan.monthly_reviews_per_month}` : ''}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

function PaymentsHistory() {
  const [items, setItems] = useState<Payment[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      listPayments().then(setItems).catch(() => setItems([]));
    }, []),
  );
  if (!items) return <Text style={ui.muted}>Загрузка…</Text>;
  if (!items.length) return <Text style={ui.muted}>Платежей пока нет.</Text>;
  return (
    <View style={{ gap: spacing.sm }} testID="payments">
      {items.map((p) => (
        <View key={p.id} style={styles.payment}>
          <View style={{ flex: 1 }}>
            <Text style={ui.body}>{p.description ?? 'Оплата UNIGO'}</Text>
            <Text style={ui.muted}>
              {new Date(p.created_at).toLocaleDateString('ru-RU')} · {PAYMENT_STATUS_LABELS[p.status] ?? p.status}
              {!p.livemode ? ' · тестовый платёж' : ''}
            </Text>
          </View>
          <Text style={styles.amount}>{formatPrice(p.amount_cents, p.currency)}</Text>
          {p.receipt_url ? (
            <Pressable onPress={() => openOfficial(p.receipt_url)} accessibilityRole="link" hitSlop={8}>
              <Text style={styles.link}>Чек</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export default function PlansScreen() {
  const auth = useAuth();
  const billing = useBilling(!!auth.userId);
  const [busy, setBusy] = useState<string | null>(null);

  if (billing.loading) return <LoadingState />;
  if (billing.error && !billing.plans.length) return <ErrorState onRetry={billing.reload} details={billing.error} />;

  const me = billing.me;
  const current: PlanId = me?.plan ?? 'free';
  const active = (me?.entitlements ?? []).filter((e) => ['active', 'trialing', 'past_due'].includes(e.status) && (!e.expires_at || e.expires_at > new Date().toISOString()));
  const sub = active.find((e) => e.source === 'stripe_subscription');

  const choose = async (plan: PlanId) => {
    if (!auth.userId) return router.push('/auth');
    setBusy(plan);
    try {
      const msg = await startCheckout(plan);
      if (msg) notify(msg);
    } catch (e) {
      notify('Оплата недоступна', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const portal = async () => {
    setBusy('portal');
    try {
      await openBillingPortal();
    } catch (e) {
      notify('Не удалось открыть', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={ui.screen}>
      <ScreenHeader title="Тарифы" back />
      <ScrollView contentContainerStyle={ui.content}>
        {auth.userId && me ? (
          <View style={[ui.card, { gap: spacing.sm }]} testID="my-plan">
            <Text style={styles.caption}>ВАШ ТАРИФ</Text>
            <Text style={ui.h2}>{PLAN_FEATURES[current].title}</Text>
            {active.map((e) => (
              <Text key={e.id} style={ui.muted}>
                {PLAN_FEATURES[e.plan].title} · {ENTITLEMENT_SOURCE_LABELS[e.source]}
                {e.expires_at ? ` · ${e.cancel_at_period_end ? 'закончится' : e.source === 'stripe_subscription' ? 'продлится' : 'до'} ${formatDateRu(e.expires_at)}` : ' · без срока'}
                {e.status === 'past_due' ? ' · не удалось списать оплату' : ''}
              </Text>
            ))}
            {current !== 'free' && me.curator_messages_limit !== 0 ? (
              <Text style={ui.muted}>
                Сообщений куратору в этом месяце: {me.curator_messages_used}
                {me.curator_messages_limit != null ? ` из ${me.curator_messages_limit}` : ''}
              </Text>
            ) : null}
            {me.has_customer ? (
              <Button
                title={sub ? 'Управлять подпиской' : 'Кабинет оплаты и чеки'}
                icon="card-outline"
                variant="outline"
                onPress={portal}
                loading={busy === 'portal'}
                testID="billing-portal"
              />
            ) : null}
            {sub ? <Text style={ui.muted}>В кабинете оплаты можно сменить Plus ↔ Pro, отменить подписку (доступ останется до конца оплаченного месяца), поменять карту и скачать чеки.</Text> : null}
            {PLAN_RANK[current] >= PLAN_RANK.pro ? (
              <Button title="Ежемесячная проверка документов" icon="clipboard-outline" variant="ghost" onPress={() => router.push('/reviews' as never)} />
            ) : null}
          </View>
        ) : null}

        {me && !me.enforced ? (
          <View style={{ marginTop: spacing.md }}>
            <Notice text="Сейчас все функции приложения открыты для всех: ограничения тарифов включатся, когда заработает оплата." />
          </View>
        ) : null}

        <Section title="Сравнение тарифов">
          <View style={{ gap: spacing.md }}>
            {PLAN_ORDER.map((id) => {
              const plan = billing.plans.find((p) => p.id === id);
              return plan ? <PlanCard key={id} plan={plan} current={!!me && current === id} onChoose={() => choose(id)} busy={busy === id} /> : null;
            })}
          </View>
          <Text style={[ui.muted, { marginTop: spacing.md }]}>
            Оплата проходит на защищённой странице Stripe — данные карты не попадают в UNIGO. Промокод можно ввести на странице оплаты. Подписка продлевается автоматически, отменить можно в любой момент.
          </Text>
        </Section>

        {auth.userId ? (
          <Section title="История платежей">
            <PaymentsHistory />
          </Section>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  cardHighlight: { borderColor: colors.secondary, borderWidth: 2 },
  planName: { ...font.h3, color: colors.text },
  price: { ...font.bodyBold, color: colors.primaryDark },
  includes: { ...font.small, fontWeight: '700', color: colors.text },
  item: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  currentBadge: { alignSelf: 'flex-start', backgroundColor: colors.secondarySoft, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 6 },
  currentText: { ...font.small, fontWeight: '700', color: colors.primaryDark },
  caption: { ...font.caption, color: colors.primaryDark },
  payment: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, paddingBottom: spacing.sm },
  amount: { ...font.bodyBold, color: colors.text },
  link: { ...font.small, fontWeight: '700', color: colors.primaryDark },
});
