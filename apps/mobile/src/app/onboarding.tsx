import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { COUNTRIES, FIELDS, type MentorMode } from '@uniitalia/shared';
import { useAuth } from '../lib/auth';
import { notify } from '../lib/links';
import { MENTOR_MODES, PROFILE_LEVELS } from '../lib/profileOptions';
import { ProgressBar } from '../components/ApplicationCard';
import { Button, FilterChip, FormField, ScreenHeader, ui } from '../components/ui';
import { colors, font, spacing } from '../theme';

const LANGS = ['Английский', 'Итальянский', 'Немецкий', 'Французский', 'Испанский', 'Португальский', 'Чешский', 'Венгерский', 'Не важно'];
const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** Короткое знакомство: 7 вопросов, всё можно пропустить и изменить позже в «Мой профиль». */
export default function OnboardingScreen() {
  const auth = useAuth();
  const [step, setStep] = useState(0);
  const [countries, setCountries] = useState<string[]>([]);
  const [levels, setLevels] = useState<string[]>([]);
  const [fields, setFields] = useState<string[]>([]);
  const [budget, setBudget] = useState('');
  const [lang, setLang] = useState<string | null>(null);
  const [scholarship, setScholarship] = useState<boolean | null>(null);
  const [mentor, setMentor] = useState<MentorMode | null>(null);
  const [busy, setBusy] = useState(false);

  const finish = async (skip: boolean) => {
    if (!auth.userId) return router.replace('/auth');
    if (!skip && budget.trim() && !/^\d{1,7}$/.test(budget.trim())) return notify('Бюджет — целым числом, например 5000');
    setBusy(true);
    try {
      await auth.saveProfile(
        skip
          ? { onboarding_done_at: new Date().toISOString() }
          : {
              preferred_countries: countries,
              preferred_levels: levels,
              interested_fields: fields,
              budget_eur: budget.trim() ? Number(budget.trim()) : null,
              teaching_language: lang && lang !== 'Не важно' ? lang : null,
              needs_scholarship: scholarship,
              mentor_mode: mentor,
              onboarding_done_at: new Date().toISOString(),
            },
      );
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/applications' as never);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const steps: { q: string; hint?: string; body: React.ReactNode }[] = [
    {
      q: 'В каких странах хотите учиться?',
      hint: 'Можно выбрать несколько',
      body: COUNTRIES.map((c) => <FilterChip key={c.code} label={`${c.flag} ${c.ru}`} selected={countries.includes(c.code)} onPress={() => setCountries(toggle(countries, c.code))} />),
    },
    {
      q: 'На какой уровень поступаете?',
      body: PROFILE_LEVELS.map((l) => <FilterChip key={l.id} label={l.ru} selected={levels.includes(l.id)} onPress={() => setLevels(toggle(levels, l.id))} />),
    },
    {
      q: 'Какие направления интересны?',
      hint: 'Можно выбрать несколько',
      body: FIELDS.map((f) => <FilterChip key={f.id} label={f.ru} selected={fields.includes(f.id)} onPress={() => setFields(toggle(fields, f.id))} />),
    },
    {
      q: 'Какой бюджет на обучение в год?',
      hint: 'В евро, только стоимость обучения. Можно пропустить.',
      body: <View style={{ width: '100%' }}><FormField label="Бюджет, €" value={budget} onChangeText={setBudget} keyboardType="number-pad" placeholder="5000" testID="onboarding-budget" /></View>,
    },
    {
      q: 'На каком языке хотите учиться?',
      body: LANGS.map((l) => <FilterChip key={l} label={l} selected={lang === l} onPress={() => setLang(lang === l ? null : l)} />),
    },
    {
      q: 'Нужна ли стипендия?',
      body: [
        <FilterChip key="y" label="Да" selected={scholarship === true} onPress={() => setScholarship(scholarship === true ? null : true)} />,
        <FilterChip key="n" label="Нет" selected={scholarship === false} onPress={() => setScholarship(scholarship === false ? null : false)} />,
      ],
    },
    {
      q: 'Как планируете поступать?',
      hint: 'Самостоятельно или с куратором UNIGO — это можно изменить позже.',
      body: MENTOR_MODES.map((m) => <FilterChip key={m.id} label={m.ru} selected={mentor === m.id} onPress={() => setMentor(mentor === m.id ? null : m.id)} />),
    },
  ];
  const cur = steps[step];
  const last = step === steps.length - 1;

  return (
    <View style={ui.screen}>
      <ScreenHeader title="Знакомство" back />
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <Text style={ui.muted}>Вопрос {step + 1} из {steps.length}</Text>
        <View style={{ marginVertical: spacing.sm }}>
          <ProgressBar value={Math.round(((step + 1) / steps.length) * 100)} />
        </View>
        <Text style={styles.q} testID="onboarding-question">{cur.q}</Text>
        {cur.hint ? <Text style={[ui.muted, { marginBottom: spacing.md }]}>{cur.hint}</Text> : null}
        <View style={[ui.wrap, { marginTop: spacing.sm }]}>{cur.body}</View>

        <View style={{ gap: spacing.sm, marginTop: spacing.xl }}>
          <Button title={last ? 'Готово' : 'Дальше'} icon={last ? 'checkmark' : 'arrow-forward'} onPress={() => (last ? finish(false) : setStep(step + 1))} loading={busy && last} testID="onboarding-next" />
          {step > 0 ? <Button title="Назад" variant="outline" onPress={() => setStep(step - 1)} /> : null}
          <Button title="Пропустить" variant="ghost" onPress={() => finish(true)} loading={busy && !last} testID="onboarding-skip" />
        </View>
        <Text style={[ui.muted, { marginTop: spacing.lg }]}>Ответы сохраняются в «Мой профиль» — их можно изменить в любой момент.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  q: { ...font.h2, color: colors.text, marginTop: spacing.md },
});
