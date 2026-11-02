import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text, View } from 'react-native';
import { colors, styles } from '../components/ui';
import { SessionProvider } from '../lib/session';
import { isSupabaseConfigured } from '../lib/supabase';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000 } },
});

export default function RootLayout() {
  if (!isSupabaseConfigured) {
    return (
      <View style={[styles.screen, { justifyContent: 'center', padding: 24, gap: 8 }]}>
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
        <StatusBar style="dark" />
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
      </SessionProvider>
    </QueryClientProvider>
  );
}
