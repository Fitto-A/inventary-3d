import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatMoney, registerSale, type VariantStockRow } from '@inv3d/core';
import { VariantSearch } from '../../components/VariantSearch';
import { Button, Card, Chip, ErrorText, Input, Stepper, useTheme } from '../../components/ui';
import { findOrCreateCustomer, today, usePaymentMethods, useSaveMutation } from '../../lib/data';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';

interface Line {
  variant: VariantStockRow;
  quantity: number;
}

export default function Sell() {
  const { colors, styles } = useTheme();
  const business = useBusiness();
  const payments = usePaymentMethods();
  const [lines, setLines] = useState<Line[]>([]);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [discount, setDiscount] = useState('');
  const [customer, setCustomer] = useState('');
  const [saved, setSaved] = useState<number | null>(null);
  const money = (v: number) => formatMoney(v, business);

  const subtotal = lines.reduce((s, l) => s + l.quantity * (l.variant.list_price ?? 0), 0);
  const discountValue = Number(discount.replace(',', '.')) || 0;
  const total = subtotal - discountValue;

  // El stock no puede quedar en negativo: la base frena la venta, así que se avisa antes.
  const onHandOf = (l: Line) => Math.max(l.variant.on_hand, 0);
  const short = lines.some((l) => l.quantity > onHandOf(l));

  const add = (variant: VariantStockRow) => {
    setSaved(null);
    setLines((prev) =>
      prev.some((l) => l.variant.variant_id === variant.variant_id)
        ? prev.map((l) => (l.variant.variant_id === variant.variant_id ? { ...l, quantity: l.quantity + 1 } : l))
        : [...prev, { variant, quantity: 1 }],
    );
  };

  const save = useSaveMutation(
    async () =>
      registerSale(supabase, business.id, {
        sold_on: today(),
        customer_id: await findOrCreateCustomer(business.id, customer),
        payment_method_id: paymentId ?? undefined,
        discount_amount: discountValue,
        items: lines.map((l) => ({ variant_id: l.variant.variant_id, quantity: l.quantity })),
      }),
    (r) => {
      setSaved(r.number);
      setLines([]);
      setDiscount('');
      setCustomer('');
    },
  );

  const cart = (
    <View style={{ gap: 12 }}>
      {saved !== null && (
        <Text style={styles.success}>Venta #{saved} registrada.</Text>
      )}
      {lines.length > 0 && (
        <Card style={{ gap: 10 }}>
          {lines.map((l) => (
            <View key={l.variant.variant_id} style={[styles.row, { gap: 10 }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '600', color: colors.ink }} numberOfLines={1}>
                  {l.variant.product_name}
                </Text>
                <Text style={styles.muted} numberOfLines={1}>
                  {l.variant.colors ?? l.variant.sku} · {money(l.variant.list_price ?? 0)}
                </Text>
                {l.quantity > onHandOf(l) ? (
                  <Text style={{ color: colors.danger, fontSize: 12 }}>
                    {onHandOf(l) === 0 ? 'No hay stock.' : `Hay ${onHandOf(l)} en stock.`} Registrá la producción antes.
                  </Text>
                ) : (
                  l.quantity > l.variant.available && (
                    <Text style={{ color: colors.warning, fontSize: 12 }}>
                      {l.variant.available <= 0 ? 'Todo el stock está' : `Solo ${l.variant.available} sin reservar: el resto está`} reservado para pedidos.
                    </Text>
                  )
                )}
              </View>
              <Stepper
                value={l.quantity}
                onChange={(q) =>
                  setLines((prev) => (q === 0 ? prev.filter((x) => x !== l) : prev.map((x) => (x === l ? { ...x, quantity: q } : x))))
                }
              />
            </View>
          ))}

          <View>
            <Text style={styles.label}>Medio de pago</Text>
            <View style={[styles.row, { gap: 6, flexWrap: 'wrap' }]}>
              {payments.data?.map((p) => (
                <Chip key={p.id} label={p.name} active={paymentId === p.id} onPress={() => setPaymentId(paymentId === p.id ? null : p.id)} />
              ))}
            </View>
          </View>
          <View style={[styles.row, { gap: 10 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Cliente</Text>
              <Input value={customer} onChangeText={setCustomer} placeholder="Opcional" />
            </View>
            <View style={{ width: 120 }}>
              <Text style={styles.label}>Descuento</Text>
              <Input value={discount} onChangeText={setDiscount} keyboardType="decimal-pad" placeholder="0" />
            </View>
          </View>

          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.ink }}>Total</Text>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.ink }}>{money(total)}</Text>
          </View>
          {total < 0 && <ErrorText error="El descuento supera el subtotal." />}
          {short && <ErrorText error="Hay productos sin stock suficiente. Bajá la cantidad o quitalos." />}
          <ErrorText error={save.error} />
          <Button title={`Registrar venta · ${money(Math.max(total, 0))}`} loading={save.isPending} disabled={total < 0 || short} onPress={() => save.mutate(undefined)} />
          <Pressable onPress={() => setLines([])}>
            <Text style={[styles.muted, { textAlign: 'center' }]}>Vaciar carrito</Text>
          </Pressable>
        </Card>
      )}
      <Text style={[styles.label, { marginTop: 4 }]}>{lines.length ? 'Agregar más' : 'Tocá un producto para agregarlo'}</Text>
    </View>
  );

  return <VariantSearch header={cart} onPick={add} />;
}
