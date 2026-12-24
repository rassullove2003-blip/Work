import React, { useCallback, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  ENGLISH_LEVELS,
  STUDY_FORMAT_LABELS,
  TEST_PREP_VERIFIED_AT,
  TEST_TYPE_LABELS,
  TESTS,
  type StudyFormat,
  type TestInfo,
  type TestType,
} from "@uniitalia/shared";
import { useAuth } from "../lib/auth";
import { myMaxRequests, submitTestPrep, type MyRequest } from "../lib/billing";
import { notify, openOfficial } from "../lib/links";
import {
  Button,
  FilterChip,
  FormField,
  Notice,
  ScreenHeader,
  Section,
  ui,
} from "../components/ui";
import { colors, font, radius, spacing } from "../theme";

const STATUS: Record<MyRequest["status"], string> = {
  new: "Получена, ждёт ответа куратора",
  in_progress: "Куратор подбирает подготовку",
  closed: "Рассмотрена",
};

function TestCard({
  test,
  open,
  onToggle,
}: {
  test: TestInfo;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <View
      style={[
        ui.card,
        { padding: 0, marginBottom: spacing.sm, overflow: "hidden" },
      ]}
    >
      <Pressable
        onPress={onToggle}
        style={styles.head}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID={`test-${test.id}`}
      >
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{TEST_TYPE_LABELS[test.id]}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{test.name}</Text>
          <Text style={ui.muted}>{test.organizer}</Text>
        </View>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={20}
          color={colors.textMuted}
        />
      </Pressable>
      {open ? (
        <View style={styles.body}>
          <Text style={ui.body}>{test.purpose}</Text>
          {test.facts.map((f) => (
            <View key={f} style={styles.item}>
              <Ionicons
                name="checkmark-circle"
                size={18}
                color={colors.secondary}
              />
              <Text style={[ui.body, { flex: 1 }]}>{f}</Text>
            </View>
          ))}
          {test.sources.map((src) => (
            <Pressable
              key={src.url}
              onPress={() => openOfficial(src.url)}
              style={styles.link}
              accessibilityRole="link"
            >
              <Ionicons
                name="open-outline"
                size={16}
                color={colors.primaryDark}
              />
              <Text style={styles.linkText} numberOfLines={1}>
                Источник: {src.title}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function PrepForm({
  userId,
  onSent,
}: {
  userId: string | null;
  onSent: () => void;
}) {
  const [f, setF] = useState({
    name: "",
    contact: "",
    english_level: "",
    target_score: "",
    exam_date: "",
    comment: "",
  });
  const [test, setTest] = useState<TestType | null>(null);
  const [format, setFormat] = useState<StudyFormat>("any");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });

  const send = async () => {
    if (!test) return notify("Выберите экзамен");
    if (!f.name.trim()) return notify("Укажите имя");
    if (f.contact.trim().length < 3)
      return notify("Укажите телефон, Telegram или email");
    if (!consent) return notify("Нужно согласие на обработку данных");
    setBusy(true);
    try {
      await submitTestPrep(userId, {
        name: f.name.trim(),
        contact: f.contact.trim(),
        test_type: test,
        english_level: f.english_level,
        target_score: f.target_score.trim(),
        exam_date: f.exam_date.trim(),
        study_format: format,
        comment: f.comment,
      });
      notify(
        "Заявка отправлена",
        "Куратор свяжется с вами по указанному контакту и расскажет о формате, расписании и стоимости подготовки.",
      );
      onSent();
    } catch (e) {
      notify("Не отправлено", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[ui.card, { gap: spacing.sm }]} testID="test-prep-form">
      <Text style={styles.label}>Какой экзамен *</Text>
      <View style={ui.wrap}>
        {(Object.keys(TEST_TYPE_LABELS) as TestType[]).map((t) => (
          <FilterChip
            key={t}
            label={TEST_TYPE_LABELS[t]}
            selected={test === t}
            onPress={() => setTest(t)}
            testID={`prep-test-${t}`}
          />
        ))}
      </View>
      <FormField
        label="Имя *"
        value={f.name}
        onChangeText={set("name")}
        autoComplete="name"
        maxLength={120}
        testID="prep-name"
      />
      <FormField
        label="Телефон, Telegram или email *"
        value={f.contact}
        onChangeText={set("contact")}
        autoCapitalize="none"
        maxLength={200}
        testID="prep-contact"
      />
      {test !== "cent_s" ? (
        <>
          <Text style={styles.label}>Текущий уровень английского</Text>
          <View style={ui.wrap}>
            {ENGLISH_LEVELS.map((l) => (
              <FilterChip
                key={l}
                label={l}
                selected={f.english_level === l}
                onPress={() =>
                  set("english_level")(f.english_level === l ? "" : l)
                }
              />
            ))}
          </View>
        </>
      ) : null}
      <FormField
        label="Какой балл нужен"
        value={f.target_score}
        onChangeText={set("target_score")}
        placeholder={
          test === "toefl"
            ? "например, 4.5 (≈ 90 по старой шкале)"
            : test === "cent_s"
              ? "проходной балл вуза, если знаете"
              : "например, 6.5"
        }
        maxLength={40}
      />
      <FormField
        label="Когда планируете экзамен"
        value={f.exam_date}
        onChangeText={set("exam_date")}
        placeholder="месяц и год, например март 2027"
        maxLength={40}
      />
      <Text style={styles.label}>Формат занятий</Text>
      <View style={ui.wrap}>
        {(Object.keys(STUDY_FORMAT_LABELS) as StudyFormat[]).map((k) => (
          <FilterChip
            key={k}
            label={STUDY_FORMAT_LABELS[k]}
            selected={format === k}
            onPress={() => setFormat(k)}
          />
        ))}
      </View>
      <FormField
        label="Комментарий"
        value={f.comment}
        onChangeText={set("comment")}
        multiline
        maxLength={2000}
        placeholder="Куда поступаете, что даётся сложнее"
      />
      <FilterChip
        label="Согласен(на) на обработку данных для связи со мной"
        icon={consent ? "checkbox" : "square-outline"}
        selected={consent}
        onPress={() => setConsent(!consent)}
      />
      <Button
        title="Записаться на подготовку"
        icon="send"
        onPress={send}
        loading={busy}
        style={{ marginTop: spacing.sm }}
        testID="prep-send"
      />
    </View>
  );
}

/** Подготовка к IELTS / TOEFL / CEnT-S: официальная информация об экзаменах и запись к куратору. */
export default function TestPrepScreen() {
  const auth = useAuth();
  const [open, setOpen] = useState<string | null>(null);
  const [requests, setRequests] = useState<MyRequest[]>([]);
  const [showForm, setShowForm] = useState(true);

  const load = useCallback(() => {
    if (!auth.userId) return;
    myMaxRequests(auth.userId, "test_prep")
      .then((r) => {
        setRequests(r);
        if (r.length) setShowForm(false);
      })
      .catch(() => {});
  }, [auth.userId]);
  useFocusEffect(load);

  return (
    <KeyboardAvoidingView
      style={ui.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScreenHeader title="Подготовка к экзаменам" back />
      <ScrollView
        contentContainerStyle={ui.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <Text style={styles.heroCaption}>ВНУТРЕННЯЯ ПОДГОТОВКА UNIGO</Text>
          <Text style={styles.heroTitle}>IELTS, TOEFL и CEnT-S</Text>
          <Text style={styles.heroText}>
            Отдельная помощь с подготовкой к языковым экзаменам и вступительному
            тесту для Италии. Оставьте заявку — куратор подберёт формат занятий.
          </Text>
        </View>

        <Section title="Об экзаменах">
          {TESTS.map((t) => (
            <TestCard
              key={t.id}
              test={t}
              open={open === t.id}
              onToggle={() => setOpen(open === t.id ? null : t.id)}
            />
          ))}
          <Text style={[ui.muted, { marginTop: spacing.xs }]}>
            Данные с официальных сайтов организаторов, проверено{" "}
            {new Date(TEST_PREP_VERIFIED_AT).toLocaleDateString("ru-RU")}. Какой
            экзамен и балл нужен — смотрите в правилах выбранной программы.
          </Text>
        </Section>

        <Section title="Записаться на подготовку">
          <View style={{ marginBottom: spacing.md }}>
            <Notice text="Это заявка, а не оплата. Расписание, формат и стоимость занятий куратор сообщит лично. Регистрацию на сам экзамен делает студент на официальном сайте организатора." />
          </View>
          {requests.length ? (
            <View
              style={[ui.card, { gap: 4, marginBottom: spacing.md }]}
              testID="prep-status"
            >
              <Text style={styles.caption}>ВАША ЗАЯВКА</Text>
              <Text style={ui.body}>
                от{" "}
                {new Date(requests[0].created_at).toLocaleDateString("ru-RU")}
              </Text>
              <Text style={[ui.body, { fontWeight: "700" }]}>
                {STATUS[requests[0].status]}
              </Text>
            </View>
          ) : null}
          {showForm ? (
            <PrepForm
              userId={auth.userId}
              onSent={() => {
                setShowForm(false);
                load();
              }}
            />
          ) : (
            <Button
              title="Отправить новую заявку"
              variant="ghost"
              onPress={() => setShowForm(true)}
            />
          )}
          {!auth.userId ? (
            <Text style={[ui.muted, { marginTop: spacing.sm }]}>
              Войдите в аккаунт, чтобы видеть статус заявки в приложении.
            </Text>
          ) : null}
        </Section>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.navy,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  heroCaption: { ...font.caption, color: colors.gold },
  heroTitle: { ...font.h2, color: "#FFFFFF" },
  heroText: { ...font.body, color: "#D7E3F0" },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    minHeight: 64,
  },
  badge: {
    minWidth: 72,
    paddingHorizontal: 8,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { ...font.small, fontWeight: "800", color: colors.primaryDark },
  title: { ...font.bodyBold, color: colors.text },
  body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: 8 },
  item: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" },
  link: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32 },
  linkText: {
    ...font.small,
    fontWeight: "600",
    color: colors.primaryDark,
    flexShrink: 1,
  },
  label: {
    ...font.small,
    fontWeight: "700",
    color: colors.text,
    marginTop: spacing.sm,
  },
  caption: { ...font.caption, color: colors.primaryDark },
});
