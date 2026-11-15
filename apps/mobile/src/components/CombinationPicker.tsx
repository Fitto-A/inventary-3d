import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { normalizeText, resolveCombination, slotLabel, type VariantChoice } from '@inv3d/core';
import { useColors, useProducts, useVariantStock } from '../lib/data';
import { Button, Card, Chip, Input, useTheme } from './ui';

/**
 * Elegir producto y un color para cada parte. Si la combinación no existe todavía se marca
 * como nueva y la base la crea al registrar.
 */
export function CombinationPicker({ onPick }: { onPick: (choice: VariantChoice) => void }) {
  const { colors, styles } = useTheme();
  const stock = useVariantStock();
  const products = useProducts();
  const colorList = useColors();
  const [query, setQuery] = useState('');
  const [productId, setProductId] = useState<string | null>(null);
  const [slots, setSlots] = useState<(string | null)[]>([]);
  /** Producto de varios colores impreso entero de un color: el mismo color va a todas las partes. */
  const [single, setSingle] = useState(false);

  const product = products.data?.find((p) => p.id === productId);
  const matches = useMemo(() => {
    const q = normalizeText(query);
    return (products.data ?? []).filter((p) => !q || normalizeText(`${p.name} ${p.code}`).includes(q)).slice(0, 12);
  }, [products.data, query]);

  const complete = !!product && slots.length === product.color_slots && slots.every(Boolean);
  const choice = complete ? resolveCombination(stock.data ?? [], product, slots as string[], colorList.data ?? []) : null;

  const selectProduct = (id: string) => {
    const p = products.data?.find((x) => x.id === id);
    setProductId(id);
    setSingle(false);
    setSlots(Array.from({ length: p?.color_slots ?? 0 }, () => null));
  };

  return (
    <Card style={{ gap: 12 }}>
      {product ? (
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text style={{ fontWeight: '600', color: colors.ink, flex: 1 }} numberOfLines={1}>
            {product.name}
          </Text>
          <Button title="Cambiar" variant="ghost" style={{ paddingVertical: 4 }} onPress={() => setProductId(null)} />
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Producto</Text>
          <Input placeholder="Buscar producto…" value={query} onChangeText={setQuery} autoCorrect={false} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {matches.map((p) => (
              <Chip key={p.id} label={p.name} onPress={() => selectProduct(p.id)} />
            ))}
          </View>
        </View>
      )}

      {product && product.color_slots > 1 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip label={`${product.color_slots} colores`} active={!single} onPress={() => setSingle(false)} />
          <Chip
            label="Todo de un color"
            active={single}
            onPress={() => {
              setSingle(true);
              // Se conserva el color de la primera parte, si ya estaba elegido.
              setSlots((prev) => prev.map(() => prev[0] ?? null));
            }}
          />
        </View>
      )}

      {product &&
        (single ? slots.slice(0, 1) : slots).map((picked, i) => (
          <View key={i} style={{ gap: 6 }}>
            <Text style={styles.label}>{single ? 'Color' : slotLabel(product, i)}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {(colorList.data ?? []).map((c) => (
                <Pressable
                  key={c.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: picked === c.id }}
                  onPress={() => setSlots((prev) => prev.map((x, j) => (single || j === i ? c.id : x)))}
                  style={[styles.chip, styles.row, { gap: 6 }, picked === c.id && styles.chipActive]}
                >
                  <View
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 6,
                      backgroundColor: c.hex ?? colors.canvas,
                      borderWidth: 1,
                      borderColor: colors.swatchBorder,
                    }}
                  />
                  <Text style={[styles.chipText, picked === c.id && styles.chipTextActive]}>{c.name}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}

      {product && (
        <View style={{ gap: 8 }}>
          <Text style={styles.muted}>
            {choice
              ? `${choice.sku} · ${choice.variant_id ? `ya existe, stock ${choice.on_hand}` : 'combinación nueva, se crea al registrar'}`
              : single
                ? 'Elegí el color.'
                : 'Elegí un color para cada parte.'}
          </Text>
          <Button
            title="Agregar"
            variant="secondary"
            disabled={!choice}
            onPress={() => {
              if (!choice) return;
              onPick(choice);
              setSlots((prev) => prev.map(() => null));
            }}
          />
        </View>
      )}
    </Card>
  );
}
