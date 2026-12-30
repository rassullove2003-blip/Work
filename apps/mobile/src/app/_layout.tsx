import { Platform, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CatalogProvider } from '../lib/catalog';
import { AuthProvider } from '../lib/auth';
import { FavoritesProvider } from '../lib/favorites';
import { FiltersProvider } from '../lib/filters';
import { StaffProvider } from '../lib/staff';
import { NotificationsProvider } from '../lib/notifications';
import { RemindersProvider } from '../lib/reminders';
import { PushRegistrar } from '../lib/push';
import { CompareProvider } from '../lib/compare';
import {
  useFonts,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { colors } from '../theme';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });
  // Пока шрифт грузится — короткая пауза; при ошибке загрузки работаем на системном шрифте.
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StaffProvider>
        <NotificationsProvider>
        <RemindersProvider>
        <CatalogProvider>
          <FavoritesProvider>
            <FiltersProvider>
            <CompareProvider>
              <StatusBar style="dark" />
              <PushRegistrar />
              <View style={styles.page}>
                <View style={styles.column}>
                  <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }}>
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen name="filters" options={{ presentation: 'modal' }} />
                    <Stack.Screen name="auth" options={{ presentation: 'modal' }} />
                  </Stack>
                </View>
              </View>
            </CompareProvider>
            </FiltersProvider>
          </FavoritesProvider>
        </CatalogProvider>
        </RemindersProvider>
        </NotificationsProvider>
        </StaffProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

/** На широком экране (сайт на компьютере) приложение — колонка по центру, чтобы строки не растягивались. */
const MAX_WIDTH = 1080;
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  column:
    Platform.OS === 'web'
      ? { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', overflow: 'hidden' }
      : { flex: 1 },
});
