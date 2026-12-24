import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCatalog } from "../../lib/catalog";
import { useFilters } from "../../lib/filters";
import { openOfficial } from "../../lib/links";
import {
  SECTION_ORDER,
  useCountries,
  useCountrySections,
  type CountrySection,
} from "../../lib/countries";
import { scholarshipLevelNames } from "@uniitalia/shared";
import {
  Button,
  EmptyState,
  FilterChip,
  LoadingState,
  Notice,
  ScreenHeader,
  Section,
  ui,
  VerificationBadge,
  type IconName,
} from "../../components/ui";
import { colors, font, fonts, radius, shadow, spacing } from "../../theme";

const host = (url: string) =>
  url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0];

function Row({
  icon,
  title,
  text,
  onPress,
  testID,
}: {
  icon: IconName;
  title: string;
  text?: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      testID={testID}
    >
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

/** Текст раздела: строки «## …» — подзаголовки, «•» — пункты списка. */
function SectionBody({ body }: { body: string }) {
  return (
    <>
      {body.split("\n").map((line, i) =>
        line.startsWith("## ") ? (
          <Text key={i} style={styles.subhead} accessibilityRole="header">
            {line.slice(3)}
          </Text>
        ) : (
          <Text
            key={i}
            style={[
              ui.body,
              line.startsWith("•") && { paddingLeft: spacing.sm },
            ]}
            selectable
          >
            {line}
          </Text>
        ),
      )}
    </>
  );
}

function SourceLinks({ s }: { s: CountrySection }) {
  const urls = [s.source_url, ...(s.extra_urls ?? [])].filter(
    Boolean,
  ) as string[];
  return (
    <>
      {urls.map((u, i) => (
        <Pressable
          key={u}
          onPress={() => openOfficial(u)}
          style={styles.link}
          accessibilityRole="link"
        >
          <Ionicons name="open-outline" size={16} color={colors.primaryDark} />
          <Text style={styles.linkText} numberOfLines={1}>
            Источник{urls.length > 1 ? ` ${i + 1}` : ''}: {host(u)}
          </Text>
        </Pressable>
      ))}
    </>
  );
}

const DEGREES = [
  { key: "degree_bachelor", level: "bachelor", label: "Бакалавриат" },
  { key: "degree_master", level: "master", label: "Магистратура" },
  { key: "degree_phd", level: "phd", label: "PhD" },
] as const;

/** Поступление по степеням: вкладки, текст из базы и гранты страны для выбранной степени. */
function DegreeGuide({
  sections,
  grants,
}: {
  sections: CountrySection[];
  grants: {
    slug: string;
    name_ru: string;
    organization: string;
    levels?: string[];
  }[];
}) {
  const available = DEGREES.filter((d) =>
    sections.some((s) => s.key === d.key),
  );
  const [tab, setTab] = useState<string>(
    available[0]?.key ?? "degree_bachelor",
  );
  if (!available.length) return null;
  const current = DEGREES.find((d) => d.key === tab) ?? available[0];
  const sec = sections.find((s) => s.key === current.key);
  const levelGrants = grants.filter((g) =>
    (g.levels ?? []).includes(current.level),
  );
  return (
    <Section title="Поступление по степеням">
      <View style={styles.tabs} accessibilityRole="tablist">
        {available.map((d) => (
          <FilterChip
            key={d.key}
            label={d.label}
            selected={d.key === current.key}
            onPress={() => setTab(d.key)}
          />
        ))}
      </View>
      {sec ? (
        <View style={[ui.card, { gap: 6 }]} testID={`degree-${current.level}`}>
          <Text style={ui.h3}>{sec.title_ru}</Text>
          <SectionBody body={sec.body_ru} />
          <SourceLinks s={sec} />
          <VerificationBadge meta={sec} />
        </View>
      ) : null}
      {levelGrants.length ? (
        <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
          <Text style={styles.rowTitle}>
            Гранты и стипендии · {current.label.toLowerCase()}
          </Text>
          {levelGrants.map((g) => (
            <Row
              key={g.slug}
              icon="ribbon-outline"
              title={g.name_ru}
              text={`${g.organization} · ${scholarshipLevelNames(g.levels).join(", ")}`}
              onPress={() =>
                router.push({
                  pathname: "/scholarship/[slug]",
                  params: { slug: g.slug },
                })
              }
            />
          ))}
        </View>
      ) : null}
    </Section>
  );
}

/** Раздел страны: раскрывается по нажатию, с источником и статусом проверки. */
function SectionCard({
  s,
  open,
  onToggle,
}: {
  s: CountrySection;
  open: boolean;
  onToggle: () => void;
}) {
  const icon = (SECTION_ORDER.find((x) => x.key === s.key)?.icon ??
    "document-text-outline") as IconName;
  return (
    <View
      style={[
        ui.card,
        { padding: 0, marginBottom: spacing.sm, overflow: "hidden" },
      ]}
    >
      <Pressable
        onPress={onToggle}
        style={styles.secHead}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID={`country-section-${s.key}`}
      >
        <View style={styles.rowIcon}>
          <Ionicons name={icon} size={20} color={colors.primaryDark} />
        </View>
        <Text style={[styles.rowTitle, { flex: 1 }]}>{s.title_ru}</Text>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={20}
          color={colors.textMuted}
        />
      </Pressable>
      {open ? (
        <View style={styles.secBody}>
          <SectionBody body={s.body_ru} />
          <SourceLinks s={s} />
          <VerificationBadge meta={s} />
        </View>
      ) : null}
    </View>
  );
}

/** Страница страны (ТЗ, п. 3): разделы из базы + каталог вузов и стипендий этой страны. */
export default function CountryScreen() {
  const { code: raw } = useLocalSearchParams<{ code: string }>();
  const code = String(raw ?? "").toUpperCase();
  const countries = useCountries();
  const country = countries.find((c) => c.code === code);
  const sections = useCountrySections(code);
  const catalog = useCatalog();
  const { setTab, setUniversityFilters, setProgramFilters } = useFilters();
  const [open, setOpen] = useState<Set<string>>(new Set());

  if (!country) {
    return (
      <View style={ui.screen}>
        <ScreenHeader title="Страна" back />
        <EmptyState
          icon="help-circle-outline"
          title="Страна не найдена"
          action={{ title: "На главную", onPress: () => router.replace("/") }}
        />
      </View>
    );
  }

  const unis = catalog.universities.filter(
    (u) => (u.country_code ?? "IT") === code,
  );
  const progs = catalog.programs.filter(
    (p) => (p.university.country_code ?? "IT") === code,
  );
  const schs = catalog.scholarships.filter(
    (s) => (s.country_code ?? "IT") === code,
  );
  const degreeSections = (sections ?? []).filter((s) =>
    s.key.startsWith("degree_"),
  );
  const sorted = (sections ?? [])
    .filter((s) => !s.key.startsWith("degree_"))
    .sort(
      (a, b) =>
        SECTION_ORDER.findIndex((x) => x.key === a.key) -
        SECTION_ORDER.findIndex((x) => x.key === b.key),
    );

  const openUniversities = () => {
    setUniversityFilters({
      query: "",
      countries: [code],
      cities: [],
      regions: [],
      types: [],
    });
    setTab("universities");
    router.navigate("/search");
  };
  const openPrograms = () => {
    setProgramFilters((prev) => ({
      ...prev,
      query: "",
      countries: [code],
      levels: [],
      fields: [],
      languages: [],
      cities: [],
      regions: [],
      universityTypes: [],
      universities: [],
      maxFeeEur: null,
    }));
    setTab("programs");
    router.navigate("/search");
  };
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <View style={ui.screen}>
      <ScreenHeader title={country.ru} back />
      <ScrollView contentContainerStyle={ui.content}>
        <View style={styles.hero}>
          <Text style={styles.flag}>{country.flag}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{country.ru}</Text>
            <Text style={styles.sub}>{country.en}</Text>
          </View>
        </View>
        {country.summary_ru ? (
          <Text style={[ui.body, { marginTop: spacing.lg }]}>
            {country.summary_ru}
          </Text>
        ) : null}

        {unis.length ? (
          <View style={styles.stats}>
            <Pressable
              style={styles.stat}
              onPress={openUniversities}
              accessibilityRole="button"
              testID="country-universities"
            >
              <Text style={styles.statNum}>{unis.length}</Text>
              <Text style={ui.muted}>университетов</Text>
            </Pressable>
            <Pressable
              style={styles.stat}
              onPress={openPrograms}
              accessibilityRole="button"
              testID="country-programs"
            >
              <Text style={styles.statNum}>{progs.length}</Text>
              <Text style={ui.muted}>программ</Text>
            </Pressable>
            <Pressable
              style={styles.stat}
              onPress={() => router.navigate("/scholarships")}
              accessibilityRole="button"
            >
              <Text style={styles.statNum}>{schs.length}</Text>
              <Text style={ui.muted}>стипендий</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ marginTop: spacing.lg }}>
            <Notice
              text={`Каталог университетов страны «${country.ru}» пополняется: добавляем вузы и программы только из официальных источников.`}
            />
          </View>
        )}

        {sections !== null ? (
          <DegreeGuide
            key={code}
            sections={degreeSections}
            grants={code === "IT" ? [] : schs}
          />
        ) : null}

        {sections === null ? (
          <LoadingState />
        ) : sorted.length ? (
          <Section
            title="Поступление в стране"
            action={{
              title: open.size ? "Свернуть" : "Раскрыть всё",
              onPress: () =>
                setOpen(
                  open.size ? new Set() : new Set(sorted.map((s) => s.id)),
                ),
            }}
          >
            {sorted.map((s) => (
              <SectionCard
                key={s.id}
                s={s}
                open={open.has(s.id)}
                onToggle={() => toggle(s.id)}
              />
            ))}
          </Section>
        ) : null}

        {code === "IT" ? (
          <Section title="Инструменты по Италии">
            <View style={{ gap: spacing.sm }}>
              <Row
                icon="business-outline"
                title="Университеты"
                text="Каталог, фильтры, карточки вузов"
                onPress={openUniversities}
              />
              <Row
                icon="reader-outline"
                title="Правила поступления"
                text="Образование, документы, язык, тесты, стоимость"
                onPress={() => router.push("/rules" as never)}
              />
              <Row
                icon="airplane-outline"
                title="Виза и переезд"
                text="Документы, посольства, permesso di soggiorno"
                onPress={() => router.push("/visa" as never)}
              />
              <Row
                icon="ribbon-outline"
                title="Стипендии"
                text="Региональные стипендии DSU"
                onPress={() => router.navigate("/scholarships")}
              />
              <Row
                icon="calendar-outline"
                title="Дедлайны"
                text="Сроки подачи по программам"
                onPress={() => router.push("/deadlines")}
              />
              <Row
                icon="map-outline"
                title="Карта университетов"
                onPress={() => router.push("/map" as never)}
              />
            </View>
          </Section>
        ) : null}

        {!unis.length &&
        sections !== null &&
        !sorted.length &&
        !degreeSections.length ? (
          <View style={[ui.card, { gap: spacing.md, marginTop: spacing.lg }]}>
            <Text style={ui.h3}>Раздел готовится</Text>
            <Text style={ui.body}>
              Мы добавляем правила поступления, стоимость, стипендии и визовые
              требования по стране «{country.ru}» только из официальных
              источников и с датой проверки. Правила Италии к другим странам не
              применяются.
            </Text>
          </View>
        ) : null}

        <Section title="Подготовка к экзаменам">
          <Row
            icon="school-outline"
            title="IELTS, TOEFL, CEnT-S"
            text="Формат экзаменов и запись на подготовку с куратором"
            onPress={() => router.push("/test-prep" as never)}
            testID="country-test-prep"
          />
        </Section>

        <View style={{ marginTop: spacing.xl }}>
          <Button
            title="Спросить куратора про эту страну"
            icon="chatbubbles-outline"
            variant="secondary"
            onPress={() => router.push("/help" as never)}
            testID="country-help"
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    backgroundColor: colors.navy,
    borderRadius: radius.xl,
    padding: spacing.xl,
  },
  flag: { fontSize: 44, lineHeight: 52 },
  title: { ...font.h1, color: "#FFFFFF" },
  sub: { ...font.body, color: colors.turquoise },
  stats: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.lg },
  stat: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radius.lg,
    padding: spacing.md,
    alignItems: "center",
    ...shadow,
  },
  statNum: {
    fontFamily: fonts.extrabold,
    fontWeight: "800",
    fontSize: 22,
    color: colors.text,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.background,
    borderRadius: radius.lg,
    padding: spacing.md,
    minHeight: 64,
    ...shadow,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { ...font.bodyBold, color: colors.text },
  secHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    minHeight: 60,
  },
  secBody: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: 6 },
  subhead: {
    ...font.bodyBold,
    color: colors.primaryDark,
    marginTop: spacing.sm,
  },
  tabs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  link: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32 },
  linkText: {
    ...font.small,
    fontFamily: fonts.semibold,
    fontWeight: "600",
    color: colors.primaryDark,
    flexShrink: 1,
  },
});
