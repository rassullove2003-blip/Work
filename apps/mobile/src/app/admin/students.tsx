import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  APPLICATION_STATUS_LABELS,
  CRM_DOCUMENT_COLUMNS,
  crmDocumentStatus,
  documentStatusInfo,
  normalize,
  PLAN_FEATURES,
  SCHOLARSHIP_STATUS_LABELS,
  toCsv,
  VISA_STATUS_LABELS,
  type PlanId,
} from '@uniitalia/shared';
import { useAuth } from '../../lib/auth';
import { useStaff } from '../../lib/staff';
import { assignMentor, loadMentors, loadStudents, saveTextFile, type Mentor, type StudentRow } from '../../lib/crm';
import { confirmAction, notify } from '../../lib/links';
import { StaffGuard } from '../../components/admin/EditScreen';
import { Button, EmptyState, FilterChip, LoadingState, Notice, ScreenHeader, SearchInput, ui } from '../../components/ui';
import { colors, font, radius, spacing } from '../../theme';

type Filter = 'all' | 'mine' | 'no_mentor' | 'unread' | 'overdue' | 'with_apps';
type Sort = 'activity' | 'name' | 'deadline' | 'registered';

const TONE: Record<string, { bg: string; fg: string }> = {
  success: { bg: '#E3F5EA', fg: '#1E7A46' },
  info: { bg: '#E6F2F8', fg: '#1F6E8C' },
  warning: { bg: '#FFF4DB', fg: '#8A5A00' },
  danger: { bg: '#FDE7E7', fg: '#B42318' },
  muted: { bg: '#F0F2F5', fg: '#5B6573' },
};

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const today = () => new Date().toISOString().slice(0, 10);
const planName = (p: string) => PLAN_FEATURES[p as PlanId]?.title ?? p;
const stageText = (r: StudentRow) => r.stages.map((s) => APPLICATION_STATUS_LABELS[s as keyof typeof APPLICATION_STATUS_LABELS] ?? s).join(', ');

function Pill({ text, tone = 'muted' }: { text: string; tone?: string }) {
  const t = TONE[tone] ?? TONE.muted;
  return (
    <View style={[styles.pill, { backgroundColor: t.bg }]}>
      <Text style={[styles.pillText, { color: t.fg }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

function StudentCard({ r, selecting, selected, onToggle }: { r: StudentRow; selecting: boolean; selected: boolean; onToggle: () => void }) {
  const overdue = !!r.next_action_due && r.next_action_due < today();
  return (
    <Pressable
      onPress={selecting ? onToggle : () => router.push({ pathname: '/admin/student/[id]', params: { id: r.user_id } } as never)}
      onLongPress={onToggle}
      style={({ pressed }) => [styles.card, selected && styles.cardSelected, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
      testID="crm-student"
    >
      <View style={[ui.row, { alignItems: 'flex-start' }]}>
        {selecting ? <Ionicons name={selected ? 'checkbox' : 'square-outline'} size={22} color={colors.secondary} style={{ marginTop: 2 }} /> : null}
        <View style={{ flex: 1, gap: 2 }}>
          <View style={ui.row}>
            <Text style={[styles.name, { flex: 1 }]} numberOfLines={1}>
              {r.full_name || r.email}
            </Text>
            {r.unread_chat ? <Ionicons name="chatbubble-ellipses" size={18} color={colors.secondary} accessibilityLabel="Есть непрочитанные сообщения" /> : null}
            <Pill text={planName(r.plan)} tone={r.plan === 'free' ? 'muted' : 'info'} />
          </View>
          <Text style={styles.small} numberOfLines={1}>
            {[r.full_name ? r.email : null, r.country, r.education_level].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>

      <Text style={styles.line} numberOfLines={2}>
        <Text style={styles.label}>Куратор: </Text>
        {r.mentor_name ?? <Text style={{ color: '#B42318' }}>не назначен</Text>}
        {r.applications ? (
          <Text>
            {'   '}
            <Text style={styles.label}>Заявки: </Text>
            {r.applications} · подано {r.submitted}
            {r.accepted ? ` · зачислен ${r.accepted}` : ''}
          </Text>
        ) : null}
      </Text>
      {r.universities ? (
        <Text style={styles.small} numberOfLines={2}>
          {r.universities}
        </Text>
      ) : null}

      <View style={styles.pills}>
        {CRM_DOCUMENT_COLUMNS.map((c) => {
          const st = crmDocumentStatus(r.documents, c.categories);
          const info = st ? documentStatusInfo(st) : null;
          return <Pill key={c.key} text={`${c.ru}: ${info ? info.ru.toLowerCase() : 'нет'}`} tone={info?.tone ?? 'warning'} />;
        })}
        {r.fee_pending ? <Pill text={`Взнос не оплачен: ${r.fee_pending}`} tone="warning" /> : null}
        {r.visa_status ? <Pill text={`Виза: ${VISA_STATUS_LABELS[r.visa_status as keyof typeof VISA_STATUS_LABELS] ?? r.visa_status}`} tone="info" /> : null}
        {r.scholarship_status ? <Pill text={`Стипендия: ${SCHOLARSHIP_STATUS_LABELS[r.scholarship_status] ?? r.scholarship_status}`} tone="info" /> : null}
        {r.nearest_deadline ? <Pill text={`Дедлайн: ${date(r.nearest_deadline)}`} tone="warning" /> : null}
      </View>

      {r.next_action ? (
        <Text style={[styles.line, overdue && { color: '#B42318' }]} numberOfLines={2}>
          <Text style={styles.label}>Следующее действие: </Text>
          {r.next_action}
          {r.next_action_due ? ` (до ${date(r.next_action_due)}${overdue ? ', просрочено' : ''})` : ''}
        </Text>
      ) : null}
    </Pressable>
  );
}

function exportCsv(rows: StudentRow[]) {
  const header = [
    'Имя', 'Email', 'Телефон', 'Мессенджер', 'Страна', 'Гражданство', 'Уровень образования', 'Год поступления', 'Тариф',
    'Заявок', 'Университеты', 'Программы', 'Этапы заявок', 'Подано', 'Зачислен', 'Не оплачен взнос', 'Ближайший дедлайн',
    ...CRM_DOCUMENT_COLUMNS.map((c) => c.ru),
    'Статус визы', 'Статус стипендии', 'Куратор', 'Следующее действие', 'Срок действия', 'Комментарий', 'Регистрация', 'Последняя активность',
  ];
  const lines = rows.map((r) => [
    r.full_name, r.email, r.phone, r.messenger, r.country, r.citizenship, r.education_level, r.target_year, planName(r.plan),
    r.applications, r.universities, r.programs, stageText(r), r.submitted, r.accepted, r.fee_pending, date(r.nearest_deadline),
    ...CRM_DOCUMENT_COLUMNS.map((c) => {
      const st = crmDocumentStatus(r.documents, c.categories);
      return st ? documentStatusInfo(st).ru : 'Нет';
    }),
    r.visa_status ? VISA_STATUS_LABELS[r.visa_status as keyof typeof VISA_STATUS_LABELS] ?? r.visa_status : '',
    r.scholarship_status ? SCHOLARSHIP_STATUS_LABELS[r.scholarship_status] ?? r.scholarship_status : '',
    r.mentor_name, r.next_action, date(r.next_action_due), r.staff_note, date(r.registered_at), date(r.last_activity),
  ]);
  return toCsv([header, ...lines]);
}

function Students() {
  const { userId } = useAuth();
  const { isAdmin } = useStaff();
  const [rows, setRows] = useState<StudentRow[] | null>(null);
  const [mentors, setMentors] = useState<Mentor[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [mentorFilter, setMentorFilter] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('activity');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    loadStudents()
      .then((r) => {
        setRows(r);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
    loadMentors().then(setMentors).catch(() => {});
  }, []);
  useFocusEffect(load);

  const list = useMemo(() => {
    const t = today();
    const filtered = (rows ?? [])
      .filter((r) =>
        filter === 'mine'
          ? r.mentor_id === userId
          : filter === 'no_mentor'
            ? !r.mentor_id
            : filter === 'unread'
              ? r.unread_chat
              : filter === 'overdue'
                ? !!r.next_action_due && r.next_action_due < t
                : filter === 'with_apps'
                  ? r.applications > 0
                  : true,
      )
      .filter((r) => !mentorFilter || r.mentor_id === mentorFilter)
      .filter(
        (r) =>
          !q ||
          normalize([r.full_name, r.email, r.phone, r.messenger, r.country, r.universities, r.programs, r.next_action].filter(Boolean).join(' ')).includes(
            normalize(q),
          ),
      );
    const by: Record<Sort, (a: StudentRow, b: StudentRow) => number> = {
      activity: (a, b) => (b.last_activity ?? '').localeCompare(a.last_activity ?? ''),
      name: (a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email, 'ru'),
      deadline: (a, b) => (a.nearest_deadline ?? '9999').localeCompare(b.nearest_deadline ?? '9999'),
      registered: (a, b) => b.registered_at.localeCompare(a.registered_at),
    };
    return filtered.sort(by[sort]);
  }, [rows, filter, mentorFilter, q, sort, userId]);

  const toggle = (id: string) => {
    setSelecting(true);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const bulkAssign = async (m: Mentor | null) => {
    const ids = [...selected];
    if (!ids.length) return notify('Выберите студентов');
    const ok = await confirmAction(
      m ? 'Назначить куратора?' : 'Снять куратора?',
      m ? `${m.name} станет куратором для ${ids.length} студ.` : `У ${ids.length} студ. не будет куратора.`,
      m ? 'Назначить' : 'Снять',
    );
    if (!ok) return;
    setBusy(true);
    try {
      const n = await assignMentor(ids, m?.user_id ?? null);
      notify('Готово', `Обновлено карточек: ${n}. Студенты и куратор получат уведомление.`);
      setSelected(new Set());
      setSelecting(false);
      load();
    } catch (e) {
      notify('Не получилось', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const doExport = async () => {
    const pick = selected.size ? list.filter((r) => selected.has(r.user_id)) : list;
    try {
      await saveTextFile(`unigo-students-${today()}.csv`, exportCsv(pick));
    } catch (e) {
      notify('Не удалось выгрузить', (e as Error).message);
    }
  };

  const counts = useMemo(() => {
    const t = today();
    const r = rows ?? [];
    return {
      mine: r.filter((x) => x.mentor_id === userId).length,
      no_mentor: r.filter((x) => !x.mentor_id).length,
      unread: r.filter((x) => x.unread_chat).length,
      overdue: r.filter((x) => !!x.next_action_due && x.next_action_due < t).length,
      with_apps: r.filter((x) => x.applications > 0).length,
    };
  }, [rows, userId]);

  return (
    <View style={ui.screen}>
      <ScreenHeader title="Студенты" back />
      {error ? (
        <EmptyState icon="alert-circle-outline" title={error} />
      ) : !rows ? (
        <LoadingState />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(r) => r.user_id}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xxl * 3 }}
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={{ gap: spacing.md, marginBottom: spacing.sm }}>
              <Text style={ui.muted}>
                Всего студентов: {rows.length}. Нажмите на карточку, чтобы открыть профиль, заявки и документы. Долгое нажатие — выбрать несколько.
              </Text>
              <SearchInput placeholder="Имя, почта, телефон, вуз, программа" value={q} onChangeText={setQ} onClear={() => setQ('')} testID="crm-search" />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                <FilterChip label="Все" selected={filter === 'all'} onPress={() => setFilter('all')} />
                <FilterChip label={`Мои (${counts.mine})`} selected={filter === 'mine'} onPress={() => setFilter('mine')} />
                <FilterChip label={`Без куратора (${counts.no_mentor})`} selected={filter === 'no_mentor'} onPress={() => setFilter('no_mentor')} testID="crm-no-mentor" />
                <FilterChip label={`Новые сообщения (${counts.unread})`} selected={filter === 'unread'} onPress={() => setFilter('unread')} />
                <FilterChip label={`Просрочено (${counts.overdue})`} selected={filter === 'overdue'} onPress={() => setFilter('overdue')} />
                <FilterChip label={`С заявками (${counts.with_apps})`} selected={filter === 'with_apps'} onPress={() => setFilter('with_apps')} />
              </ScrollView>
              {mentors.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                  <FilterChip label="Любой куратор" icon="people-outline" selected={!mentorFilter} onPress={() => setMentorFilter(null)} />
                  {mentors.map((m) => (
                    <FilterChip key={m.user_id} label={m.name} selected={mentorFilter === m.user_id} onPress={() => setMentorFilter(mentorFilter === m.user_id ? null : m.user_id)} />
                  ))}
                </ScrollView>
              ) : null}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                <Text style={[styles.small, { alignSelf: 'center' }]}>Сортировка:</Text>
                <FilterChip label="Активность" selected={sort === 'activity'} onPress={() => setSort('activity')} />
                <FilterChip label="Имя" selected={sort === 'name'} onPress={() => setSort('name')} />
                <FilterChip label="Ближайший дедлайн" selected={sort === 'deadline'} onPress={() => setSort('deadline')} />
                <FilterChip label="Новые" selected={sort === 'registered'} onPress={() => setSort('registered')} />
              </ScrollView>
              <View style={ui.wrap}>
                <Button
                  title={selecting ? `Выбрано: ${selected.size}` : 'Выбрать несколько'}
                  icon={selecting ? 'close' : 'checkbox-outline'}
                  variant="outline"
                  onPress={() => {
                    setSelecting(!selecting);
                    setSelected(new Set());
                  }}
                  testID="crm-select"
                />
                {selecting ? <Button title="Выбрать все в списке" variant="ghost" onPress={() => setSelected(new Set(list.map((r) => r.user_id)))} /> : null}
                <Button title={selected.size ? 'Скачать выбранных (CSV)' : 'Скачать список (CSV / Excel)'} icon="download-outline" variant="ghost" onPress={doExport} testID="crm-export" />
              </View>
              {selecting && selected.size ? (
                isAdmin ? (
                  <View style={[ui.card, { gap: spacing.sm }]} testID="crm-bulk">
                    <Text style={styles.label}>Назначить куратора выбранным студентам</Text>
                    <View style={ui.wrap}>
                      {mentors.map((m) => (
                        <FilterChip key={m.user_id} label={m.name} icon="person-add-outline" onPress={busy ? undefined : () => bulkAssign(m)} />
                      ))}
                      <FilterChip label="Снять куратора" icon="person-remove-outline" onPress={busy ? undefined : () => bulkAssign(null)} />
                    </View>
                  </View>
                ) : (
                  <Notice text="Назначать кураторов может администратор. Вы можете выгрузить выбранных студентов в CSV." />
                )
              ) : null}
            </View>
          }
          ListEmptyComponent={<EmptyState icon="people-outline" title="Студенты не найдены" text="Измените фильтры или поиск." />}
          renderItem={({ item }) => <StudentCard r={item} selecting={selecting} selected={selected.has(item.user_id)} onToggle={() => toggle(item.user_id)} />}
        />
      )}
    </View>
  );
}

export default function StudentsScreen() {
  return (
    <StaffGuard title="Студенты" students>
      <Students />
    </StaffGuard>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.background, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: 6 },
  cardSelected: { borderColor: colors.secondary, borderWidth: 2 },
  name: { ...font.bodyBold, color: colors.text },
  small: { ...font.small, color: colors.textMuted },
  line: { ...font.small, color: colors.text },
  label: { ...font.small, fontWeight: '700', color: colors.text },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3, maxWidth: '100%' },
  pillText: { fontSize: 12, fontWeight: '600' },
});
