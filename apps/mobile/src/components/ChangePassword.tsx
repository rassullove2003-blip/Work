import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { notify } from '../lib/links';
import { Button, FormField, ui } from './ui';
import { colors, spacing } from '../theme';

/** Смена пароля в профиле. */
export function ChangePassword() {
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return <Button title="Сменить пароль" variant="outline" icon="key-outline" onPress={() => setOpen(true)} testID="change-password-open" />;

  const save = async () => {
    if (pw.length < 8) return setError('Пароль — не короче 8 символов');
    if (pw !== pw2) return setError('Пароли не совпадают');
    setBusy(true);
    setError(null);
    try {
      await auth.changePassword(pw);
      setOpen(false);
      setPw('');
      setPw2('');
      notify('Пароль изменён', 'Используйте новый пароль при следующем входе.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[ui.card, { gap: spacing.md }]}>
      <FormField label="Новый пароль" value={pw} onChangeText={setPw} secureTextEntry autoCapitalize="none" textContentType="newPassword" testID="change-password-new" />
      <FormField label="Повторите пароль" value={pw2} onChangeText={setPw2} secureTextEntry autoCapitalize="none" textContentType="newPassword" testID="change-password-repeat" />
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      <Button title="Сохранить новый пароль" onPress={save} loading={busy} testID="change-password-save" />
      <Button title="Отмена" variant="ghost" onPress={() => setOpen(false)} />
    </View>
  );
}
