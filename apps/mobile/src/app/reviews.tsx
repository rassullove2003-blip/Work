import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { DOCUMENT_CATEGORY_LABELS, MONTHLY_REVIEW_STATUS_LABELS, documentStatusInfo } from '@uniitalia/shared';
import { useAuth } from '../lib/auth';
import { useCatalog } from '../lib/catalog';
import { cancelReview, listReviews, myBilling, requestReview, type MonthlyReview, type MyBilling } from '../lib/billing';
import { listDocuments, type StudentDocument } from '../lib/documents';
import { listMyApplications, type Application } from '../lib/applications';
import { confirmAction, notify } from '../lib/links';
import { ReviewReport } from '../components/ReviewReport';
import { Button, EmptyState, FilterChip, FormField, LoadingState, Notice, ScreenHeader, Section, ui } from '../components/ui';
import { colors, font, spacing } from '../theme';

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** Ежемесячная проверка (Pro, Max): студент отправляет комплект документов и получает отчёт куратора. */
export default function ReviewsScreen() {
  const auth = useAuth();
  const catalog = useCatalog();
  const [data, setData] = useState<{ reviews: MonthlyReview[]; docs: StudentDocument[]; apps: Application[]; me: MyBilling | null } | null>(null);
  const [docIds, setDocIds] = useState<string[]>([]);
  const [appIds, setAppIds] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!auth.userId) return;
    Promise.all([listReviews(auth.userId), listDocuments(auth.userId), listMyApplications(auth.userId), myBilling()])
      .then(([reviews, docs, a, me]) => setData({ reviews, docs, apps: a.apps, me }))
      .catch((e: Error) => notify('Ошибка', e.message));
  }, [auth.userId]);
  useFocusEffect(load);

  if (!auth.userId) {
    return (
      <View style={ui.screen}>
        <ScreenHeader title="Ежемесячная проверка" back />
        <EmptyState icon="lock-closed-outline" title="Войдите в аккаунт" action={{ title: 'Войти', onPress: () => router.push('/auth') }} />
      </View>
    );
  }
  if (!data) return <LoadingState />;

  const { me } = data;
  const used = me?.monthly_reviews_used ?? 0;
  const limit = me?.enforced ? me.monthly_reviews_limit : Math.max(me?.monthly_reviews_limit ?? 1, 1);
  const canRequest = used < limit;
  const docLabel = (d: StudentDocument) => d.title || DOCUMENT_CATEGORY_LABELS[d.category] || 'Документ';

  const send = async () => {
    if (!docIds.length && !note.trim()) return notify('Выберите документы или напишите, что проверить');
    setBusy(true);
    try {
      await requestReview(auth.userId!, note, docIds, appIds);
      setDocIds([]);
      setAppIds([]);
      setNote('');
      notify('Отправлено куратору', 'Когда отчёт будет готов, придёт уведомление.');
      load();
    } catch (e) {
      notify('Не отправлено', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={ui.screen}>
      <ScreenHeader title="Ежемесячная проверка" back />
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <Notice text="Раз в месяц отправьте комплект документов куратору. Он проверит готовность, соответствие требованиям выбранных вузов и напишет отчёт с рекомендациями." />

        {me?.enforced && limit === 0 ? (
          <View style={[ui.card, { marginTop: spacing.lg, gap: spacing.sm }]}>
            <Text style={ui.h3}>Доступно в UNIGO Pro и Max</Text>
            <Button title="Посмотреть тарифы" onPress={() => router.push('/plans' as never)} />
          </View>
        ) : canRequest ? (
          <Section title="Новая проверка">
            <View style={[ui.card, { gap: spacing.sm }]} testID="review-form">
              <Text style={styles.label}>Документы ({docIds.length})</Text>
              {data.docs.length ? (
                <View style={ui.wrap}>
                  {data.docs.map((d) => (
                    <FilterChip key={d.id} label={`${docLabel(d)} · ${documentStatusInfo(d.status).ru}`} selected={docIds.includes(d.id)} onPress={() => setDocIds(toggle(docIds, d.id))} />
                  ))}
                </View>
              ) : (
                <Text style={ui.muted}>Сначала загрузите документы в «Мои документы».</Text>
              )}
              {data.apps.length ? (
                <>
                  <Text style={styles.label}>Для каких вузов проверить требования</Text>
                  <View style={ui.wrap}>
                    {data.apps.map((a) => {
                      const p = catalog.programs.find((x) => x.id === a.program_id);
                      return <FilterChip key={a.id} label={p ? `${p.title_original} · ${p.university.name_ru ?? p.university.official_name}` : 'Программа'} selected={appIds.includes(a.id)} onPress={() => setAppIds(toggle(appIds, a.id))} />;
                    })}
                  </View>
                </>
              ) : null}
              <FormField label="Что особенно важно проверить" value={note} onChangeText={setNote} multiline maxLength={2000} placeholder="Например: подходит ли мой аттестат для Politecnico" testID="review-note" />
              <Button title="Отправить на проверку" icon="send" onPress={send} loading={busy} testID="review-send" />
            </View>
          </Section>
        ) : (
          <View style={{ marginTop: spacing.lg }}>
            <Notice text="В этом месяце проверка уже отправлена. Следующую можно отправить с 1-го числа." />
          </View>
        )}

        <Section title="Мои проверки">
          {data.reviews.length === 0 ? (
            <View style={ui.card}>
              <Text style={ui.muted}>Проверок пока не было.</Text>
            </View>
          ) : (
            data.reviews.map((r) => (
              <View key={r.id} style={[ui.card, { gap: spacing.sm, marginBottom: spacing.md }]}>
                <View style={[ui.row, { justifyContent: 'space-between' }]}>
                  <Text style={ui.h3}>{r.period}</Text>
                  <Text style={[styles.status, r.status === 'done' && { color: colors.success }]}>{MONTHLY_REVIEW_STATUS_LABELS[r.status]}</Text>
                </View>
                <Text style={ui.muted}>Документов: {r.document_ids.length} · отправлено {new Date(r.created_at).toLocaleDateString('ru-RU')}</Text>
                {r.student_note ? <Text style={ui.body}>«{r.student_note}»</Text> : null}
                {r.status === 'done' && r.report ? <ReviewReport report={r.report} /> : null}
                {r.status === 'requested' ? (
                  <Button
                    title="Отменить"
                    variant="ghost"
                    onPress={async () => {
                      if (!(await confirmAction('Отменить проверку?', 'Её можно будет отправить заново в этом месяце.', 'Отменить'))) return;
                      cancelReview(r.id).then(load).catch((e: Error) => notify('Ошибка', e.message));
                    }}
                  />
                ) : null}
              </View>
            ))
          )}
        </Section>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { ...font.small, fontWeight: '700', color: colors.text, marginTop: spacing.sm },
  status: { ...font.small, fontWeight: '700', color: colors.primaryDark },
});
