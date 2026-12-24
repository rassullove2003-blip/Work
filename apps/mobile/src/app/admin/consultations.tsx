import React, { useCallback, useMemo, useState } from "react";
import {
  FlatList,
  Linking,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import {
  STUDY_FORMAT_LABELS,
  TEST_TYPE_LABELS,
  type StudyFormat,
  type TestType,
} from "@uniitalia/shared";
import { supabase } from "../../lib/supabase";
import { useCatalog } from "../../lib/catalog";
import { notify } from "../../lib/links";
import { StaffGuard } from "../../components/admin/EditScreen";
import {
  Button,
  EmptyState,
  FilterChip,
  LoadingState,
  Notice,
  ScreenHeader,
  ui,
} from "../../components/ui";
import { colors, font, radius, spacing } from "../../theme";

type Status = "new" | "in_progress" | "closed";
interface Request {
  id: string;
  user_id: string | null;
  name: string;
  country: string | null;
  contact: string;
  education_level: string | null;
  field: string | null;
  comment: string | null;
  status: Status;
  staff_note: string | null;
  source: string | null;
  created_at: string;
  kind: "consultation" | "max" | "test_prep";
  test_type: TestType | null;
  target_score: string | null;
  exam_date: string | null;
  study_format: StudyFormat | null;
  age: number | null;
  desired_level: string | null;
  preferred_countries: string[] | null;
  english_level: string | null;
  budget: string | null;
  target_year: string | null;
  needs_scholarship: boolean | null;
  help_types: string[] | null;
  max_approved: boolean;
}

const STATUS: { id: Status; ru: string }[] = [
  { id: "new", ru: "Новые" },
  { id: "in_progress", ru: "В работе" },
  { id: "closed", ru: "Закрытые" },
];

/** Ссылка для связи по контакту: телефон, email или Telegram. */
function contactLink(c: string): string | null {
  const v = c.trim();
  if (/^\S+@\S+\.\S+$/.test(v)) return `mailto:${v}`;
  if (/^@?[A-Za-z0-9_]{5,}$/.test(v) && !/^\d+$/.test(v))
    return `https://t.me/${v.replace(/^@/, "")}`;
  const digits = v.replace(/[^\d+]/g, "");
  if (digits.replace("+", "").length >= 7) return `tel:${digits}`;
  return null;
}

function RequestCard({ r, onChanged }: { r: Request; onChanged: () => void }) {
  const catalog = useCatalog();
  const [note, setNote] = useState(r.staff_note ?? "");
  const [busy, setBusy] = useState(false);
  const program = r.source?.startsWith("program:")
    ? catalog.programBySlug(r.source.slice(8))
    : undefined;
  const link = contactLink(r.contact);

  const save = async (patch: Partial<Request>) => {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase
      .from("consultation_requests")
      .update(patch)
      .eq("id", r.id);
    setBusy(false);
    if (error) notify("Не удалось сохранить", error.message);
    onChanged();
  };

  return (
    <View
      style={[ui.card, { gap: spacing.sm, marginBottom: spacing.md }]}
      testID="consultation-card"
    >
      {r.kind === "max" ? (
        <Text style={styles.maxBadge}>ЗАЯВКА НА UNIGO MAX</Text>
      ) : null}
      {r.kind === "test_prep" ? (
        <Text style={styles.maxBadge}>
          ПОДГОТОВКА К{" "}
          {r.test_type
            ? TEST_TYPE_LABELS[r.test_type].toUpperCase()
            : "ЭКЗАМЕНУ"}
        </Text>
      ) : null}
      <View style={[ui.row, { justifyContent: "space-between" }]}>
        <Text style={ui.h3}>
          {r.name}
          {r.age ? `, ${r.age}` : ""}
        </Text>
        <Text style={styles.small}>
          {new Date(r.created_at).toLocaleString("ru-RU", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </Text>
      </View>
      <Text
        style={[
          ui.body,
          link && { color: colors.secondary, fontWeight: "600" },
        ]}
        onPress={link ? () => Linking.openURL(link) : undefined}
        selectable
      >
        {r.contact}
      </Text>
      <Text style={ui.muted}>
        {[r.country, r.education_level, r.field].filter(Boolean).join(" · ") ||
          "Без подробностей"}
      </Text>
      {r.kind === "test_prep" ? (
        <View style={{ gap: 2 }}>
          {[
            r.english_level && `Английский сейчас: ${r.english_level}`,
            r.target_score && `Нужен балл: ${r.target_score}`,
            r.exam_date && `Экзамен: ${r.exam_date}`,
            r.study_format && `Формат: ${STUDY_FORMAT_LABELS[r.study_format]}`,
          ]
            .filter(Boolean)
            .map((t) => (
              <Text key={String(t)} style={ui.body}>
                {t}
              </Text>
            ))}
        </View>
      ) : null}
      {r.kind === "max" ? (
        <View style={{ gap: 2 }}>
          {[
            r.desired_level && `Хочет: ${r.desired_level}`,
            r.preferred_countries?.length &&
              `Страны: ${r.preferred_countries.join(", ")}`,
            r.english_level && `Английский: ${r.english_level}`,
            r.budget && `Бюджет: ${r.budget}`,
            r.target_year && `Год поступления: ${r.target_year}`,
            r.needs_scholarship != null &&
              `Стипендия: ${r.needs_scholarship ? "нужна" : "не нужна"}`,
            r.help_types?.length && `Помощь: ${r.help_types.join(", ")}`,
          ]
            .filter(Boolean)
            .map((t) => (
              <Text key={String(t)} style={ui.body}>
                {t}
              </Text>
            ))}
          {r.user_id ? (
            <Button
              title={
                r.max_approved
                  ? "Оплата Max открыта студенту"
                  : "Одобрить — открыть оплату Max"
              }
              icon={r.max_approved ? "checkmark-circle" : "card-outline"}
              variant={r.max_approved ? "ghost" : "secondary"}
              disabled={r.max_approved}
              onPress={() =>
                save({
                  max_approved: true,
                  status: r.status === "new" ? "in_progress" : r.status,
                })
              }
              loading={busy}
              testID="approve-max"
            />
          ) : (
            <Text style={styles.small}>
              Гость без аккаунта: чтобы оплатить в приложении, ему нужно
              зарегистрироваться и отправить заявку из аккаунта.
            </Text>
          )}
        </View>
      ) : null}
      {program ? (
        <Text
          style={styles.link}
          onPress={() =>
            router.push({
              pathname: "/program/[slug]",
              params: { slug: program.slug },
            })
          }
        >
          Программа: {program.title_original}
        </Text>
      ) : null}
      {r.comment ? (
        <View style={styles.comment}>
          <Text style={ui.body} selectable>
            {r.comment}
          </Text>
        </View>
      ) : null}
      {r.user_id ? (
        <Button
          title="Написать в чат"
          icon="chatbubbles-outline"
          variant="ghost"
          onPress={() =>
            router.push({
              pathname: "/admin/chat/[id]",
              params: { id: r.user_id! },
            } as never)
          }
        />
      ) : (
        <Text style={styles.small}>
          Гость без аккаунта — свяжитесь по контакту.
        </Text>
      )}
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="Заметка для команды (студент её не видит)"
        placeholderTextColor={colors.textMuted}
        multiline
        maxLength={2000}
        style={styles.input}
      />
      <View style={ui.wrap}>
        {STATUS.map((s) => (
          <FilterChip
            key={s.id}
            label={s.ru}
            selected={r.status === s.id}
            onPress={() =>
              save({ status: s.id, staff_note: note.trim() || null })
            }
          />
        ))}
        {note !== (r.staff_note ?? "") ? (
          <Button
            title="Сохранить заметку"
            variant="outline"
            onPress={() => save({ staff_note: note.trim() || null })}
            loading={busy}
          />
        ) : null}
      </View>
    </View>
  );
}

function Consultations() {
  const [rows, setRows] = useState<Request[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("new");

  const load = useCallback(() => {
    if (!supabase) return;
    supabase
      .from("consultation_requests")
      .select(
        "id, user_id, name, country, contact, education_level, field, comment, status, staff_note, source, created_at, kind, age, desired_level, preferred_countries, english_level, budget, target_year, needs_scholarship, help_types, max_approved, test_type, target_score, exam_date, study_format",
      )
      .order("created_at", { ascending: false })
      .limit(500)
      .then(({ data, error: e }) => {
        if (e) setError("Не удалось загрузить заявки");
        else setRows((data ?? []) as Request[]);
      });
  }, []);
  useFocusEffect(load);

  const list = useMemo(
    () => (rows ?? []).filter((r) => r.status === status),
    [rows, status],
  );
  const count = (s: Status) =>
    (rows ?? []).filter((r) => r.status === s).length;

  return (
    <View style={ui.screen}>
      <ScreenHeader title="Заявки на консультацию" back />
      {error ? (
        <EmptyState icon="alert-circle-outline" title={error} />
      ) : !rows ? (
        <LoadingState />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: spacing.xxl * 2,
          }}
          refreshControl={
            <RefreshControl refreshing={false} onRefresh={load} />
          }
          ListHeaderComponent={
            <View style={{ gap: spacing.md, marginBottom: spacing.md }}>
              <Notice text="Заявки из формы «Получить помощь с поступлением» и заявки на UNIGO Max. Нажмите на контакт, чтобы позвонить, написать на почту или в Telegram. «В работе» отмечает вас ответственным." />
              <View style={ui.wrap}>
                {STATUS.map((s) => (
                  <FilterChip
                    key={s.id}
                    label={`${s.ru} (${count(s.id)})`}
                    selected={status === s.id}
                    onPress={() => setStatus(s.id)}
                  />
                ))}
              </View>
            </View>
          }
          ListEmptyComponent={
            <EmptyState icon="mail-open-outline" title="Заявок нет" />
          }
          renderItem={({ item }) => (
            <RequestCard
              key={`${item.id}-${item.status}`}
              r={item}
              onChanged={load}
            />
          )}
        />
      )}
    </View>
  );
}

export default function ConsultationsRoute() {
  return (
    <StaffGuard title="Заявки на консультацию" students>
      <Consultations />
    </StaffGuard>
  );
}

const styles = StyleSheet.create({
  maxBadge: { ...font.caption, color: colors.secondary },
  small: { fontSize: 12, color: colors.textMuted },
  link: { ...font.small, color: colors.secondary, fontWeight: "600" },
  comment: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  input: {
    ...font.body,
    color: colors.text,
    minHeight: 56,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    textAlignVertical: "top",
  },
});
