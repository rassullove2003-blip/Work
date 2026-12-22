import * as WebBrowser from 'expo-web-browser';
import { Alert, Platform } from 'react-native';
import { router } from 'expo-router';

/** Открывает официальный сайт во встроенном браузере. */
export async function openOfficial(url: string | null | undefined) {
  if (!url) return;
  try {
    if (Platform.OS === 'web') {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    await WebBrowser.openBrowserAsync(url);
  } catch {
    Alert.alert('Не удалось открыть ссылку', url);
  }
}

/** Сообщение сервера об ограничении тарифа («Доступно в тарифе UNIGO Plus…», лимит сообщений). */
export const PLAN_LIMIT_RE = /тарифе? UNIGO|тарифом UNIGO|Лимит сообщений куратору|проверка уже запрошена/i;

/** Alert, который работает и в вебе (для проверки в браузере). */
export function notify(title: string, message?: string) {
  const text = `${title} ${message ?? ''}`;
  if (PLAN_LIMIT_RE.test(text)) {
    const clean = (message ?? title).replace(/^.*?: (?=Доступно|Лимит|Персональная|В этом месяце)/, '');
    const go = () => router.push('/plans' as never);
    if (Platform.OS === 'web') {
      if (window.confirm(`${clean}\n\nОткрыть тарифы?`)) go();
    } else {
      Alert.alert('Нужен другой тариф', clean, [{ text: 'Закрыть', style: 'cancel' }, { text: 'Тарифы', onPress: go }]);
    }
    return;
  }
  if (Platform.OS === 'web') {
    window.alert(message ? `${title}\n\n${message}` : title);
  } else {
    Alert.alert(title, message);
  }
}

export function confirmAction(title: string, message: string, confirmText: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Отмена', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmText, style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}
