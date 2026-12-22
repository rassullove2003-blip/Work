import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  RESULT_STATUSES, applicationProgress, applicationStatusInfo, documentsReadiness, emptyProfile, formatDateRu,
  isApplicationFinished, profileCompletion, type StudentProfile,
} from '@uniitalia/shared';
import { useAuth } from '../lib/auth';
import { useCatalog } from '../lib/catalog';
import { useNotifications, type AppNotification } from '../lib/notifications';
import { listDocuments, type StudentDocument } from '../lib/documents';
import type { Application, ApplicationTask } from '../lib/applications';
import { ProgressBar } from './ApplicationCard';
import { ui } from './ui';
import { colors, font, radius, spacing } from '../theme';

function Stat({ value, label, testID }: { value: string | number; label: string; testID?: string }) {
  return (
    <View style={styles.stat} testID={testID}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Meter({ title, percent, text, onPress, testID }: { title: string; percent: number; text: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.meter, pressed && { opacity: 0.85 }]} accessibilityRole="button" testID={testID}>
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <Text style={styles.meterTitle}>{title}</Text>
        <Text style={styles.meterPercent}>{percent}%</Text>
      </View>
      <ProgressBar value={percent} />
      <Text style={ui.muted}>{text}</Text>
    </Pressable>
  );
}

/**
 * Панель поступления (как Common App Dashboard): сводка по всем заявкам,
 * ближайшие сроки, готовность документов и профиля, результаты, последние события.
 */
export function AdmissionDashboard({ apps, tasks }: { apps: Application[]; tasks: ApplicationTask[] }) {
  const auth = useAuth();
  const catalog = useCatalog();
  const n = useNotifications();
  const [docs, setDocs] = useState<StudentDocument[] | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [recent, setRecent] = useState<AppNotification[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (!auth.userId) return;
      listDocuments(auth.userId).then(setDocs).catch(() => setDocs([]));
      auth
        .loadProfile()
        .then((p) => setProfile({ ...emptyProfile(auth.userId!), ...(p ?? {}) } as StudentProfile))
        .catch(() => setProfile(emptyProfile(auth.userId!)));
      n.list().then((l) => setRecent(l.slice(0, 3))).catch(() => setRecent([]));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auth.userId]),
  );

  const programOf = (a: Application) => catalog.programs.find((p) => p.id === a.program_id);
  const universities = new Set(apps.map((a) => programOf(a)?.university.id ?? a.program_id)).size;
  const finished = apps.filter((a) => isApplicationFinished(a.status)).length;
  const active = apps.length - finished;
  const overall = apps.length ? Math.round(apps.reduce((s, a) => s + applicationProgress(a.status), 0) / apps.length) : 0;
  const results = apps.filter((a) => RESULT_STATUSES.includes(a.status));

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = tasks
    .filter((t) => !t.done && t.due_date)
    .sort((a, b) => a.due_date!.localeCompare(b.due_date!))
    .slice(0, 3);

  const commented = apps
    .filter((a) => a.curator_comment && a.curator_comment_at)
    .sort((a, b) => b.curator_comment_at!.localeCompare(a.curator_comment_at!))[0];

  const docsInfo = docs ? documentsReadiness(docs) : null;
  const profileInfo = profile ? profileCompletion(profile) : null;

  return (
    <View style={{ gap: spacing.md }} testID="admission-dashboard">
      <View style={styles.stats}>
        <Stat value={universities} label="вузов в списке" testID="dash-universities" />
        <Stat value={active} label="активных заявок" testID="dash-active" />
        <Stat value={finished} label="завершено" testID="dash-finished" />
      </View>

      <View style={[ui.card, { gap: spacing.sm }]}>
        <View style={[ui.row, { justifyContent: 'space-between' }]}>
          <Text style={ui.h3}>Общий прогресс</Text>
          <Text style={styles.meterPercent}>{overall}%</Text>
        </View>
        <ProgressBar value={overall} />
        <Text style={ui.muted}>Среднее по всем заявкам. Этапы вы отмечаете сами — UNIGO не подаёт заявки за вас.</Text>
      </View>

      <View style={styles.meters}>
        <Meter
          title="Документы"
          percent={docsInfo?.percent ?? 0}
          text={docsInfo ? (docsInfo.total ? `Принято ${docsInfo.ready} из ${docsInfo.total}` : 'Ещё ничего не загружено') : 'Загрузка…'}
          onPress={() => router.push('/documents')}
          testID="dash-documents"
        />
        <Meter
          title="Профиль"
          percent={profileInfo?.percent ?? 0}
          text={profileInfo ? (profileInfo.percent === 100 ? 'Заполнен полностью' : 'Заполните для заявок') : 'Загрузка…'}
          onPress={() => router.push('/student-profile' as never)}
          testID="dash-profile"
        />
      </View>

      <View style={[ui.card, { gap: spacing.sm }]} testID="dash-deadlines">
        <Text style={ui.h3}>Ближайшие сроки</Text>
        {upcoming.length === 0 ? (
          <Text style={ui.muted}>Сроков пока нет. Добавьте их в задачи заявки.</Text>
        ) : (
          upcoming.map((t) => {
            const app = apps.find((a) => a.id === t.application_id);
            const p = app ? programOf(app) : undefined;
            const overdue = t.due_date! < today;
            return (
              <Pressable key={t.id} onPress={() => router.push({ pathname: '/application/[id]', params: { id: t.application_id } } as never)} style={styles.line} accessibilityRole="button">
                <Ionicons name="calendar-outline" size={18} color={overdue ? colors.danger : colors.primaryDark} />
                <View style={{ flex: 1 }}>
                  <Text style={ui.body} numberOfLines={2}>{t.title}</Text>
                  <Text style={[ui.muted, overdue ? { color: colors.danger } : null]} numberOfLines={1}>
                    {formatDateRu(t.due_date)}
                    {overdue ? ' · просрочено' : ''}
                    {p ? ` · ${p.university.name_ru ?? p.university.official_name}` : ''}
                  </Text>
                </View>
              </Pressable>
            );
          })
        )}
      </View>

      {results.length ? (
        <View style={[ui.card, { gap: spacing.sm }]} testID="dash-results">
          <Text style={ui.h3}>Результаты</Text>
          {results.map((a) => {
            const p = programOf(a);
            const info = applicationStatusInfo(a.status);
            return (
              <Pressable key={a.id} onPress={() => router.push({ pathname: '/application/[id]', params: { id: a.id } } as never)} style={styles.line} accessibilityRole="button">
                <Ionicons
                  name={info.tone === 'danger' ? 'close-circle-outline' : info.tone === 'success' ? 'checkmark-circle-outline' : 'help-circle-outline'}
                  size={18}
                  color={info.tone === 'danger' ? colors.danger : info.tone === 'success' ? colors.success : colors.warning}
                />
                <Text style={[ui.body, { flex: 1 }]} numberOfLines={2}>
                  {p?.title_original ?? 'Программа'} — {info.ru}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {commented ? (
        <Pressable onPress={() => router.push({ pathname: '/application/[id]', params: { id: commented.id } } as never)} style={styles.comment} accessibilityRole="button" testID="dash-curator">
          <Text style={styles.caption}>ПОСЛЕДНИЙ КОММЕНТАРИЙ КУРАТОРА</Text>
          <Text style={ui.body} numberOfLines={4}>{commented.curator_comment}</Text>
          <Text style={ui.muted}>{new Date(commented.curator_comment_at!).toLocaleDateString('ru-RU')}</Text>
        </Pressable>
      ) : null}

      {recent.length ? (
        <View style={[ui.card, { gap: spacing.sm }]} testID="dash-notifications">
          <View style={[ui.row, { justifyContent: 'space-between' }]}>
            <Text style={ui.h3}>Последние уведомления</Text>
            <Pressable onPress={() => router.push('/notifications' as never)} accessibilityRole="link">
              <Text style={styles.link}>Все</Text>
            </Pressable>
          </View>
          {recent.map((x) => (
            <View key={x.id} style={styles.line}>
              <Ionicons name={x.read_at ? 'notifications-outline' : 'notifications'} size={18} color={colors.primaryDark} />
              <View style={{ flex: 1 }}>
                <Text style={[ui.body, !x.read_at && { fontWeight: '700' }]} numberOfLines={2}>{x.title}</Text>
                <Text style={ui.muted}>{new Date(x.created_at).toLocaleDateString('ru-RU')}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: 2 },
  statValue: { fontSize: 24, fontWeight: '800', color: colors.text },
  statLabel: { ...font.small, color: colors.textMuted },
  meters: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  meter: { flex: 1, minWidth: 150, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.xs },
  meterTitle: { ...font.bodyBold, color: colors.text },
  meterPercent: { ...font.bodyBold, color: colors.primaryDark },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingVertical: 4 },
  comment: { backgroundColor: colors.secondarySoft, borderRadius: radius.md, padding: spacing.lg, gap: 4 },
  caption: { ...font.caption, color: colors.primaryDark },
  link: { ...font.small, fontWeight: '700', color: colors.primaryDark },
});
