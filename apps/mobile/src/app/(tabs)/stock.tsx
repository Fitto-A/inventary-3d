import { useMemo, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { STOCK_STATUS_LABELS, formatMoney, type StockStatus } from '@inv3d/core';
import { matchesVariant } from '../../components/VariantSearch';
import { Card, Chip, Empty, Input, StockBadge, useTheme } from '../../components/ui';
import { useVariantStock } from '../../lib/data';
import { useBusiness } from '../../lib/session';

const FILTERS: (StockStatus | 'all')[] = ['all', 'low', 'out_of_stock', 'ok', 'made_to_order', 'review'];

export default function Stock() {
  const { colors, styles } = useTheme();
  const business = useBusiness();
  const stock = useVariantStock();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StockStatus | 'all'>('all');

  const rows = useMemo(
    () => (stock.data ?? []).filter((v) => v.active && (filter === 'all' || v.status === filter) && matchesVariant(v, query)),
    [stock.data, filter, query],
  );

  return (
    <FlatList
      style={styles.screen}
      data={rows}
      keyExtractor={(v) => v.variant_id}
      keyboardShouldPersistTaps="handled"
      refreshing={stock.isRefetching}
      onRefresh={() => stock.refetch()}
      contentContainerStyle={{ padding: 16, gap: 8 }}
      ListHeaderComponent={
        <View style={{ gap: 10, paddingBottom: 6 }}>
          <Input placeholder="Buscar producto, color o SKU…" value={query} onChangeText={setQuery} autoCorrect={false} />
          <View style={[styles.row, { gap: 6, flexWrap: 'wrap' }]}>
            {FILTERS.map((f) => (
              <Chip key={f} label={f === 'all' ? 'Todos' : STOCK_STATUS_LABELS[f]} active={filter === f} onPress={() => setFilter(f)} />
            ))}
          </View>
        </View>
      }
      ListEmptyComponent={<Empty title={stock.isPending ? 'Cargando…' : 'Sin resultados'} />}
      renderItem={({ item: v }) => (
        <Card style={{ padding: 12 }}>
          <View style={[styles.row, { gap: 12 }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '600', color: colors.ink }} numberOfLines={1}>
                {v.product_name}
              </Text>
              <Text style={styles.muted} numberOfLines={1}>
                {v.sku}
                {v.colors ? ` · ${v.colors}` : ''}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Text style={{ fontSize: 18, fontWeight: '700', color: colors.ink }}>{v.on_hand}</Text>
              <StockBadge status={v.status} />
            </View>
          </View>
          <View style={[styles.row, { justifyContent: 'space-between', marginTop: 6 }]}>
            <Text style={styles.muted}>{formatMoney(v.list_price, business)}</Text>
            {v.reserved > 0 && <Text style={styles.muted}>{v.reserved} reservadas</Text>}
          </View>
        </Card>
      )}
    />
  );
}
