import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { choiceFromVariant, registerProduction, variantRef, type VariantChoice } from '@inv3d/core';
import { CombinationPicker } from '../../components/CombinationPicker';
import { VariantSearch } from '../../components/VariantSearch';
import { Button, Card, ErrorText, Stepper, useTheme } from '../../components/ui';
import { today, useSaveMutation, useVariantStock } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';

interface Line {
  variant: VariantChoice;
  quantity: number;
  failed: number;
  /** Las fallidas son raras: el contador se muestra sólo si se pide. */
  showFailed: boolean;
}

export default function Production() {
  const { colors, styles } = useTheme();
  const business = useBusiness();
  const stock = useVariantStock();
  const [lines, setLines] = useState<Line[]>([]);
  const [done, setDone] = useState(false);
  const [combining, setCombining] = useState(false);

  const add = (variant: VariantChoice, quantity = 1) => {
    setDone(false);
    setLines((prev) =>
      prev.some((l) => l.variant.key === variant.key)
        ? prev.map((l) => (l.variant.key === variant.key ? { ...l, quantity: l.quantity + quantity } : l))
        : [...prev, { variant, quantity, failed: 0, showFailed: false }],
    );
  };
  const patch = (l: Line, p: Partial<Line>) => setLines((prev) => prev.map((x) => (x === l ? { ...x, ...p } : x)));

  const save = useSaveMutation(
    () =>
      registerProduction(supabase, business.id, {
        produced_on: today(),
        items: lines.map((l) => ({ ...variantRef(l.variant), quantity: l.quantity, failed_quantity: l.failed })),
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
      {done && <Text style={styles.success}>Producción registrada.</Text>}
      {lines.length > 0 && (
        <Card style={{ gap: 12 }}>
          {lines.map((l) => (
            <View key={l.variant.key} style={{ gap: 6 }}>
              <Text style={{ fontWeight: '600', color: colors.ink }} numberOfLines={1}>
                {l.variant.product_name} <Text style={styles.muted}>{l.variant.colors ?? l.variant.sku}</Text>
                {!l.variant.variant_id && <Text style={{ color: colors.brandText, fontSize: 12 }}> · nueva</Text>}
              </Text>
              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                <View style={[styles.row, { gap: 8 }]}>
                  <Text style={styles.muted}>Buenas</Text>
                  <Stepper value={l.quantity} onChange={(q) => patch(l, { quantity: q })} />
                </View>
                {l.showFailed ? (
                  <View style={[styles.row, { gap: 8 }]}>
                    <Text style={styles.muted}>Fallidas</Text>
                    <Stepper value={l.failed} onChange={(q) => patch(l, { failed: q })} />
                    <Pressable
                      accessibilityLabel="Quitar fallidas"
                      hitSlop={8}
                      onPress={() => patch(l, { failed: 0, showFailed: false })}
                    >
                      <Text style={[styles.muted, { fontSize: 18 }]}>×</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" hitSlop={8} onPress={() => patch(l, { showFailed: true })}>
                    <Text style={{ color: colors.accentText, fontSize: 13, fontWeight: '600' }}>+ Fallidas</Text>
                  </Pressable>
                )}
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
              <Button title={`+${v.to_print}`} variant="secondary" style={{ paddingVertical: 6 }} onPress={() => add(choiceFromVariant(v), v.to_print)} />
            </View>
          ))}
        </Card>
      )}
      <Button
        title={combining ? 'Cerrar producto + colores' : 'Producto + colores (combinación nueva)'}
        variant="secondary"
        onPress={() => setCombining((x) => !x)}
      />
      {combining && <CombinationPicker onPick={(c) => add(c)} />}
      <Text style={styles.label}>¿Qué imprimiste?</Text>
    </View>
  );

  return <VariantSearch header={header} onPick={(v) => add(choiceFromVariant(v))} />;
}
