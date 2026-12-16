import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { applicationProgress } from '@uniitalia/shared';
import { useAuth } from '../../lib/auth';
import { listMyApplications, nextDueTask } from '../../lib/applications';
import { supabase } from '../../lib/supabase';
import { ui } from '../ui';
import { colors, font, fonts, radius, spacing } from '../../theme';

interface Stats {
  apps: number;
  progress: number;
  docsTotal: number;
  docsReady: number;
  next: { title: string; date: string } | null;
}

function Bar({ value, color }: { value: number; color: string }) {
  return (
    <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: value }}>
      <View style={[styles.fill, { width: `${Math.max(3, Math.min(100, value))}%`, backgroundColor: color }]} />
    </View>
  );
}

/** «Моё поступление»: реальные данные пользователя (без примерных цифр). */
export function MyProgressCard() {
  const auth = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!auth.userId || !supabase) return;
      const uid = auth.userId;
      Promise.all([listMyApplications(uid), supabase.from('student_documents').select('status').eq('user_id', uid)])
        .then(([{ apps, tasks }, docs]) => {
          const list = (docs.data ?? []) as { status: string }[];
          const next = nextDueTask(tasks);
          setStats({
            apps: apps.length,
            progress: apps.length ? Math.round(apps.reduce((s, a) => s + applicationProgress(a.status), 0) / apps.length) : 0,
            docsTotal: list.length,
            docsReady: list.filter((d) => d.status === 'ready').length,
            next: next ? { title: next.title, date: next.due_date! } : null,
          });
        })
        .catch(() => setStats(null));
    }, [auth.userId]),
  );

  if (!auth.enabled) return null;

  if (!auth.userId) {
    return (
      <View style={[ui.card, styles.card]}>
        <Text style={styles.title}>Моё поступление</Text>
        <Text style={ui.muted}>Выбирайте программы, отмечайте этапы, загружайте документы и получайте напоминания о сроках — всё в одном месте.</Text>
        <Pressable onPress={() => router.push('/auth')} style={styles.cta} accessibilityRole="button" testID="home-progress-login">
          <Text style={styles.ctaText}>Войти и начать</Text>
          <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
        </Pressable>
      </View>
    );
  }

  const docsPct = stats && stats.docsTotal ? Math.round((stats.docsReady / stats.docsTotal) * 100) : 0;

  return (
    <View style={[ui.card, styles.card, { padding: 0 }]}>
      <Pressable onPress={() => router.navigate('/applications')} style={styles.block} accessibilityRole="button" testID="home-progress">
        <View style={[ui.row, { justifyContent: 'space-between' }]}>
          <Text style={styles.title}>Моё поступление</Text>
          <Text style={ui.muted}>{stats ? `${stats.apps} ${plural(stats.apps, 'программа', 'программы', 'программ')}` : ''}</Text>
        </View>
        {stats && stats.apps === 0 ? (
          <Text style={ui.muted}>Добавьте программу в «Мои поступления» — здесь появится прогресс.</Text>
        ) : (
          <>
            <View style={styles.metric}>
              <Text style={styles.label}>Общий прогресс</Text>
              <View style={styles.barRow}>
                <Bar value={stats?.progress ?? 0} color={colors.turquoise} />
                <Text style={styles.pct}>{stats?.progress ?? 0}%</Text>
              </View>
            </View>
            <View style={styles.metric}>
              <Text style={styles.label}>Готовность документов{stats?.docsTotal ? ` · ${stats.docsReady} из ${stats.docsTotal}` : ''}</Text>
              <View style={styles.barRow}>
                <Bar value={docsPct} color={colors.success} />
                <Text style={styles.pct}>{docsPct}%</Text>
              </View>
            </View>
          </>
        )}
      </Pressable>
      <View style={styles.sep} />
      <Pressable onPress={() => router.push('/reminders' as never)} style={[styles.block, ui.row]} accessibilityRole="button">
        <Ionicons name="calendar-outline" size={22} color={colors.primaryDark} />
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>Ближайший дедлайн</Text>
          <Text style={ui.muted} numberOfLines={1}>
            {stats?.next ? `${new Date(stats.next.date).toLocaleDateString('ru-RU')} — ${stats.next.title}` : 'Персональный календарь и напоминания'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  block: { padding: spacing.lg, gap: spacing.md },
  title: { ...font.h3, fontSize: 18, color: colors.text },
  metric: { gap: 6 },
  label: { ...font.small, color: colors.text },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.chip, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  pct: { fontFamily: fonts.bold, fontWeight: '700', fontSize: 16, color: colors.text, minWidth: 44, textAlign: 'right' },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: spacing.lg },
  rowTitle: { ...font.bodyBold, color: colors.text },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.navy, borderRadius: radius.md, paddingHorizontal: spacing.lg, minHeight: 42 },
  ctaText: { fontFamily: fonts.semibold, fontWeight: '600', fontSize: 15, color: '#FFFFFF' },
});
