import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { formatMoney, listSalesMonthly } from '@inv3d/core';
import { Button, Card, Chip, StockBadge, useTheme } from '../../components/ui';
import { useVariantStock } from '../../lib/data';
import { useBusiness, useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';

const monthStart = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

export default function Home() {
  const { colors, styles } = useTheme();
  const business = useBusiness();
  const { businesses, selectBusiness, signOut, session } = useSession();
  const money = (v: number | null | undefined) => formatMoney(v, business);

  const month = useQuery({
    queryKey: ['sales_monthly', business.id, 'mobile'],
    queryFn: () => listSalesMonthly(supabase, business.id, monthStart()),
  });
  const stock = useVariantStock();
  const current = month.data?.find((m) => m.month === monthStart());
  const alerts = (stock.data ?? []).filter((v) => v.active && ['low', 'out_of_stock', 'review'].includes(v.status));
  const toPrint = (stock.data ?? []).filter((v) => v.to_print > 0);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 16, gap: 16 }}
      refreshControl={<RefreshControl refreshing={month.isRefetching || stock.isRefetching} onRefresh={() => void Promise.all([month.refetch(), stock.refetch()])} />}
    >
      <View>
        <Text style={styles.title}>{business.name}</Text>
        <Text style={styles.muted}>{new Date().toLocaleDateString(business.locale, { month: 'long', year: 'numeric' })}</Text>
      </View>
      {businesses.length > 1 && (
        <View style={[styles.row, { gap: 8, flexWrap: 'wrap' }]}>
          {businesses.map((b) => (
            <Chip key={b.id} label={b.name} active={b.id === business.id} onPress={() => selectBusiness(b.id)} />
          ))}
        </View>
      )}

      <View style={[styles.row, { gap: 12 }]}>
        <Card style={{ flex: 1 }}>
          <Text style={styles.muted}>Facturado</Text>
          <Text style={{ fontSize: 22, fontWeight: '700', color: colors.ink, marginTop: 4 }}>{money(current?.revenue ?? 0)}</Text>
          <Text style={styles.muted}>{current?.operations ?? 0} ventas</Text>
        </Card>
        <Card style={{ flex: 1 }}>
          <Text style={styles.muted}>Ganancia neta</Text>
          <Text style={{ fontSize: 22, fontWeight: '700', color: colors.ink, marginTop: 4 }}>{money(current?.net_profit ?? 0)}</Text>
          <Text style={styles.muted}>{current?.units ?? 0} unidades</Text>
        </Card>
      </View>

      <View style={[styles.row, { gap: 12 }]}>
        <Button title="Nueva venta" onPress={() => router.push('/vender')} style={{ flex: 1 }} />
        <Button title="Cargar impresión" variant="secondary" onPress={() => router.push('/produccion')} style={{ flex: 1 }} />
      </View>

      {toPrint.length > 0 && (
        <Card>
          <Text style={[styles.label, { marginBottom: 8 }]}>Imprimir para pedidos</Text>
          {toPrint.slice(0, 6).map((v) => (
            <View key={v.variant_id} style={[styles.row, { justifyContent: 'space-between', paddingVertical: 6 }]}>
              <Text style={{ flex: 1, color: colors.ink }} numberOfLines={1}>
                {v.product_name} <Text style={styles.muted}>{v.sku}</Text>
              </Text>
              <Text style={{ fontWeight: '700', color: colors.brandText }}>{v.to_print} u.</Text>
            </View>
          ))}
        </Card>
      )}

      <Card>
        <Pressable onPress={() => router.push('/stock')} style={[styles.row, { justifyContent: 'space-between', marginBottom: 8 }]}>
          <Text style={styles.label}>Alertas de stock ({alerts.length})</Text>
          <Text style={{ color: colors.brandText, fontWeight: '600' }}>Ver stock ›</Text>
        </Pressable>
        {alerts.length === 0 ? (
          <Text style={styles.muted}>Ninguna variante baja o sin stock.</Text>
        ) : (
          alerts.slice(0, 8).map((v) => (
            <View key={v.variant_id} style={[styles.row, { justifyContent: 'space-between', paddingVertical: 6, gap: 8 }]}>
              <Text style={{ flex: 1, color: colors.ink }} numberOfLines={1}>
                {v.product_name} <Text style={styles.muted}>{v.colors ?? v.sku}</Text>
              </Text>
              <Text style={styles.muted}>{v.on_hand} u.</Text>
              <StockBadge status={v.status} />
            </View>
          ))
        )}
      </Card>

      <View style={{ alignItems: 'center', gap: 4, marginTop: 8 }}>
        <Text style={styles.muted}>{session?.user.email}</Text>
        <Button title="Cerrar sesión" variant="ghost" onPress={signOut} />
      </View>
    </ScrollView>
  );
}
