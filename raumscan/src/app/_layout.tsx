import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, useColorScheme, View } from 'react-native';

import { IconButton } from '@/components/ui';
import { useColors } from '@/hooks/use-colors';
import { StoreProvider, useStore } from '@/lib/store';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const scheme = useColorScheme();
  const c = useColors();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{
        ...base,
        colors: { ...base.colors, primary: c.primary, background: c.background, card: c.card, border: c.border, text: c.text },
      }}>
      <StoreProvider>
        <StatusBar style="auto" />
        <RootStack />
      </StoreProvider>
    </ThemeProvider>
  );
}

function RootStack() {
  const { ready } = useStore();
  const c = useColors();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.background }}>
        <ActivityIndicator color={c.primary} size="large" />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerTintColor: c.primary,
        headerTitleStyle: { color: c.text, fontWeight: '700' },
        headerStyle: { backgroundColor: c.card },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: c.background },
        // Web: nach einem Reload gibt es keinen Verlauf → Button zur Übersicht
        headerLeft:
          Platform.OS === 'web'
            ? ({ canGoBack }) =>
                canGoBack ? (
                  <IconButton icon="arrow-back" label="Zurück" onPress={() => router.back()} />
                ) : (
                  <IconButton icon="home-outline" label="Zur Übersicht" onPress={() => router.replace('/')} />
                )
            : undefined,
      }}>
      <Stack.Screen name="index" options={{ title: 'RaumScan', headerLeft: () => null }} />
      <Stack.Screen name="project/[id]/index" options={{ title: 'Projekt' }} />
      <Stack.Screen name="project/[id]/editor" options={{ title: 'Editor' }} />
      <Stack.Screen name="account" options={{ title: 'Cloud-Sync', presentation: 'modal' }} />
    </Stack>
  );
}
