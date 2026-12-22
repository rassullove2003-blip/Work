import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { PLAN_FEATURES } from '@uniitalia/shared';
import { useAuth } from '../lib/auth';
import { myBilling, type MyBilling } from '../lib/billing';
import { Button, EmptyState, ScreenHeader, ui } from '../components/ui';
import { spacing } from '../theme';

/**
 * Сюда Stripe возвращает после оплаты. Мы не считаем оплату успешной по адресу страницы:
 * тариф появится только после подтверждения от Stripe на сервере (обычно несколько секунд).
 */
export default function BillingReturnScreen() {
  const { result } = useLocalSearchParams<{ result?: string }>();
  const auth = useAuth();
  const [me, setMe] = useState<MyBilling | null>(null);
  const [tries, setTries] = useState(0);
  const canceled = result === 'cancel';

  useEffect(() => {
    if (canceled || !auth.userId) return;
    let stop = false;
    const tick = async (n: number) => {
      const b = await myBilling().catch(() => null);
      if (stop) return;
      setMe(b);
      setTries(n);
      if (b && b.plan === 'free' && n < 10) setTimeout(() => tick(n + 1), 3000);
    };
    tick(1);
    return () => {
      stop = true;
    };
  }, [canceled, auth.userId]);

  const confirmed = me && me.plan !== 'free';
  return (
    <View style={ui.screen}>
      <ScreenHeader title="Оплата" />
      <ScrollView contentContainerStyle={ui.content}>
        <View style={[ui.card, { gap: spacing.md }]}>
          {canceled ? (
            <EmptyState icon="close-circle-outline" title="Оплата отменена" text="Деньги не списаны. Вернуться к тарифам можно в любой момент." />
          ) : confirmed ? (
            <EmptyState icon="checkmark-circle-outline" title={`Тариф ${PLAN_FEATURES[me!.plan].title} подключён`} text="Stripe подтвердил оплату. Чек — в разделе «Тарифы» → «История платежей»." />
          ) : tries >= 10 ? (
            <EmptyState icon="time-outline" title="Ждём подтверждение от Stripe" text="Если оплата прошла, тариф появится в течение нескольких минут. Деньги не будут списаны дважды." />
          ) : (
            <EmptyState icon="hourglass-outline" title="Проверяем оплату…" text="Ждём подтверждение от Stripe. Обычно это несколько секунд." />
          )}
          <Button title="К тарифам" onPress={() => router.replace('/plans' as never)} />
          <Button title="На главную" variant="outline" onPress={() => router.replace('/' as never)} />
          <Text style={ui.muted}>В мобильном приложении закройте эту страницу — тариф обновится автоматически.</Text>
        </View>
      </ScrollView>
    </View>
  );
}
