import { StatusBar } from 'expo-status-bar';
import { Tabs } from 'expo-router';

import { AppDatabaseProvider } from '@/components/app-database-provider';
import { WelcomeScreen } from '@/features/onboarding/welcome-screen';
import { useSettingsStore } from '@/store/settings-store';
import { colors } from '@/theme/colors';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <AppDatabaseProvider>
        <AppNavigation />
      </AppDatabaseProvider>
    </>
  );
}

function AppNavigation() {
  const welcomeCompleted = useSettingsStore((store) => store.settings.welcomeCompleted);

  if (!welcomeCompleted) {
    return <WelcomeScreen />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.secondary,
        tabBarItemStyle: { minHeight: 56 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.background,
          minHeight: 64,
          paddingTop: 4,
        },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Inicio' }} />
      <Tabs.Screen name="navigate" options={{ title: 'Navegar' }} />
      <Tabs.Screen name="history" options={{ title: 'Historial' }} />
      <Tabs.Screen name="settings" options={{ title: 'Ajustes' }} />
    </Tabs>
  );
}
