import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { countryByCode } from '@uniitalia/shared';
import { useCatalog } from '../../lib/catalog';
import { useFilters } from '../../lib/filters';
import { Button, EmptyState, Notice, ScreenHeader, Section, ui, type IconName } from '../../components/ui';
import { colors, font, fonts, radius, shadow, spacing } from '../../theme';

function Row({ icon, title, text, onPress, testID }: { icon: IconName; title: string; text?: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]} accessibilityRole="button" testID={testID}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={20} color={colors.primaryDark} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {text ? <Text style={ui.muted}>{text}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

/** Страница страны. Этап 1: Италия — разделы из каталога; остальные страны — «раздел готовится». */
export default function CountryScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const country = countryByCode(String(code ?? ''));
  const catalog = useCatalog();
  const { setTab, setUniversityFilters } = useFilters();

  if (!country) {
    return (
      <View style={ui.screen}>
        <ScreenHeader title="Страна" back />
        <EmptyState icon="help-circle-outline" title="Страна не найдена" action={{ title: 'На главную', onPress: () => router.replace('/') }} />
      </View>
    );
  }

  const header = (
    <View style={styles.hero}>
      <Text style={styles.flag}>{country.flag}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{country.ru}</Text>
        <Text style={styles.sub}>{country.en}</Text>
      </View>
    </View>
  );

  if (country.status === 'soon') {
    return (
      <View style={ui.screen}>
        <ScreenHeader title={country.ru} back />
        <ScrollView contentContainerStyle={ui.content}>
          {header}
          <View style={[ui.card, { gap: spacing.md, marginTop: spacing.lg }]}>
            <Text style={ui.h3}>Раздел готовится</Text>
            <Text style={ui.body}>
              Мы добавляем университеты, правила поступления, стоимость, стипендии и визовые требования по стране «{country.ru}» только из официальных
              источников и с датой проверки. Правила Италии к другим странам не применяются.
            </Text>
            <Text style={ui.muted}>Пока раздел готовится, куратор может проконсультировать вас по поступлению в эту страну.</Text>
            <Button title="Спросить куратора" icon="chatbubbles-outline" onPress={() => router.push('/help' as never)} testID="country-help" />
          </View>
        </ScrollView>
      </View>
    );
  }

  // Италия: всё, что уже есть в каталоге.
  const unis = catalog.universities.length;
  const progs = catalog.programs.length;
  const openUniversities = () => {
    setUniversityFilters({ query: '', cities: [], regions: [], types: [] });
    setTab('universities');
    router.navigate('/search');
  };

  return (
    <View style={ui.screen}>
      <ScreenHeader title={country.ru} back />
      <ScrollView contentContainerStyle={ui.content}>
        {header}
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statNum}>{unis}</Text>
            <Text style={ui.muted}>университетов</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statNum}>{progs}</Text>
            <Text style={ui.muted}>программ</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statNum}>{catalog.scholarships.length}</Text>
            <Text style={ui.muted}>стипендий</Text>
          </View>
        </View>

        <Section title="Разделы">
          <View style={{ gap: spacing.sm }}>
            <Row icon="business-outline" title="Университеты" text="Каталог, фильтры, карточки вузов" onPress={openUniversities} testID="country-universities" />
            <Row icon="reader-outline" title="Правила поступления" text="Образование, документы, язык, тесты, стоимость" onPress={() => router.push('/rules' as never)} />
            <Row icon="airplane-outline" title="Виза и переезд" text="Документы, посольства, permesso di soggiorno" onPress={() => router.push('/visa' as never)} />
            <Row icon="ribbon-outline" title="Стипендии" text="Региональные стипендии DSU" onPress={() => router.navigate('/scholarships')} />
            <Row icon="calendar-outline" title="Дедлайны" text="Сроки подачи по программам" onPress={() => router.push('/deadlines')} />
            <Row icon="map-outline" title="Карта университетов" onPress={() => router.push('/map' as never)} />
          </View>
        </Section>

        <View style={{ marginTop: spacing.xl }}>
          <Notice text="Сведения берутся из официальных источников; у каждой записи указан статус проверки. Перед подачей сверяйтесь с сайтом университета." />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, backgroundColor: colors.navy, borderRadius: radius.xl, padding: spacing.xl },
  flag: { fontSize: 44, lineHeight: 52 },
  title: { ...font.h1, color: '#FFFFFF' },
  sub: { ...font.body, color: colors.turquoise },
  stats: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  stat: { flex: 1, backgroundColor: colors.background, borderRadius: radius.lg, padding: spacing.md, alignItems: 'center', ...shadow },
  statNum: { fontFamily: fonts.extrabold, fontWeight: '800', fontSize: 22, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.background, borderRadius: radius.lg, padding: spacing.md, minHeight: 64, ...shadow },
  rowIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { ...font.bodyBold, color: colors.text },
});
