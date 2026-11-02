import { useState } from 'react';
import { Text, View } from 'react-native';
import { registerProduction, type VariantStockRow } from '@inv3d/core';
import { VariantSearch } from '../../components/VariantSearch';
import { Button, Card, colors, ErrorText, Stepper, styles } from '../../components/ui';
import { today, useSaveMutation, useVariantStock } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';

interface Line {
  variant: VariantStockRow;
  quantity: number;
  failed: number;
}

export default function Production() {
  const business = useBusiness();
  const stock = useVariantStock();
  const [lines, setLines] = useState<Line[]>([]);
  const [done, setDone] = useState(false);

  const add = (variant: VariantStockRow, quantity = 1) => {
    setDone(false);
    setLines((prev) =>
      prev.some((l) => l.variant.variant_id === variant.variant_id)
        ? prev.map((l) => (l.variant.variant_id === variant.variant_id ? { ...l, quantity: l.quantity + quantity } : l))
        : [...prev, { variant, quantity, failed: 0 }],
    );
  };
  const patch = (l: Line, p: Partial<Line>) => setLines((prev) => prev.map((x) => (x === l ? { ...x, ...p } : x)));

  const save = useSaveMutation(
    () =>
      registerProduction(supabase, business.id, {
        produced_on: today(),
        items: lines.map((l) => ({ variant_id: l.variant.variant_id, quantity: l.quantity, failed_quantity: l.failed })),
      }),
    () => {
      setLines([]);
      setDone(true);
    },
  );

  const forOrders = (stock.data ?? []).filter((v) => v.to_print > 0 && !lines.some((l) => l.variant.variant_id === v.variant_id));
  const units = lines.reduce((s, l) => s + l.quantity, 0);

  const header = (
    <View style={{ gap: 12 }}>
      {done && <Text style={{ color: colors.success, backgroundColor: '#ECFDF5', padding: 10, borderRadius: 8 }}>Producción registrada.</Text>}
      {lines.length > 0 && (
        <Card style={{ gap: 12 }}>
          {lines.map((l) => (
            <View key={l.variant.variant_id} style={{ gap: 6 }}>
              <Text style={{ fontWeight: '600', color: colors.ink }} numberOfLines={1}>
                {l.variant.product_name} <Text style={styles.muted}>{l.variant.colors ?? l.variant.sku}</Text>
              </Text>
              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                <View style={[styles.row, { gap: 8 }]}>
                  <Text style={styles.muted}>Buenas</Text>
                  <Stepper value={l.quantity} onChange={(q) => patch(l, { quantity: q })} />
                </View>
                <View style={[styles.row, { gap: 8 }]}>
                  <Text style={styles.muted}>Fallidas</Text>
                  <Stepper value={l.failed} onChange={(q) => patch(l, { failed: q })} />
                </View>
              </View>
            </View>
          ))}
          <ErrorText error={save.error} />
          <Button
            title={`Registrar ${units} ${units === 1 ? 'unidad' : 'unidades'}`}
            loading={save.isPending}
            disabled={lines.every((l) => l.quantity + l.failed === 0)}
            onPress={() => save.mutate(undefined)}
          />
          <Button title="Vaciar" variant="ghost" onPress={() => setLines([])} />
        </Card>
      )}
      {forOrders.length > 0 && (
        <Card style={{ gap: 8 }}>
          <Text style={styles.label}>Falta para pedidos</Text>
          {forOrders.map((v) => (
            <View key={v.variant_id} style={[styles.row, { gap: 8 }]}>
              <Text style={{ flex: 1, color: colors.ink }} numberOfLines={1}>
                {v.product_name} <Text style={styles.muted}>{v.colors ?? v.sku}</Text>
              </Text>
              <Button title={`+${v.to_print}`} variant="secondary" style={{ paddingVertical: 6 }} onPress={() => add(v, v.to_print)} />
            </View>
          ))}
        </Card>
      )}
      <Text style={styles.label}>¿Qué imprimiste?</Text>
    </View>
  );

  return <VariantSearch header={header} onPick={(v) => add(v)} />;
}
