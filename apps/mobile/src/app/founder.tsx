import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { openOfficial } from '../lib/links';
import { Button, ScreenHeader, Section, ui, type IconName } from '../components/ui';
import { colors, font, fonts, radius, shadow, spacing } from '../theme';

/** Текст и факты — от основателя (ТЗ, раздел 15). Отзывы показываются только реальные, когда появятся. */
const BIO = [
  'Меня зовут Алуа Медетбекова. Я основатель UNIGO и образовательный ментор с пятилетним опытом сопровождения студентов при поступлении за границу.',
  'Я сама прошла путь международного студента: окончила бакалавриат в Италии, продолжила обучение в магистратуре по направлению предпринимательства и экономики, а также участвовала в программе Erasmus+ в Sorbonne University во Франции с повышенной стипендией.',
  'Мой интерес к образованию начался ещё в школе, где я участвовала в олимпиадах по химии, заняв второе место на районном и третье место на городском уровне.',
  'Я создала UNIGO, чтобы сделать европейское образование понятнее, доступнее и прозрачнее для студентов из разных стран.',
  'Моя цель — помочь студентам не просто поступить в университет, а построить собственную образовательную стратегию, найти финансовые возможности и уверенно начать жизнь за границей.',
  'В рамках индивидуального сопровождения я лично участвую в работе со студентами, помогая им на всех этапах поступления.',
];

const FACTS: { icon: IconName; title: string }[] = [
  { icon: 'time-outline', title: '5 лет опыта сопровождения' },
  { icon: 'school-outline', title: 'Выпускница итальянского университета' },
  { icon: 'briefcase-outline', title: 'Магистратура: Entrepreneurship & Economics' },
  { icon: 'airplane-outline', title: 'Erasmus+ в Sorbonne University, Франция' },
  { icon: 'ribbon-outline', title: 'Опыт получения стипендий' },
  { icon: 'flask-outline', title: 'Призёр олимпиад по химии' },
];

const SOCIAL: { icon: IconName; label: string; url: string }[] = [
  { icon: 'logo-instagram', label: 'Instagram · @mdtbkal', url: 'https://www.instagram.com/mdtbkal/' },
  { icon: 'at-outline', label: 'Threads · @mdtbkal', url: 'https://www.threads.net/@mdtbkal' },
];

export default function FounderScreen() {
  return (
    <View style={ui.screen}>
      <ScreenHeader title="Об основателе" back />
      <ScrollView contentContainerStyle={ui.content}>
        <View style={styles.hero}>
          <View style={styles.avatar}>
            <Text style={styles.initials}>АМ</Text>
          </View>
          <Text style={styles.name}>Алуа Медетбекова</Text>
          <Text style={styles.nameEn}>Alua Medetbekova</Text>
          <Text style={styles.role}>Founder & Study Abroad Mentor</Text>
        </View>

        <View style={styles.facts}>
          {FACTS.map((f) => (
            <View key={f.title} style={styles.fact}>
              <Ionicons name={f.icon} size={20} color={colors.primaryDark} />
              <Text style={styles.factText}>{f.title}</Text>
            </View>
          ))}
        </View>

        <Section title="Обо мне">
          <View style={[ui.card, { gap: spacing.md }]}>
            {BIO.map((p) => (
              <Text key={p} style={[ui.body, { lineHeight: 24 }]}>
                {p}
              </Text>
            ))}
          </View>
        </Section>

        <Section title="Соцсети">
          <View style={{ gap: spacing.sm }}>
            {SOCIAL.map((s) => (
              <Pressable key={s.url} onPress={() => openOfficial(s.url)} style={({ pressed }) => [styles.social, pressed && { opacity: 0.85 }]} accessibilityRole="link">
                <Ionicons name={s.icon} size={22} color={colors.text} />
                <Text style={[ui.body, { flex: 1 }]}>{s.label}</Text>
                <Ionicons name="open-outline" size={18} color={colors.textMuted} />
              </Pressable>
            ))}
          </View>
        </Section>

        <Section title="Отзывы студентов">
          <View style={ui.card}>
            <Text style={ui.muted}>Здесь будут реальные отзывы и истории студентов — только с их согласия.</Text>
          </View>
        </Section>

        <View style={{ marginTop: spacing.xl }}>
          <Button title="Хочу индивидуальное сопровождение" icon="sparkles-outline" onPress={() => router.push('/help' as never)} testID="founder-help" />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.navy, borderRadius: radius.xl, padding: spacing.xl, alignItems: 'center', gap: 4 },
  avatar: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.turquoise, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  initials: { fontFamily: fonts.extrabold, fontWeight: '800', fontSize: 28, color: colors.navy },
  name: { ...font.h2, color: '#FFFFFF', textAlign: 'center' },
  nameEn: { ...font.small, color: 'rgba(255,255,255,0.7)' },
  role: { fontFamily: fonts.semibold, fontWeight: '600', fontSize: 13, color: colors.gold, marginTop: spacing.xs, letterSpacing: 0.4 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg },
  fact: { flexBasis: '46%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.background, borderRadius: radius.lg, padding: spacing.md, minHeight: 64, ...shadow },
  factText: { flex: 1, fontFamily: fonts.semibold, fontWeight: '600', fontSize: 13, lineHeight: 17, color: colors.text },
  social: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.background, borderRadius: radius.lg, padding: spacing.md, minHeight: 56, ...shadow },
});
