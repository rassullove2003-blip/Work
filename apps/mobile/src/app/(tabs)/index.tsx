import React, { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { buildSuggestions, FIELDS, type StudyLevel } from "@uniitalia/shared";
import { useCountries } from "../../lib/countries";
import { useCatalog } from "../../lib/catalog";
import { useFilters } from "../../lib/filters";
import { useAuth } from "../../lib/auth";
import { useNotifications } from "../../lib/notifications";
import {
  EmptyState,
  ErrorState,
  FilterChip,
  LoadingState,
  Logo,
  Section,
  ui,
  type IconName,
} from "../../components/ui";
import { ScholarshipCard, UniversityCard } from "../../components/cards";
import { DeadlineCard, upcoming } from "../../components/DeadlineCard";
import { RulesHome } from "../../components/RulesHome";
import { MyProgressCard } from "../../components/home/MyProgressCard";
import { CountBadge } from "../../components/CabinetLinks";
import { colors, font, fonts, radius, shadow, spacing } from "../../theme";
import { t } from "../../i18n";

const POPULAR_FIELDS = [
  "economics",
  "business",
  "computer_science",
  "ai",
  "data_science",
  "engineering",
  "medicine",
  "architecture",
  "law",
  "political_science",
];

const LEVEL_TILES: {
  level: StudyLevel;
  title: string;
  sub: string;
  icon: IconName;
}[] = [
  {
    level: "foundation",
    title: "Foundation",
    sub: "Подготовительный год",
    icon: "book-outline",
  },
  {
    level: "bachelor",
    title: "Bachelor's",
    sub: "Бакалавриат",
    icon: "school-outline",
  },
  {
    level: "master",
    title: "Master's",
    sub: "Магистратура",
    icon: "library-outline",
  },
  { level: "phd", title: "PhD", sub: "Докторантура", icon: "flask-outline" },
];

const TOOLS: { label: string; icon: IconName; href: string }[] = [
  { label: "Виза", icon: "airplane-outline", href: "/visa" },
  { label: "Дедлайны", icon: "calendar-outline", href: "/deadlines" },
  { label: "Сравнение", icon: "git-compare-outline", href: "/compare" },
  { label: "Карта", icon: "map-outline", href: "/map" },
  { label: "Правила", icon: "reader-outline", href: "/rules" },
];

export default function HomeScreen() {
  const s = t();
  const insets = useSafeAreaInsets();
  const catalog = useCatalog();
  const auth = useAuth();
  const notifications = useNotifications();
  const countries = useCountries();
  const { setTab, setProgramFilters, setUniversityFilters } = useFilters();
  const [query, setQuery] = useState("");

  const suggestions = useMemo(
    () => buildSuggestions(query, catalog.universities, catalog.programs),
    [query, catalog.universities, catalog.programs],
  );

  if (catalog.status === "loading") return <LoadingState />;
  if (catalog.status === "error")
    return <ErrorState onRetry={catalog.reload} details={catalog.error} />;

  const featured = catalog.universities.filter((u) => u.featured);
  const firstName = (
    auth.session?.user.user_metadata?.full_name as string | undefined
  )
    ?.trim()
    .split(/\s+/)[0];

  /** Переход в поиск программ с заданными фильтрами (остальные фильтры сбрасываются). */
  const searchPrograms = (patch: {
    levels?: StudyLevel[];
    languages?: ("en" | "it")[];
    fields?: string[];
    query?: string;
  }) => {
    setProgramFilters((prev) => ({
      ...prev,
      query: patch.query ?? "",
      countries: [],
      levels: patch.levels ?? [],
      languages: patch.languages ?? [],
      fields: patch.fields ?? [],
      cities: [],
      regions: [],
      universityTypes: [],
      universities: [],
      maxFeeEur: null,
    }));
    setTab("programs");
    router.navigate("/search");
  };

  const searchUniversitiesInCity = (city: string) => {
    setUniversityFilters({
      query: "",
      countries: [],
      cities: [city],
      regions: [],
      types: [],
    });
    setTab("universities");
    router.navigate("/search");
  };

  return (
    <ScrollView
      style={ui.screen}
      contentContainerStyle={{ paddingBottom: spacing.xxl * 2 }}
      keyboardShouldPersistTaps="handled"
    >
      <View
        style={{
          paddingHorizontal: spacing.lg,
          paddingTop: insets.top + spacing.md,
        }}
      >
        {/* 1–2. Логотип, уведомления, профиль */}
        <View style={styles.topbar}>
          <Logo />
          <View style={ui.row}>
            <Pressable
              onPress={() => router.push("/notifications" as never)}
              style={styles.iconBtn}
              accessibilityRole="button"
              accessibilityLabel="Уведомления"
              testID="home-bell"
            >
              <Ionicons
                name="notifications-outline"
                size={24}
                color={colors.text}
              />
              {notifications.unread ? (
                <View style={styles.bellBadge}>
                  <CountBadge count={notifications.unread} />
                </View>
              ) : null}
            </Pressable>
            <Pressable
              onPress={() => router.navigate("/profile")}
              style={styles.avatar}
              accessibilityRole="button"
              accessibilityLabel="Профиль"
            >
              <Ionicons name="person-outline" size={20} color={colors.text} />
            </Pressable>
          </View>
        </View>

        {/* 3. Приветствие */}
        {firstName ? (
          <Text style={styles.greeting}>Привет, {firstName} 👋</Text>
        ) : null}

        {/* 4. Главный блок с поиском */}
        <View style={styles.hero}>
          <Text style={styles.kicker}>YOUR FUTURE STARTS HERE</Text>
          <Text style={styles.heroTitle}>Европа ближе, чем ты думаешь.</Text>
          <Text style={styles.heroText}>
            Найди университет, получи стипендию и начни новую главу своей жизни.
          </Text>
          <View style={styles.heroSearch}>
            <Ionicons name="search" size={19} color={colors.textMuted} />
            <TextInput
              testID="home-search"
              value={query}
              onChangeText={setQuery}
              placeholder="Университет, город, специальность"
              placeholderTextColor={colors.textMuted}
              style={styles.heroInput}
              returnKeyType="search"
              autoCorrect={false}
              onSubmitEditing={() =>
                query.trim() && searchPrograms({ query: query.trim() })
              }
              accessibilityLabel="Поиск университета или специальности"
            />
            {query ? (
              <Pressable
                onPress={() => setQuery("")}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Очистить поиск"
              >
                <Ionicons
                  name="close-circle"
                  size={20}
                  color={colors.textMuted}
                />
              </Pressable>
            ) : null}
          </View>
          {suggestions.length > 0 ? (
            <View style={styles.suggestions} accessibilityRole="list">
              {suggestions.map((sg) => (
                <Pressable
                  key={`${sg.kind}-${sg.id}`}
                  style={({ pressed }) => [
                    styles.suggestion,
                    pressed && { backgroundColor: colors.surface },
                  ]}
                  accessibilityRole="button"
                  onPress={() => {
                    setQuery("");
                    if (sg.kind === "university")
                      router.push({
                        pathname: "/university/[slug]",
                        params: { slug: sg.id },
                      });
                    else if (sg.kind === "program")
                      router.push({
                        pathname: "/program/[slug]",
                        params: { slug: sg.id },
                      });
                    else searchUniversitiesInCity(sg.id);
                  }}
                >
                  <Ionicons
                    name={
                      sg.kind === "city"
                        ? "location-outline"
                        : sg.kind === "university"
                          ? "business-outline"
                          : "book-outline"
                    }
                    size={20}
                    color={colors.primaryDark}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sgTitle} numberOfLines={1}>
                      {sg.title}
                    </Text>
                    <Text style={styles.sgSub} numberOfLines={1}>
                      {sg.subtitle}
                    </Text>
                  </View>
                </Pressable>
              ))}
              <Pressable
                style={styles.suggestion}
                onPress={() => searchPrograms({ query: query.trim() })}
                accessibilityRole="button"
              >
                <Ionicons name="search" size={20} color={colors.primaryDark} />
                <Text style={[styles.sgTitle, { color: colors.primaryDark }]}>
                  Все результаты по запросу «{query.trim()}»
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {/* 5. Выбор страны */}
        <Section title="Куда поступаем?">
          <View style={styles.grid3}>
            {countries.map((c) => (
              <Pressable
                key={c.code}
                onPress={() =>
                  router.push({
                    pathname: "/country/[code]",
                    params: { code: c.code.toLowerCase() },
                  } as never)
                }
                style={({ pressed }) => [
                  styles.country,
                  pressed && { opacity: 0.85 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={
                  c.status === "soon" ? `${c.ru}: гид по поступлению; каталог вузов готовится` : c.ru
                }
                testID={`country-${c.code}`}
              >
                <Text style={styles.flag}>{c.flag}</Text>
                <Text style={styles.countryName} numberOfLines={1}>
                  {c.ru}
                </Text>
                {c.status === "soon" ? (
                  <Text style={styles.soon}>вузы скоро</Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        </Section>

        {/* 6. Уровень образования */}
        <Section title="Уровень образования">
          <View style={styles.grid2}>
            {LEVEL_TILES.map((l) => (
              <Pressable
                key={l.level}
                onPress={() => searchPrograms({ levels: [l.level] })}
                style={({ pressed }) => [
                  styles.level,
                  pressed && { opacity: 0.85 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`${l.title}, ${l.sub}`}
                testID={`level-${l.level}`}
              >
                <Ionicons name={l.icon} size={22} color={colors.primaryDark} />
                <View style={{ flexShrink: 1 }}>
                  <Text style={styles.levelTitle}>{l.title}</Text>
                  <Text style={styles.levelSub}>{l.sub}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        </Section>

        {/* 7–8. Моё поступление и ближайший дедлайн */}
        <View style={{ marginTop: spacing.xl + 4 }}>
          <MyProgressCard />
        </View>

        {/* Помощь куратора */}
        <Pressable
          onPress={() => router.push("/help" as never)}
          style={({ pressed }) => [styles.help, pressed && { opacity: 0.9 }]}
          accessibilityRole="button"
          testID="home-help"
        >
          <Ionicons
            name="chatbubbles-outline"
            size={28}
            color={colors.primaryDark}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.helpTitle}>Нужна помощь с поступлением?</Text>
            <Text style={styles.helpText}>Твой персональный куратор</Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={colors.primaryDark}
          />
        </Pressable>

        {/* Подготовка к экзаменам */}
        <Pressable
          onPress={() => router.push("/test-prep" as never)}
          style={({ pressed }) => [
            styles.help,
            { backgroundColor: colors.navy },
            pressed && { opacity: 0.9 },
          ]}
          accessibilityRole="button"
          testID="home-test-prep"
        >
          <Ionicons name="school-outline" size={28} color={colors.gold} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.helpTitle, { color: "#FFFFFF" }]}>
              Подготовка к IELTS, TOEFL, CEnT-S
            </Text>
            <Text style={[styles.helpText, { color: "#D7E3F0" }]}>
              Отдельные занятия с куратором — запишитесь
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
        </Pressable>

        {/* Инструменты */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bleed}
          contentContainerStyle={[
            styles.bleedContent,
            { marginTop: spacing.lg },
          ]}
        >
          {TOOLS.map((tool) => (
            <FilterChip
              key={tool.href}
              label={tool.label}
              icon={tool.icon}
              onPress={() => router.push(tool.href as never)}
            />
          ))}
        </ScrollView>

        <RulesHome />

        <Section
          title={s.home.popularUniversities}
          action={{
            title: s.common.showAll,
            onPress: () => {
              setUniversityFilters({
                query: "",
                countries: [],
                cities: [],
                regions: [],
                types: [],
              });
              setTab("universities");
              router.navigate("/search");
            },
          }}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.bleed}
            contentContainerStyle={styles.bleedContent}
          >
            {featured.map((u) => (
              <UniversityCard key={u.id} university={u} variant="tile" />
            ))}
          </ScrollView>
        </Section>

        <Section
          title={s.home.scholarships}
          action={{
            title: s.common.showAll,
            onPress: () => router.navigate("/scholarships"),
          }}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.bleed}
            contentContainerStyle={styles.bleedContent}
          >
            {[...catalog.scholarships]
              .sort(
                (a, b) =>
                  Number((b.country_code ?? "IT") !== "IT") -
                  Number((a.country_code ?? "IT") !== "IT"),
              )
              .slice(0, 8)
              .map((sch) => (
                <ScholarshipCard
                  key={sch.id}
                  scholarship={sch}
                  variant="tile"
                />
              ))}
          </ScrollView>
        </Section>

        <Section
          title={s.home.deadlines}
          action={{
            title: s.common.showAll,
            onPress: () => router.push("/deadlines"),
          }}
        >
          {upcoming(catalog.deadlines, true, 3).length ? (
            upcoming(catalog.deadlines, true, 3).map((d) => (
              <DeadlineCard key={d.id} deadline={d} />
            ))
          ) : (
            <View style={ui.card}>
              <EmptyState
                icon="calendar-outline"
                title={s.home.noDeadlinesTitle}
                text={s.home.noDeadlinesText}
              />
            </View>
          )}
        </Section>

        <Section title={s.home.popularFields}>
          <View style={ui.wrap}>
            {POPULAR_FIELDS.map((id) => (
              <FilterChip
                key={id}
                label={FIELDS.find((f) => f.id === id)!.ru}
                onPress={() => searchPrograms({ fields: [id] })}
              />
            ))}
          </View>
        </Section>

        {/* Об основателе */}
        <Pressable
          onPress={() => router.push("/founder" as never)}
          style={({ pressed }) => [
            ui.card,
            styles.founder,
            pressed && { opacity: 0.9 },
          ]}
          accessibilityRole="button"
          testID="home-founder"
        >
          <View style={styles.founderAvatar}>
            <Text style={styles.founderInitials}>АМ</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.founderName}>Алуа Медетбекова</Text>
            <Text style={ui.muted}>Основатель UNIGO · Study Abroad Mentor</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>

        {catalog.hasDemoData ? (
          <Text style={styles.demo}>{s.common.demoBanner}</Text>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  bellBadge: { position: "absolute", top: 2, right: 0 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  greeting: {
    ...font.h3,
    fontSize: 18,
    color: colors.text,
    marginBottom: spacing.md,
  },
  hero: {
    backgroundColor: colors.navy,
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.md,
  },
  kicker: {
    fontFamily: fonts.semibold,
    fontWeight: "600",
    fontSize: 12,
    letterSpacing: 1.2,
    color: colors.turquoise,
  },
  heroTitle: { ...font.h1, fontSize: 30, lineHeight: 36, color: "#FFFFFF" },
  heroText: { ...font.body, fontSize: 15, color: "rgba(255,255,255,0.82)" },
  heroSearch: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: "#FFFFFF",
    borderRadius: radius.md + 2,
    paddingHorizontal: spacing.md + 2,
    minHeight: 50,
    marginTop: spacing.xs,
  },
  heroInput: {
    flex: 1,
    ...font.body,
    color: colors.text,
    paddingVertical: spacing.sm,
    outlineStyle: "none",
  } as object,
  suggestions: {
    backgroundColor: colors.background,
    borderRadius: radius.md + 2,
    paddingVertical: spacing.xs,
    overflow: "hidden",
  },
  suggestion: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 48,
  },
  sgTitle: { ...font.bodyBold, color: colors.text, flexShrink: 1 },
  sgSub: { ...font.small, color: colors.textMuted },
  grid3: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm + 2 },
  country: {
    flexBasis: "30%",
    flexGrow: 1,
    backgroundColor: colors.background,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.lg,
    gap: 6,
    minHeight: 96,
    ...shadow,
  },
  flag: { fontSize: 30, lineHeight: 36 },
  countryName: {
    fontFamily: fonts.semibold,
    fontWeight: "600",
    fontSize: 14,
    color: colors.text,
  },
  soon: {
    position: "absolute",
    top: 8,
    right: 8,
    fontFamily: fonts.semibold,
    fontWeight: "600",
    fontSize: 10,
    color: colors.textMuted,
    backgroundColor: colors.chip,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    overflow: "hidden",
  },
  grid2: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm + 2 },
  level: {
    flexBasis: "46%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.background,
    borderRadius: radius.lg,
    padding: spacing.lg,
    minHeight: 72,
    ...shadow,
  },
  levelTitle: {
    ...font.bodyBold,
    fontFamily: fonts.bold,
    fontWeight: "700",
    color: colors.text,
  },
  levelSub: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
  },
  help: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.md,
  },
  helpTitle: {
    ...font.bodyBold,
    fontFamily: fonts.bold,
    fontWeight: "700",
    color: colors.text,
  },
  helpText: { ...font.small, color: colors.primaryDark },
  bleed: { marginHorizontal: -spacing.lg },
  bleedContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  founder: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.xl + 4,
  },
  founderAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.navy,
    alignItems: "center",
    justifyContent: "center",
  },
  founderInitials: {
    fontFamily: fonts.bold,
    fontWeight: "700",
    fontSize: 16,
    color: colors.turquoise,
  },
  founderName: {
    ...font.bodyBold,
    fontFamily: fonts.bold,
    fontWeight: "700",
    color: colors.text,
  },
  demo: {
    ...font.small,
    fontSize: 12,
    color: colors.textMuted,
    marginTop: spacing.xl,
    textAlign: "center",
  },
});
