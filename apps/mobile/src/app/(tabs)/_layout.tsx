import Feather from '@expo/vector-icons/Feather';
import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button, colors, styles } from '../../components/ui';
import { useSession } from '../../lib/session';

const TABS = [
  { name: 'index', title: 'Inicio', icon: 'home' },
  { name: 'vender', title: 'Vender', icon: 'shopping-cart' },
  { name: 'produccion', title: 'Producción', icon: 'printer' },
  { name: 'stock', title: 'Stock', icon: 'box' },
  { name: 'pedidos', title: 'Pedidos', icon: 'clipboard' },
] as const;

export default function TabLayout() {
  const { session, business, loading, signOut } = useSession();

  if (loading) {
    return (
      <View style={[styles.screen, { justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }
  if (!session) return <Redirect href="/login" />;
  if (!business) {
    return (
      <View style={[styles.screen, { justifyContent: 'center', padding: 24, gap: 12 }]}>
        <Text style={styles.title}>No tenés un negocio</Text>
        <Text style={styles.muted}>Crealo desde el panel web y volvé a entrar.</Text>
        <Button title="Cerrar sesión" variant="secondary" onPress={signOut} />
      </View>
    );
  }

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.brandDark,
        tabBarInactiveTintColor: colors.muted,
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { fontWeight: '700', color: colors.ink },
        sceneStyle: { backgroundColor: colors.canvas },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color, size }) => <Feather name={t.icon} size={size - 2} color={color as string} />,
          }}
        />
      ))}
    </Tabs>
  );
}
