import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  APPLICATION_STATUS_LABELS,
  CRM_DOCUMENT_COLUMNS,
  crmDocumentStatus,
  documentStatusInfo,
  PLAN_FEATURES,
  SCHOLARSHIP_STATUS_LABELS,
  VISA_STATUS_LABELS,
  type PlanId,
} from '@uniitalia/shared';
import { useStaff } from '../../../lib/staff';
import { assignMentor, loadMentors, loadStudents, saveCrm, type Mentor, type StudentRow } from '../../../lib/crm';
import { notify } from '../../../lib/links';
import { StaffGuard } from '../../../components/admin/EditScreen';
import { Button, EmptyState, FilterChip, FormField, InfoRow, LoadingState, Notice, ScreenHeader, Section, ui } from '../../../components/ui';
import { colors, font, spacing } from '../../../theme';

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function StudentCard({ id }: { id: string }) {
  const { isAdmin } = useStaff();
  const [row, setRow] = useState<StudentRow | null | undefined>(undefined);
  const [mentors, setMentors] = useState<Mentor[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [nextAction, setNextAction] = useState('');
  const [due, setDue] = useState('');
  const [scholarship, setScholarship] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [dueError, setDueError] = useState<string | null>(null);

  const load = useCallback(() => {
    loadStudents()
      .then((rows) => {
        const r = rows.find((x) => x.user_id === id) ?? null;
        setRow(r);
        if (r) {
          setNextAction(r.next_action ?? '');
          setDue(r.next_action_due ?? '');
          setScholarship(r.scholarship_status);
          setNote(r.staff_note ?? '');
        }
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);
  useFocusEffect(load);
  useEffect(() => {
    loadMentors().then(setMentors).catch(() => {});
  }, []);

  const save = async () => {
    if (due && !DATE_RE.test(due)) return setDueError('Формат даты: ГГГГ-ММ-ДД, например 2027-02-15');
    setDueError(null);
    setSaving(true);
    try {
      await saveCrm(id, { next_action: nextAction.trim() || null, next_action_due: due || null, scholarship_status: scholarship, staff_note: note.trim() || null });
      notify('Сохранено', 'Карточка студента обновлена.');
      load();
    } catch (e) {
      notify('Не сохранено', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const setMentor = async (m: Mentor | null) => {
    try {
      await assignMentor([id], m?.user_id ?? null);
      notify('Готово', m ? `Куратор: ${m.name}. Студент и куратор получат уведомление.` : 'Куратор снят.');
      load();
    } catch (e) {
      notify('Не получилось', (e as Error).message);
    }
  };

  if (error) return <EmptyState icon="alert-circle-outline" title={error} />;
  if (row === undefined) return <LoadingState />;
  if (!row) return <EmptyState icon="person-outline" title="Студент не найден" text="Возможно, аккаунт удалён или это сотрудник." />;

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl * 2 }} keyboardShouldPersistTaps="handled">
      <View style={ui.wrap}>
        <Button title="Чат" icon="chatbubbles-outline" variant="secondary" onPress={() => router.push({ pathname: '/admin/chat/[id]', params: { id } } as never)} testID="crm-open-chat" />
        <Button title="Документы" icon="folder-open-outline" variant="outline" onPress={() => router.push({ pathname: '/documents', params: { student: id } })} />
      </View>

      <Section title="Профиль">
        <View style={ui.card}>
          <InfoRow label="Почта" value={row.email} />
          <InfoRow label="Телефон" value={row.phone || '—'} muted={!row.phone} />
          <InfoRow label="Мессенджер" value={row.messenger || '—'} muted={!row.messenger} />
          <InfoRow label="Страна" value={row.country || '—'} muted={!row.country} />
          <InfoRow label="Гражданство" value={row.citizenship || '—'} muted={!row.citizenship} />
          <InfoRow label="Образование" value={row.education_level || '—'} muted={!row.education_level} />
          <InfoRow label="Год поступления" value={row.target_year || '—'} muted={!row.target_year} />
          <InfoRow label="Тариф" value={PLAN_FEATURES[row.plan as PlanId]?.title ?? row.plan} />
          <InfoRow label="Регистрация" value={date(row.registered_at)} />
          <InfoRow label="Последняя активность" value={date(row.last_activity)} />
        </View>
      </Section>

      <Section title="Заявки">
        {row.applications ? (
          <View style={ui.card}>
            <InfoRow label="Всего заявок" value={`${row.applications} · подано ${row.submitted} · зачислен ${row.accepted}`} />
            <InfoRow label="Университеты" value={row.universities || '—'} />
            <InfoRow label="Программы" value={row.programs || '—'} />
            <InfoRow label="Этапы" value={row.stages.map((s) => APPLICATION_STATUS_LABELS[s as keyof typeof APPLICATION_STATUS_LABELS] ?? s).join(', ')} />
            <InfoRow label="Ближайший дедлайн" value={date(row.nearest_deadline)} muted={!row.nearest_deadline} />
            <InfoRow label="Не оплачен взнос" value={row.fee_pending ? `${row.fee_pending} заявк.` : 'нет'} />
            <InfoRow label="Виза" value={row.visa_status ? VISA_STATUS_LABELS[row.visa_status as keyof typeof VISA_STATUS_LABELS] ?? row.visa_status : '—'} />
            <Text style={ui.muted}>Подробности и смена этапа — в разделе «Заявки студентов».</Text>
          </View>
        ) : (
          <Notice text="Студент ещё не добавил ни одной программы в заявки." />
        )}
      </Section>

      <Section title="Документы">
        <View style={ui.card}>
          {CRM_DOCUMENT_COLUMNS.map((c) => {
            const st = crmDocumentStatus(row.documents, c.categories);
            return <InfoRow key={c.key} label={c.ru} value={st ? documentStatusInfo(st).ru : 'Не загружен'} muted={!st} />;
          })}
        </View>
      </Section>

      <Section title="Куратор">
        <View style={[ui.card, { gap: spacing.sm }]}>
          <Text style={styles.value}>{row.mentor_name ?? 'Не назначен'}</Text>
          {isAdmin ? (
            <View style={ui.wrap}>
              {mentors.map((m) => (
                <FilterChip key={m.user_id} label={m.name} selected={row.mentor_id === m.user_id} onPress={() => setMentor(m)} testID="crm-mentor-chip" />
              ))}
              {row.mentor_id ? <FilterChip label="Снять куратора" icon="person-remove-outline" onPress={() => setMentor(null)} /> : null}
            </View>
          ) : (
            <Text style={ui.muted}>Назначает и меняет куратора администратор.</Text>
          )}
        </View>
      </Section>

      <Section title="Работа со студентом">
        <View style={[ui.card, { gap: spacing.md }]}>
          <FormField label="Следующее действие" value={nextAction} onChangeText={setNextAction} maxLength={500} placeholder="Например: проверить мотивационное письмо" testID="crm-next-action" />
          <FormField label="Срок (ГГГГ-ММ-ДД)" value={due} onChangeText={setDue} maxLength={10} placeholder="2027-02-15" error={dueError} autoCapitalize="none" testID="crm-next-due" />
          <Text style={styles.label}>Стипендия</Text>
          <View style={ui.wrap}>
            {Object.entries(SCHOLARSHIP_STATUS_LABELS).map(([k, v]) => (
              <FilterChip key={k} label={v} selected={scholarship === k} onPress={() => setScholarship(scholarship === k ? null : k)} />
            ))}
          </View>
          <FormField label="Комментарий (видят только сотрудники)" value={note} onChangeText={setNote} maxLength={4000} multiline style={{ minHeight: 96, textAlignVertical: 'top' }} testID="crm-note" />
          <Button title="Сохранить" icon="checkmark" onPress={save} loading={saving} testID="crm-save" />
        </View>
      </Section>
    </ScrollView>
  );
}

export default function StudentRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <StaffGuard title="Студент" students>
      <View style={ui.screen}>
        <ScreenHeader title="Карточка студента" back />
        <StudentCard id={String(id)} />
      </View>
    </StaffGuard>
  );
}

const styles = StyleSheet.create({
  value: { ...font.bodyBold, color: colors.text },
  label: { ...font.small, fontWeight: '700', color: colors.text },
});
