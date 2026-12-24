import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { MONTHLY_REVIEW_STATUS_LABELS, REPORT_SECTIONS, linesToList, type MonthlyReport } from '@uniitalia/shared';
import { listReviews, saveReviewReport, type MonthlyReview } from '../../lib/billing';
import { staffDocuments, type StudentDocument } from '../../lib/documents';
import { notify } from '../../lib/links';
import { StaffGuard } from '../../components/admin/EditScreen';
import { ReviewReport } from '../../components/ReviewReport';
import { Button, EmptyState, FilterChip, LoadingState, Notice, ScreenHeader, ui } from '../../components/ui';
import { colors, font, radius, spacing } from '../../theme';

type Filter = 'open' | 'done';

function ReviewEditor({ r, docs, onSaved }: { r: MonthlyReview; docs: StudentDocument[]; onSaved: () => void }) {
  const init = r.report ?? {};
  const [summary, setSummary] = useState(init.summary ?? '');
  const [lists, setLists] = useState<Record<string, string>>(
    Object.fromEntries(REPORT_SECTIONS.map((s) => [s.key, (init[s.key] ?? []).join('\n')])),
  );
  const [busy, setBusy] = useState(false);
  const student = docs.find((d) => d.user_id === r.user_id);
  const chosen = docs.filter((d) => r.document_ids.includes(d.id));

  const report = (): MonthlyReport => ({
    summary: summary.trim() || undefined,
    ...Object.fromEntries(REPORT_SECTIONS.map((s) => [s.key, linesToList(lists[s.key] ?? '')])),
  });
  const save = async (status: MonthlyReview['status']) => {
    if (status === 'done' && !summary.trim()) return notify('Напишите краткий итог проверки');
    setBusy(true);
    try {
      await saveReviewReport(r.id, status, report());
      notify(status === 'done' ? 'Отчёт отправлен студенту' : 'Черновик сохранён');
      onSaved();
    } catch (e) {
      notify('Ошибка', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[ui.card, { gap: spacing.sm, marginBottom: spacing.md }]} testID="review-card">
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <Text style={ui.h3}>{student ? student.full_name || student.email : 'Студент'}</Text>
        <Text style={styles.status}>{MONTHLY_REVIEW_STATUS_LABELS[r.status]}</Text>
      </View>
      <Text style={ui.muted}>{r.period} · отправлено {new Date(r.created_at).toLocaleDateString('ru-RU')}</Text>
      {r.student_note ? <Text style={ui.body}>«{r.student_note}»</Text> : null}
      <Text style={ui.muted}>Документы: {chosen.length ? chosen.map((d) => d.title || d.file_name || d.category).join(', ') : 'не выбраны'}</Text>
      <View style={ui.wrap}>
        <Button title="Документы студента" icon="folder-open-outline" variant="outline" onPress={() => router.push({ pathname: '/documents', params: { student: r.user_id } })} />
        <Button title="Чат" icon="chatbubbles-outline" variant="ghost" onPress={() => router.push({ pathname: '/admin/chat/[id]', params: { id: r.user_id } } as never)} />
      </View>

      {r.status === 'done' && r.report ? (
        <ReviewReport report={r.report} />
      ) : (
        <View style={{ gap: spacing.sm }}>
          <Text style={styles.label}>Итог</Text>
          <TextInput value={summary} onChangeText={setSummary} multiline maxLength={3000} style={styles.input} placeholder="Коротко: насколько студент готов к подаче" placeholderTextColor={colors.textMuted} testID="review-summary" />
          {REPORT_SECTIONS.map((s) => (
            <View key={s.key} style={{ gap: 4 }}>
              <Text style={styles.label}>{s.title}</Text>
              <TextInput
                value={lists[s.key]}
                onChangeText={(v) => setLists({ ...lists, [s.key]: v })}
                multiline
                maxLength={5000}
                style={styles.input}
                placeholder={`${s.hint} — каждый пункт с новой строки`}
                placeholderTextColor={colors.textMuted}
              />
            </View>
          ))}
          <View style={ui.wrap}>
            <Button title="Сохранить черновик" variant="outline" onPress={() => save('in_progress')} loading={busy} />
            <Button title="Отправить отчёт" icon="send" onPress={() => save('done')} loading={busy} testID="review-done" />
          </View>
        </View>
      )}
    </View>
  );
}

function Reviews() {
  const [rows, setRows] = useState<MonthlyReview[] | null>(null);
  const [docs, setDocs] = useState<StudentDocument[]>([]);
  const [filter, setFilter] = useState<Filter>('open');
  const load = useCallback(() => {
    listReviews().then(setRows).catch((e: Error) => notify('Ошибка', e.message));
    staffDocuments().then(setDocs).catch(() => setDocs([]));
  }, []);
  useFocusEffect(load);

  const list = useMemo(
    () => (rows ?? []).filter((r) => (filter === 'open' ? r.status === 'requested' || r.status === 'in_progress' : r.status === 'done')),
    [rows, filter],
  );

  return (
    <View style={ui.screen}>
      <ScreenHeader title="Ежемесячные проверки" back />
      {!rows ? (
        <LoadingState />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(r) => `${r.id}-${r.status}`}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl * 2 }}
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
          ListHeaderComponent={
            <View style={{ gap: spacing.md, marginBottom: spacing.md }}>
              <Notice text="Студенты Pro и Max раз в месяц отправляют комплект документов. Проверьте документы, заполните отчёт — студент получит уведомление." />
              <View style={ui.wrap}>
                <FilterChip label="Ждут проверки" selected={filter === 'open'} onPress={() => setFilter('open')} />
                <FilterChip label="Готовые" selected={filter === 'done'} onPress={() => setFilter('done')} />
              </View>
            </View>
          }
          ListEmptyComponent={<EmptyState icon="clipboard-outline" title="Проверок нет" />}
          renderItem={({ item }) => <ReviewEditor r={item} docs={docs} onSaved={load} />}
        />
      )}
    </View>
  );
}

export default function ReviewsRoute() {
  return (
    <StaffGuard title="Ежемесячные проверки" students>
      <Reviews />
    </StaffGuard>
  );
}

const styles = StyleSheet.create({
  status: { ...font.small, fontWeight: '700', color: colors.primaryDark },
  label: { ...font.small, fontWeight: '700', color: colors.text },
  input: { ...font.body, color: colors.text, minHeight: 70, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, textAlignVertical: 'top' },
});
