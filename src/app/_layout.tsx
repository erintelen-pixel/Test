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
  const { ready, userId } = useStore();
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
        // Web: nach einem Reload gibt es keinen Verlauf → Button zurück zur Übersicht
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
      <Stack.Protected guard={!!userId}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="chat/[id]" options={{ title: 'Chat' }} />
        <Stack.Screen name="chat/new" options={{ title: 'Neuer Chat', presentation: 'modal' }} />
        <Stack.Screen name="news/[id]" options={{ title: 'Beitrag' }} />
        <Stack.Screen name="news/edit" options={{ title: 'Beitrag verfassen', presentation: 'modal' }} />
        <Stack.Screen name="tasks/edit" options={{ title: 'Aufgabe', presentation: 'modal' }} />
        <Stack.Screen name="plan" options={{ title: 'Dienstplan' }} />
        <Stack.Screen name="shifts/edit" options={{ title: 'Schicht', presentation: 'modal' }} />
        <Stack.Screen name="absences/index" options={{ title: 'Urlaub & Abwesenheit' }} />
        <Stack.Screen name="absences/new" options={{ title: 'Abwesenheit eintragen', presentation: 'modal' }} />
        <Stack.Screen name="documents/index" options={{ title: 'Dokumente & QM' }} />
        <Stack.Screen name="documents/[id]" options={{ title: 'Dokument' }} />
        <Stack.Screen name="documents/edit" options={{ title: 'Dokument bearbeiten', presentation: 'modal' }} />
        <Stack.Screen name="team" options={{ title: 'Team' }} />
        <Stack.Screen name="hours/index" options={{ title: 'Arbeitszeitkonto' }} />
        <Stack.Screen name="hours/[id]" options={{ title: 'Arbeitszeitkonto' }} />
        <Stack.Screen name="hours/contract" options={{ title: 'Arbeitsvertrag', presentation: 'modal' }} />
        <Stack.Screen name="hours/adjust" options={{ title: 'Korrektur buchen', presentation: 'modal' }} />
        <Stack.Screen name="availability" options={{ title: 'Verfügbarkeit', presentation: 'modal' }} />
        <Stack.Screen name="swaps/index" options={{ title: 'Schichttausch' }} />
        <Stack.Screen name="swaps/new" options={{ title: 'Tausch anbieten', presentation: 'modal' }} />
        <Stack.Screen name="swaps/accept" options={{ title: 'Angebot annehmen', presentation: 'modal' }} />
        <Stack.Screen name="fairness" options={{ title: 'Fairness im Dienstplan' }} />
        <Stack.Screen name="profile" options={{ title: 'Mein Profil' }} />
      </Stack.Protected>
      <Stack.Protected guard={!userId}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
