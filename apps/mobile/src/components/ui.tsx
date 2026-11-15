import type { ReactNode } from 'react';
import Feather from '@expo/vector-icons/Feather';
import { ActivityIndicator, Pressable, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { STOCK_STATUS_LABELS, type StockStatus } from '@inv3d/core';
import { useTheme, type Palette } from '../lib/theme';

export { useTheme } from '../lib/theme';

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}) {
  const { colors, styles } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'secondary' && styles.buttonSecondary,
        (disabled || loading) && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? colors.onBrand : colors.ink} />
      ) : (
        <Text style={[styles.buttonText, variant !== 'primary' && { color: colors.ink }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const { styles } = useTheme();
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Input(props: TextInputProps) {
  const { colors, styles, scheme } = useTheme();
  return <TextInput placeholderTextColor={colors.muted} keyboardAppearance={scheme} {...props} style={[styles.input, props.style]} />;
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  const { styles } = useTheme();
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]} accessibilityRole="button" accessibilityState={{ selected: active }}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function Stepper({ value, onChange, min = 0 }: { value: number; onChange: (v: number) => void; min?: number }) {
  const { styles } = useTheme();
  return (
    <View style={styles.stepper}>
      <Pressable accessibilityLabel="Restar" onPress={() => onChange(Math.max(min, value - 1))} style={styles.stepperButton}>
        <Text style={styles.stepperSign}>−</Text>
      </Pressable>
      <Text style={styles.stepperValue}>{value}</Text>
      <Pressable accessibilityLabel="Sumar" onPress={() => onChange(value + 1)} style={styles.stepperButton}>
        <Text style={styles.stepperSign}>+</Text>
      </Pressable>
    </View>
  );
}

/** [fondo, texto] de cada estado de stock, tomados de la paleta. */
const STATUS_TONES: Record<StockStatus, [keyof Palette, keyof Palette]> = {
  ok: ['successSoft', 'success'],
  low: ['warningSoft', 'warning'],
  out_of_stock: ['dangerSoft', 'danger'],
  made_to_order: ['infoSoft', 'info'],
  review: ['specialSoft', 'special'],
};

export function StockBadge({ status }: { status: StockStatus }) {
  const { colors, styles } = useTheme();
  const [bg, fg] = STATUS_TONES[status];
  return (
    <View style={[styles.badge, { backgroundColor: colors[bg] }]}>
      <Text style={[styles.badgeText, { color: colors[fg] }]}>{STOCK_STATUS_LABELS[status]}</Text>
    </View>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  const { styles } = useTheme();
  if (!error) return null;
  return <Text style={styles.error}>{error instanceof Error ? error.message : String(error)}</Text>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 32, paddingHorizontal: 24 }}>
      <Text style={{ fontWeight: '600', color: colors.ink }}>{title}</Text>
      {children ? <Text style={{ marginTop: 4, color: colors.muted, textAlign: 'center' }}>{children}</Text> : null}
    </View>
  );
}

/** Botón de sol/luna para pasar de tema claro a oscuro y al revés. */
export function ThemeToggle() {
  const { colors, scheme, toggle } = useTheme();
  const label = scheme === 'dark' ? 'Tema claro' : 'Tema oscuro';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={toggle}
      hitSlop={8}
      style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 4, opacity: pressed ? 0.6 : 1 })}
    >
      <Feather name={scheme === 'dark' ? 'sun' : 'moon'} size={20} color={colors.ink} />
    </Pressable>
  );
}
