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
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="filters" options={{ presentation: 'modal' }} />
                <Stack.Screen name="auth" options={{ presentation: 'modal' }} />
              </Stack>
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
