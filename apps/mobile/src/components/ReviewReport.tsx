import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { REPORT_SECTIONS, type MonthlyReport } from '@uniitalia/shared';
import { ui } from './ui';
import { colors, font, spacing } from '../theme';

const ICONS = { ready: 'checkmark-circle', issues: 'alert-circle', requirements: 'school', recommendations: 'bulb' } as const;
const COLORS = { ready: colors.success, issues: colors.danger, requirements: colors.primaryDark, recommendations: colors.warning };

/** Структурированный отчёт куратора по ежемесячной проверке. */
export function ReviewReport({ report }: { report: MonthlyReport }) {
  return (
    <View style={{ gap: spacing.md }} testID="review-report">
      {report.summary ? <Text style={ui.body}>{report.summary}</Text> : null}
      {REPORT_SECTIONS.map((s) => {
        const items = report[s.key] ?? [];
        if (!items.length) return null;
        return (
          <View key={s.key} style={{ gap: 6 }}>
            <Text style={styles.title}>{s.title}</Text>
            {items.map((it, i) => (
              <View key={i} style={styles.item}>
                <Ionicons name={ICONS[s.key]} size={18} color={COLORS[s.key]} />
                <Text style={[ui.body, { flex: 1 }]}>{it}</Text>
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...font.bodyBold, color: colors.text },
  item: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
});
