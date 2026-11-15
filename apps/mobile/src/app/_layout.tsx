import { useMemo } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text, View } from 'react-native';
import { SessionProvider } from '../lib/session';
import { isSupabaseConfigured } from '../lib/supabase';
import { ThemeProvider, useTheme } from '../lib/theme';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000 } },
});

export default function RootLayout() {
  return (
    <ThemeProvider>
      <Root />
    </ThemeProvider>
  );
}

function Root() {
  const { colors, styles, scheme } = useTheme();

  // Encabezados, tab bar y fondos de pantalla de React Navigation con los colores de la paleta.
  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: { ...base.colors, primary: colors.brandText, background: colors.canvas, card: colors.surface, text: colors.ink, border: colors.line, notification: colors.brand },
    };
  }, [scheme, colors]);

  const statusBar = <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;

  if (!isSupabaseConfigured) {
    return (
      <View style={[styles.screen, { justifyContent: 'center', padding: 24, gap: 8 }]}>
        {statusBar}
        <Text style={styles.title}>Falta configurar Supabase</Text>
        <Text style={styles.muted}>
          Copiá apps/mobile/.env.example como .env.local con la URL y la anon key de tu proyecto y reiniciá `npx expo start`.
        </Text>
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <NavigationThemeProvider value={navigationTheme}>
          {statusBar}
          <Stack
            screenOptions={{
              headerTintColor: colors.ink,
              headerStyle: { backgroundColor: colors.surface },
              contentStyle: { backgroundColor: colors.canvas },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="login" options={{ headerShown: false }} />
          </Stack>
        </NavigationThemeProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}
