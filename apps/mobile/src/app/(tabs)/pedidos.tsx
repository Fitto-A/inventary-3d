import { useMemo, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { ORDER_STATUS, deliverOrder, formatMoney, listOrders, setOrderStatus, type OrderStatus, type OrderWithItems } from '@inv3d/core';
import { Button, Card, Chip, Empty, ErrorText, useTheme } from '../../components/ui';
import { usePaymentMethods, useSaveMutation, useVariantStock } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';

const OPEN: OrderStatus[] = ['pending', 'in_production', 'ready'];

export default function Orders() {
  const { styles } = useTheme();
  const business = useBusiness();
  const orders = useQuery({ queryKey: ['orders', business.id], queryFn: () => listOrders(supabase, business.id) });
  const stock = useVariantStock();
  const variants = useMemo(() => new Map((stock.data ?? []).map((v) => [v.variant_id, v])), [stock.data]);
  const open = (orders.data ?? []).filter((o) => OPEN.includes(o.status));

  return (
    <FlatList
      style={styles.screen}
      data={open}
      keyExtractor={(o) => o.id}
      refreshing={orders.isRefetching}
      onRefresh={() => orders.refetch()}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      ListEmptyComponent={<Empty title={orders.isPending ? 'Cargando…' : 'No hay pedidos abiertos'}>Los pedidos se cargan desde el panel web.</Empty>}
      renderItem={({ item }) => <OrderCard order={item} variants={variants} />}
    />
  );
}

function OrderCard({ order, variants }: { order: OrderWithItems; variants: Map<string, { product_name: string; colors: string | null; list_price: number | null; to_print: number }> }) {
  const { colors, styles } = useTheme();
  const business = useBusiness();
  const payments = usePaymentMethods();
  const [delivering, setDelivering] = useState(false);
  const [paymentId, setPaymentId] = useState<string | null>(null);

  const status = useSaveMutation((s: Exclude<OrderStatus, 'delivered'>) => setOrderStatus(supabase, order.id, s));
  const deliver = useSaveMutation(() => deliverOrder(supabase, order.id, { paymentMethodId: paymentId ?? undefined }));

  const total =
    order.order_items.reduce((s, i) => s + i.quantity * (i.unit_price ?? (i.variant_id ? (variants.get(i.variant_id)?.list_price ?? 0) : 0)), 0) -
    order.discount_amount;

  return (
    <Card style={{ gap: 10 }}>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={{ fontWeight: '700', color: colors.ink }}>
          #{order.number} · {order.customers?.name ?? 'Sin cliente'}
        </Text>
        <Text style={styles.muted}>{formatMoney(total, business)}</Text>
      </View>
      {order.due_on && <Text style={styles.muted}>Entrega {new Date(`${order.due_on}T00:00:00`).toLocaleDateString(business.locale)}</Text>}
      <View style={{ gap: 2 }}>
        {order.order_items.map((i) => {
          const v = i.variant_id ? variants.get(i.variant_id) : undefined;
          return (
            <View key={i.id} style={[styles.row, { justifyContent: 'space-between', gap: 8 }]}>
              <Text style={{ flex: 1, color: colors.ink }} numberOfLines={1}>
                {i.quantity} × {v ? `${v.product_name}${v.colors ? ` (${v.colors})` : ''}` : i.description}
              </Text>
              {v && v.to_print > 0 && <Text style={{ color: colors.brandText, fontSize: 12, fontWeight: '600' }}>imprimir {v.to_print}</Text>}
            </View>
          );
        })}
      </View>
      <View style={[styles.row, { gap: 6, flexWrap: 'wrap' }]}>
        {(['pending', 'in_production', 'ready'] as const).map((s) => (
          <Chip key={s} label={ORDER_STATUS[s].label} active={order.status === s} onPress={() => order.status !== s && status.mutate(s)} />
        ))}
      </View>
      {delivering ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Medio de pago</Text>
          <View style={[styles.row, { gap: 6, flexWrap: 'wrap' }]}>
            {payments.data?.map((p) => (
              <Chip key={p.id} label={p.name} active={paymentId === p.id} onPress={() => setPaymentId(p.id)} />
            ))}
          </View>
          {order.deposit_amount > 0 && (
            <Text style={styles.muted}>
              Seña {formatMoney(order.deposit_amount, business)} · resta {formatMoney(total - order.deposit_amount, business)}
            </Text>
          )}
          <View style={[styles.row, { gap: 8 }]}>
            <Button title="Cancelar" variant="secondary" style={{ flex: 1 }} onPress={() => setDelivering(false)} />
            <Button title="Entregar y cobrar" style={{ flex: 1 }} loading={deliver.isPending} onPress={() => deliver.mutate(undefined)} />
          </View>
        </View>
      ) : (
        <Button title="Entregar" variant="secondary" onPress={() => setDelivering(true)} />
      )}
      <ErrorText error={status.error ?? deliver.error} />
    </Card>
  );
}
