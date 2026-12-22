import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import {
  ACHIEVEMENT_KINDS, COUNTRIES, FIELDS, TEST_TYPES, emptyProfile, formatDateRu, parseDateInput, profileCompletion,
  type AchievementKind, type MentorMode, type ProfileAchievement, type ProfileTest, type StudentProfile,
} from '@uniitalia/shared';
import { useAuth } from '../lib/auth';
import { notify } from '../lib/links';
import { MENTOR_MODES, PROFILE_LEVELS } from '../lib/profileOptions';
import { ProgressBar } from '../components/ApplicationCard';
import { Button, EmptyState, FilterChip, FormField, LoadingState, ScreenHeader, Section, ui } from '../components/ui';
import { colors, font, radius, spacing } from '../theme';

type Text_ = Record<
  'full_name' | 'date_of_birth' | 'citizenship' | 'country' | 'phone' | 'messenger' | 'education_level' | 'school' | 'college' |
  'previous_university' | 'graduation_year' | 'gpa' | 'qualification' | 'budget_eur' | 'teaching_language' | 'target_academic_year',
  string
>;

const toText = (p: StudentProfile): Text_ => ({
  full_name: p.full_name ?? '',
  date_of_birth: formatDateRu(p.date_of_birth),
  citizenship: p.citizenship ?? '',
  country: p.country ?? '',
  phone: p.phone ?? '',
  messenger: p.messenger ?? '',
  education_level: p.education_level ?? '',
  school: p.school ?? '',
  college: p.college ?? '',
  previous_university: p.previous_university ?? '',
  graduation_year: p.graduation_year != null ? String(p.graduation_year) : '',
  gpa: p.gpa ?? '',
  qualification: p.qualification ?? '',
  budget_eur: p.budget_eur != null ? String(p.budget_eur) : '',
  teaching_language: p.teaching_language ?? '',
  target_academic_year: p.target_academic_year ?? '',
});

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

export default function StudentProfileScreen() {
  const auth = useAuth();
  const [base, setBase] = useState<StudentProfile | null>(null);
  const [text, setText] = useState<Text_ | null>(null);
  const [tests, setTests] = useState<ProfileTest[]>([]);
  const [achievements, setAchievements] = useState<ProfileAchievement[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [levels, setLevels] = useState<string[]>([]);
  const [fields, setFields] = useState<string[]>([]);
  const [needsScholarship, setNeedsScholarship] = useState<boolean | null>(null);
  const [mentorMode, setMentorMode] = useState<MentorMode | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof Text_, string>>>({});
  const [busy, setBusy] = useState(false);
  const [newTest, setNewTest] = useState<{ type: string; score: string }>({ type: 'IELTS', score: '' });
  const [newAch, setNewAch] = useState<{ kind: AchievementKind; title: string; year: string }>({ kind: 'olympiad', title: '', year: '' });

  useEffect(() => {
    if (!auth.userId) return;
    auth
      .loadProfile()
      .then((p) => {
        const full = { ...emptyProfile(auth.userId!), ...(p ?? {}) } as StudentProfile;
        setBase(full);
        setText(toText(full));
        setTests(full.tests ?? []);
        setAchievements(full.achievements ?? []);
        setCountries(full.preferred_countries ?? []);
        setLevels(full.preferred_levels ?? []);
        setFields(full.interested_fields ?? []);
        setNeedsScholarship(full.needs_scholarship);
        setMentorMode(full.mentor_mode);
      })
      .catch((e: Error) => {
        notify('Не удалось загрузить профиль', e.message);
        const empty = emptyProfile(auth.userId!);
        setBase(empty);
        setText(toText(empty));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.userId]);

  /** Профиль в текущем виде (для процента заполнения на лету). */
  const draft = useMemo<StudentProfile | null>(() => {
    if (!base || !text) return null;
    return {
      ...base,
      full_name: text.full_name.trim() || null,
      date_of_birth: parseDateInput(text.date_of_birth) ?? null,
      citizenship: text.citizenship.trim() || null,
      country: text.country.trim() || null,
      phone: text.phone.trim() || null,
      messenger: text.messenger.trim() || null,
      education_level: text.education_level.trim() || null,
      school: text.school.trim() || null,
      college: text.college.trim() || null,
      previous_university: text.previous_university.trim() || null,
      graduation_year: /^\d{4}$/.test(text.graduation_year.trim()) ? Number(text.graduation_year.trim()) : null,
      gpa: text.gpa.trim() || null,
      qualification: text.qualification.trim() || null,
      budget_eur: /^\d{1,7}$/.test(text.budget_eur.trim()) ? Number(text.budget_eur.trim()) : null,
      teaching_language: text.teaching_language.trim() || null,
      target_academic_year: text.target_academic_year.trim() || null,
      tests,
      achievements,
      preferred_countries: countries,
      preferred_levels: levels,
      interested_fields: fields,
      needs_scholarship: needsScholarship,
      mentor_mode: mentorMode,
    };
  }, [base, text, tests, achievements, countries, levels, fields, needsScholarship, mentorMode]);

  if (!auth.userId) {
    return (
      <View style={ui.screen}>
        <ScreenHeader title="Мой профиль" back />
        <EmptyState icon="lock-closed-outline" title="Войдите в аккаунт" text="Профиль нужен, чтобы использовать одни и те же данные во всех заявках." action={{ title: 'Войти', onPress: () => router.push('/auth') }} />
      </View>
    );
  }
  if (!text || !draft) return <LoadingState />;

  const completion = profileCompletion(draft);
  const set = (k: keyof Text_) => (v: string) => setText({ ...text, [k]: v });

  const save = async () => {
    const e: typeof errors = {};
    if (parseDateInput(text.date_of_birth) === undefined) e.date_of_birth = 'Дата пишется так: 15.04.2008';
    if (text.graduation_year.trim() && !/^\d{4}$/.test(text.graduation_year.trim())) e.graduation_year = 'Год — четыре цифры, например 2026';
    if (text.budget_eur.trim() && !/^\d{1,7}$/.test(text.budget_eur.trim())) e.budget_eur = 'Сумма целым числом, например 5000';
    if (text.target_academic_year.trim() && !/^\d{4}\/\d{4}$/.test(text.target_academic_year.trim())) e.target_academic_year = 'Формат: 2027/2028';
    setErrors(e);
    if (Object.keys(e).length) return notify('Проверьте поля, отмеченные красным');
    setBusy(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { user_id, onboarding_done_at, ...patch } = draft;
      await auth.saveProfile(patch);
      setBase(draft);
      notify('Профиль сохранён', completion.percent < 100 ? `Заполнено ${completion.percent}%. Можно дополнить позже.` : 'Профиль заполнен полностью.');
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const addTest = () => {
    if (tests.length >= 30) return;
    setTests([...tests, { type: newTest.type, ...(newTest.score.trim() ? { score: newTest.score.trim().slice(0, 40) } : {}) }]);
    setNewTest({ type: newTest.type, score: '' });
  };
  const addAch = () => {
    if (!newAch.title.trim()) return notify('Напишите, что это за достижение');
    if (achievements.length >= 50) return;
    setAchievements([...achievements, { kind: newAch.kind, title: newAch.title.trim().slice(0, 200), ...(newAch.year.trim() ? { year: newAch.year.trim().slice(0, 9) } : {}) }]);
    setNewAch({ kind: newAch.kind, title: '', year: '' });
  };

  return (
    <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader title="Мой профиль" back />
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <View style={[ui.card, { gap: spacing.sm }]} testID="profile-completion">
          <View style={[ui.row, { justifyContent: 'space-between' }]}>
            <Text style={ui.h3}>Профиль заполнен</Text>
            <Text style={styles.percent}>{completion.percent}%</Text>
          </View>
          <ProgressBar value={completion.percent} />
          <Text style={ui.muted}>
            Эти данные используются во всех ваших заявках и видны вашему куратору. Можно сохранять частично и дополнять позже.
          </Text>
          {completion.missing.length ? <Text style={ui.muted}>Не заполнено: {completion.missing.slice(0, 4).map((m) => m.split(': ')[1]).join(', ')}{completion.missing.length > 4 ? '…' : ''}</Text> : null}
        </View>

        <Section title="Личные данные">
          <View style={ui.card}>
            <FormField label="ФИО (как в паспорте)" value={text.full_name} onChangeText={set('full_name')} autoComplete="name" maxLength={120} />
            <FormField label="Дата рождения" value={text.date_of_birth} onChangeText={set('date_of_birth')} placeholder="15.04.2008" keyboardType="numbers-and-punctuation" error={errors.date_of_birth} />
            <FormField label="Гражданство" value={text.citizenship} onChangeText={set('citizenship')} placeholder="Казахстан" maxLength={80} />
            <FormField label="Страна проживания" value={text.country} onChangeText={set('country')} placeholder="Казахстан" maxLength={80} />
            <FormField label="Телефон" value={text.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" maxLength={40} />
            <FormField label="Telegram / WhatsApp" value={text.messenger} onChangeText={set('messenger')} placeholder="@username" autoCapitalize="none" maxLength={80} />
          </View>
        </Section>

        <Section title="Образование">
          <View style={ui.card}>
            <FormField label="Уровень образования" value={text.education_level} onChangeText={set('education_level')} placeholder="11 классов / колледж / бакалавр" maxLength={80} />
            <FormField label="Школа" value={text.school} onChangeText={set('school')} maxLength={200} />
            <FormField label="Колледж" value={text.college} onChangeText={set('college')} maxLength={200} />
            <FormField label="Вуз (если учились)" value={text.previous_university} onChangeText={set('previous_university')} maxLength={200} />
            <FormField label="Год окончания" value={text.graduation_year} onChangeText={set('graduation_year')} placeholder="2026" keyboardType="number-pad" maxLength={4} error={errors.graduation_year} />
            <FormField label="Средний балл (GPA) и шкала" value={text.gpa} onChangeText={set('gpa')} placeholder="4.7 из 5" maxLength={40} />
            <FormField label="Квалификация / специальность по диплому" value={text.qualification} onChangeText={set('qualification')} maxLength={200} />
            <Text style={ui.muted}>Аттестат, диплом и транскрипт загружайте в «Мои документы».</Text>
            <Button title="Мои документы" variant="ghost" icon="folder-open-outline" onPress={() => router.push('/documents')} />
          </View>
        </Section>

        <Section title="Языки и тесты">
          <View style={[ui.card, { gap: spacing.sm }]}>
            {tests.length === 0 ? <Text style={ui.muted}>Добавьте сертификаты и тесты — даже если только планируете сдавать.</Text> : null}
            {tests.map((x, i) => (
              <View key={`${x.type}-${i}`} style={styles.item}>
                <Text style={[ui.body, { flex: 1 }]}>
                  {x.type}
                  {x.score ? ` — ${x.score}` : ''}
                </Text>
                <Button title="Убрать" variant="ghost" onPress={() => setTests(tests.filter((_, j) => j !== i))} />
              </View>
            ))}
            <View style={ui.wrap}>
              {TEST_TYPES.map((tt) => (
                <FilterChip key={tt} label={tt} selected={newTest.type === tt} onPress={() => setNewTest({ ...newTest, type: tt })} />
              ))}
            </View>
            <TextInput value={newTest.score} onChangeText={(v) => setNewTest({ ...newTest, score: v })} placeholder="Балл или «планирую сдать в марте»" placeholderTextColor={colors.textMuted} style={styles.input} maxLength={40} testID="profile-test-score" />
            <Button title="Добавить тест" variant="outline" icon="add" onPress={addTest} testID="profile-test-add" />
          </View>
        </Section>

        <Section title="Достижения и опыт">
          <View style={[ui.card, { gap: spacing.sm }]}>
            {achievements.length === 0 ? <Text style={ui.muted}>Олимпиады, награды, проекты, волонтёрство, стажировки, работа, кружки.</Text> : null}
            {achievements.map((a, i) => (
              <View key={`${a.title}-${i}`} style={styles.item}>
                <View style={{ flex: 1 }}>
                  <Text style={ui.muted}>{ACHIEVEMENT_KINDS.find((k) => k.id === a.kind)?.ru}{a.year ? ` · ${a.year}` : ''}</Text>
                  <Text style={ui.body}>{a.title}</Text>
                </View>
                <Button title="Убрать" variant="ghost" onPress={() => setAchievements(achievements.filter((_, j) => j !== i))} />
              </View>
            ))}
            <View style={ui.wrap}>
              {ACHIEVEMENT_KINDS.map((k) => (
                <FilterChip key={k.id} label={k.ru} selected={newAch.kind === k.id} onPress={() => setNewAch({ ...newAch, kind: k.id })} />
              ))}
            </View>
            <TextInput value={newAch.title} onChangeText={(v) => setNewAch({ ...newAch, title: v })} placeholder="Например: призёр областной олимпиады по математике" placeholderTextColor={colors.textMuted} style={styles.input} maxLength={200} testID="profile-ach-title" />
            <TextInput value={newAch.year} onChangeText={(v) => setNewAch({ ...newAch, year: v })} placeholder="Год (необязательно)" placeholderTextColor={colors.textMuted} style={styles.input} maxLength={9} keyboardType="numbers-and-punctuation" />
            <Button title="Добавить достижение" variant="outline" icon="add" onPress={addAch} testID="profile-ach-add" />
          </View>
        </Section>

        <Section title="Предпочтения">
          <View style={[ui.card, { gap: spacing.sm }]}>
            <Text style={styles.label}>Страны</Text>
            <View style={ui.wrap}>
              {COUNTRIES.map((c) => (
                <FilterChip key={c.code} label={`${c.flag} ${c.ru}`} selected={countries.includes(c.code)} onPress={() => setCountries(toggle(countries, c.code))} />
              ))}
            </View>
            <Text style={styles.label}>Уровень обучения</Text>
            <View style={ui.wrap}>
              {PROFILE_LEVELS.map((l) => (
                <FilterChip key={l.id} label={l.ru} selected={levels.includes(l.id)} onPress={() => setLevels(toggle(levels, l.id))} />
              ))}
            </View>
            <Text style={styles.label}>Специальности</Text>
            <View style={ui.wrap}>
              {FIELDS.map((f) => (
                <FilterChip key={f.id} label={f.ru} selected={fields.includes(f.id)} onPress={() => setFields(toggle(fields, f.id))} />
              ))}
            </View>
            <FormField label="Бюджет на обучение в год, €" value={text.budget_eur} onChangeText={set('budget_eur')} keyboardType="number-pad" error={errors.budget_eur} />
            <FormField label="Язык обучения" value={text.teaching_language} onChangeText={set('teaching_language')} placeholder="Английский" maxLength={40} />
            <FormField label="Год поступления" value={text.target_academic_year} onChangeText={set('target_academic_year')} placeholder="2027/2028" error={errors.target_academic_year} />
            <Text style={styles.label}>Нужна ли стипендия?</Text>
            <View style={ui.wrap}>
              <FilterChip label="Да" selected={needsScholarship === true} onPress={() => setNeedsScholarship(needsScholarship === true ? null : true)} />
              <FilterChip label="Нет" selected={needsScholarship === false} onPress={() => setNeedsScholarship(needsScholarship === false ? null : false)} />
            </View>
            <Text style={styles.label}>Как планируете поступать?</Text>
            <View style={ui.wrap}>
              {MENTOR_MODES.map((m) => (
                <FilterChip key={m.id} label={m.ru} selected={mentorMode === m.id} onPress={() => setMentorMode(mentorMode === m.id ? null : m.id)} />
              ))}
            </View>
          </View>
        </Section>

        <Button title="Сохранить профиль" icon="checkmark-circle-outline" onPress={save} loading={busy} style={{ marginTop: spacing.xl }} testID="student-profile-save" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  percent: { ...font.bodyBold, color: colors.text },
  label: { ...font.small, fontWeight: '700', color: colors.text, marginTop: spacing.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, paddingBottom: spacing.xs },
  input: { ...font.body, color: colors.text, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minHeight: 46, backgroundColor: colors.background },
});
