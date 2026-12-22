import React, { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COUNTRIES, ENGLISH_LEVELS, HELP_TYPES, MAX_DISCLAIMER, PLAN_FEATURES, planPriceLabel } from '@uniitalia/shared';
import { useAuth } from '../lib/auth';
import { getSetting, myMaxRequests, startCheckout, submitMaxRequest, useBilling, type MyRequest } from '../lib/billing';
import { notify, openOfficial } from '../lib/links';
import { PROFILE_LEVELS } from '../lib/profileOptions';
import { ProgressBar } from '../components/ApplicationCard';
import { Button, FilterChip, FormField, LoadingState, Notice, ScreenHeader, Section, ui } from '../components/ui';
import { colors, font, radius, spacing } from '../theme';

const STATUS: Record<MyRequest['status'], string> = { new: 'Получена, ждёт рассмотрения', in_progress: 'Рассматривается куратором', closed: 'Рассмотрена' };
const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

function MaxForm({ userId, onSent }: { userId: string | null; onSent: () => void }) {
  const [step, setStep] = useState(0);
  const [f, setF] = useState({ name: '', age: '', country: '', contact: '', education_level: '', desired_level: '', field: '', english_level: '', budget: '', target_year: '', comment: '' });
  const [countries, setCountries] = useState<string[]>([]);
  const [help, setHelp] = useState<string[]>([]);
  const [scholarship, setScholarship] = useState<boolean | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });

  const next = () => {
    if (step === 0) {
      if (!f.name.trim()) return notify('Укажите имя');
      if (f.contact.trim().length < 3) return notify('Укажите телефон, Telegram или email');
      if (f.age.trim() && !/^\d{2}$/.test(f.age.trim())) return notify('Возраст — числом, например 18');
    }
    setStep(step + 1);
  };

  const send = async () => {
    if (!consent) return notify('Нужно согласие на обработку данных');
    setBusy(true);
    try {
      await submitMaxRequest(userId, {
        name: f.name.trim(),
        age: f.age.trim() ? Number(f.age.trim()) : null,
        country: f.country.trim(),
        contact: f.contact.trim(),
        education_level: f.education_level.trim(),
        desired_level: f.desired_level,
        preferred_countries: countries,
        field: f.field.trim(),
        english_level: f.english_level,
        budget: f.budget.trim(),
        target_year: f.target_year.trim(),
        needs_scholarship: scholarship,
        help_types: help,
        comment: f.comment,
      });
      notify('Заявка отправлена', 'Куратор рассмотрит её и свяжется с вами по указанному контакту. Статус заявки виден на этой странице.');
      onSent();
    } catch (e) {
      notify('Не отправлено', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const steps = ['О вас', 'Образование', 'Планы', 'Чем помочь'];
  return (
    <View style={[ui.card, { gap: spacing.sm }]} testID="max-form">
      <Text style={ui.muted}>Шаг {step + 1} из {steps.length}: {steps[step]}</Text>
      <ProgressBar value={Math.round(((step + 1) / steps.length) * 100)} />
      <View style={{ marginTop: spacing.md }}>
        {step === 0 ? (
          <>
            <FormField label="Имя *" value={f.name} onChangeText={set('name')} autoComplete="name" maxLength={120} testID="max-name" />
            <FormField label="Возраст" value={f.age} onChangeText={set('age')} keyboardType="number-pad" maxLength={2} />
            <FormField label="Страна проживания" value={f.country} onChangeText={set('country')} placeholder="Казахстан" maxLength={80} />
            <FormField label="Телефон, Telegram или email *" value={f.contact} onChangeText={set('contact')} autoCapitalize="none" maxLength={200} testID="max-contact" />
          </>
        ) : step === 1 ? (
          <>
            <FormField label="Текущий уровень образования" value={f.education_level} onChangeText={set('education_level')} placeholder="11 класс / колледж / бакалавр" maxLength={80} />
            <Text style={styles.label}>Куда хотите поступать</Text>
            <View style={ui.wrap}>
              {PROFILE_LEVELS.map((l) => (
                <FilterChip key={l.id} label={l.ru} selected={f.desired_level === l.ru} onPress={() => set('desired_level')(f.desired_level === l.ru ? '' : l.ru)} />
              ))}
            </View>
            <Text style={styles.label}>Уровень английского</Text>
            <View style={ui.wrap}>
              {ENGLISH_LEVELS.map((l) => (
                <FilterChip key={l} label={l} selected={f.english_level === l} onPress={() => set('english_level')(f.english_level === l ? '' : l)} />
              ))}
            </View>
          </>
        ) : step === 2 ? (
          <>
            <Text style={styles.label}>Предпочитаемые страны</Text>
            <View style={ui.wrap}>
              {COUNTRIES.map((c) => (
                <FilterChip key={c.code} label={`${c.flag} ${c.ru}`} selected={countries.includes(c.code)} onPress={() => setCountries(toggle(countries, c.code))} />
              ))}
            </View>
            <View style={{ height: spacing.md }} />
            <FormField label="Интересующие специальности" value={f.field} onChangeText={set('field')} placeholder="Экономика, IT…" maxLength={200} />
            <FormField label="Бюджет на обучение и жизнь в год" value={f.budget} onChangeText={set('budget')} placeholder="например, €8 000" maxLength={80} />
            <FormField label="Желаемый год поступления" value={f.target_year} onChangeText={set('target_year')} placeholder="2027" maxLength={20} />
            <Text style={styles.label}>Нужна ли стипендия?</Text>
            <View style={ui.wrap}>
              <FilterChip label="Да" selected={scholarship === true} onPress={() => setScholarship(scholarship === true ? null : true)} />
              <FilterChip label="Нет" selected={scholarship === false} onPress={() => setScholarship(scholarship === false ? null : false)} />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.label}>Какая помощь нужна</Text>
            <View style={ui.wrap}>
              {HELP_TYPES.map((h) => (
                <FilterChip key={h} label={h} selected={help.includes(h)} onPress={() => setHelp(toggle(help, h))} />
              ))}
            </View>
            <View style={{ height: spacing.md }} />
            <FormField label="Комментарий" value={f.comment} onChangeText={set('comment')} multiline maxLength={2000} placeholder="Что важно знать куратору" />
            <FilterChip
              label="Согласен(на) на обработку данных для связи со мной"
              icon={consent ? 'checkbox' : 'square-outline'}
              selected={consent}
              onPress={() => setConsent(!consent)}
            />
          </>
        )}
      </View>
      <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
        {step < steps.length - 1 ? (
          <Button title="Дальше" icon="arrow-forward" onPress={next} testID="max-next" />
        ) : (
          <Button title="Отправить заявку" icon="send" onPress={send} loading={busy} testID="max-send" />
        )}
        {step > 0 ? <Button title="Назад" variant="outline" onPress={() => setStep(step - 1)} /> : null}
      </View>
    </View>
  );
}

export default function MaxScreen() {
  const auth = useAuth();
  const billing = useBilling(!!auth.userId);
  const [requests, setRequests] = useState<MyRequest[] | null>(null);
  const [telegram, setTelegram] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (auth.userId) myMaxRequests(auth.userId).then(setRequests).catch(() => setRequests([]));
    else setRequests([]);
    getSetting<string>('telegram_url').then((v) => setTelegram(typeof v === 'string' && v ? v : null)).catch(() => {});
  }, [auth.userId]);
  useFocusEffect(load);

  if (billing.loading || !requests) return <LoadingState />;
  const plan = billing.plans.find((p) => p.id === 'max');
  const isMax = billing.me?.plan === 'max';
  const approved = !!billing.me?.max_approved;

  const pay = async () => {
    setBusy(true);
    try {
      await startCheckout('max');
    } catch (e) {
      notify('Оплата недоступна', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader title="UNIGO Max" back />
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Text style={styles.heroCaption}>ИНДИВИДУАЛЬНОЕ СОПРОВОЖДЕНИЕ</Text>
          <Text style={styles.heroTitle}>Поступление от А до Я вместе с куратором</Text>
          {plan ? <Text style={styles.heroPrice}>{planPriceLabel(plan)}</Text> : null}
          <Text style={styles.heroText}>Личная стратегия, подбор вузов и стипендий, документы, подача, виза и поддержка после приезда.</Text>
        </View>

        {isMax ? (
          <View style={[ui.card, { marginTop: spacing.lg, gap: spacing.sm }]} testID="max-active">
            <Text style={ui.h3}>Сопровождение подключено</Text>
            <Text style={ui.muted}>Все функции Pro доступны на 12 месяцев. Куратор свяжется с вами.</Text>
            {telegram ? (
              <Button title="Открыть чат в Telegram" icon="paper-plane-outline" onPress={() => openOfficial(telegram)} testID="max-telegram" />
            ) : (
              <Text style={ui.muted}>Ссылка на Telegram-чат появится здесь после назначения куратора.</Text>
            )}
            <Button title="Чат с куратором в приложении" icon="chatbubbles-outline" variant="outline" onPress={() => router.push('/chat' as never)} />
          </View>
        ) : null}

        <Section title="Что входит">
          <View style={[ui.card, { gap: 8 }]}>
            {PLAN_FEATURES.max.items.map((it) => (
              <View key={it} style={styles.item}>
                <Ionicons name="checkmark-circle" size={18} color={colors.secondary} />
                <Text style={[ui.body, { flex: 1 }]}>{it}</Text>
              </View>
            ))}
          </View>
          <View style={{ marginTop: spacing.md }}>
            <Notice tone="warning" text={MAX_DISCLAIMER} />
          </View>
        </Section>

        {!isMax ? (
          <Section title="Как начать">
            <View style={[ui.card, { gap: spacing.sm }]}>
              <Text style={ui.body}>1. Оставьте заявку — это бесплатно.</Text>
              <Text style={ui.body}>2. Куратор свяжется с вами и проведёт знакомство.</Text>
              <Text style={ui.body}>3. После одобрения заявки здесь откроется оплата.</Text>
            </View>

            {requests.length ? (
              <View style={[ui.card, { marginTop: spacing.md, gap: 4 }]} testID="max-request-status">
                <Text style={styles.caption}>ВАША ЗАЯВКА</Text>
                <Text style={ui.body}>от {new Date(requests[0].created_at).toLocaleDateString('ru-RU')}</Text>
                <Text style={[ui.body, { fontWeight: '700' }]}>{approved ? 'Одобрена — можно оплатить' : STATUS[requests[0].status]}</Text>
              </View>
            ) : null}

            {approved ? (
              <Button title={`Оплатить UNIGO Max${plan ? ` — ${planPriceLabel(plan)}` : ''}`} icon="card-outline" onPress={pay} loading={busy} style={{ marginTop: spacing.md }} testID="max-pay" />
            ) : null}

            {!approved && (showForm || !requests.length) ? (
              <View style={{ marginTop: spacing.md }}>
                <MaxForm
                  userId={auth.userId}
                  onSent={() => {
                    setShowForm(false);
                    load();
                  }}
                />
                {!auth.userId ? <Text style={[ui.muted, { marginTop: spacing.sm }]}>Войдите в аккаунт, чтобы видеть статус заявки в приложении.</Text> : null}
              </View>
            ) : !approved ? (
              <Button title="Отправить новую заявку" variant="ghost" onPress={() => setShowForm(true)} style={{ marginTop: spacing.sm }} />
            ) : null}
          </Section>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primary, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.sm },
  heroCaption: { ...font.caption, color: colors.secondary },
  heroTitle: { ...font.h2, color: '#FFFFFF' },
  heroPrice: { ...font.bodyBold, color: '#FFFFFF', fontSize: 20 },
  heroText: { ...font.body, color: '#D7E3F0' },
  item: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  label: { ...font.small, fontWeight: '700', color: colors.text, marginBottom: spacing.sm, marginTop: spacing.sm },
  caption: { ...font.caption, color: colors.primaryDark },
});
