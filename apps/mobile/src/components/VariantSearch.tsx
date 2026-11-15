import { useMemo, useState, type ReactElement } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { formatMoney, normalizeText, type VariantStockRow } from '@inv3d/core';
import { useVariantStock } from '../lib/data';
import { useBusiness } from '../lib/session';
import { Input, StockBadge, useTheme } from './ui';

export function matchesVariant(v: VariantStockRow, query: string) {
  const q = normalizeText(query);
  if (!q) return true;
  const hay = normalizeText(`${v.product_name} ${v.sku} ${v.colors ?? ''}`);
  return q.split(' ').every((w) => hay.includes(w));
}

/** Buscador + lista de variantes. Tocar una fila la elige. */
export function VariantSearch({ onPick, header, footer }: { onPick: (v: VariantStockRow) => void; header?: ReactElement; footer?: ReactElement }) {
  const { colors, styles } = useTheme();
  const business = useBusiness();
  const stock = useVariantStock();
  const [query, setQuery] = useState('');
  const rows = useMemo(() => (stock.data ?? []).filter((v) => v.active && matchesVariant(v, query)), [stock.data, query]);

  return (
    <FlatList
      data={rows}
      keyExtractor={(v) => v.variant_id}
      keyboardShouldPersistTaps="handled"
      refreshing={stock.isRefetching}
      onRefresh={() => stock.refetch()}
      ListHeaderComponent={
        <View style={{ gap: 12, paddingBottom: 8 }}>
          {header}
          <Input placeholder="Buscar producto, color o SKU…" value={query} onChangeText={setQuery} autoCorrect={false} />
        </View>
      }
      ListFooterComponent={footer}
      contentContainerStyle={{ padding: 16, gap: 8 }}
      renderItem={({ item: v }) => (
        <Pressable
          onPress={() => onPick(v)}
          style={({ pressed }) => [styles.card, styles.row, { padding: 12, gap: 12 }, pressed && { backgroundColor: colors.brandSoft }]}
        >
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
            <Text style={{ fontWeight: '600', color: colors.ink }}>{formatMoney(v.list_price, business)}</Text>
            <View style={[styles.row, { gap: 6 }]}>
              <Text style={styles.muted}>{v.on_hand} u.</Text>
              <StockBadge status={v.status} />
            </View>
          </View>
        </Pressable>
      )}
    />
  );
}
