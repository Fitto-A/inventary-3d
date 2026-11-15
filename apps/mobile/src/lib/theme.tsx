import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, Platform, StyleSheet, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Paleta de la app. Es el único lugar con colores: pantallas y componentes los toman de
 * `useTheme().colors` (o de `useTheme().styles`). Para cambiar la paleta, tocá solo estos dos objetos.
 */
const light = {
  /** Violeta ciruela: el acento de las acciones. */
  brand: '#88498F',
  /** Marca como texto o ícono sobre fondo neutro. */
  brandText: '#743D7A',
  brandSoft: '#F7F0F8',
  /**
   * Secundario: topo cálido, para acciones opcionales o poco frecuentes (ej. "+ Fallidas")
   * que tienen que verse tocables sin competir con el violeta. `accent` para rellenos y bordes,
   * `accentText` para texto e íconos (A27E6F no llega a 4,5:1 sobre blanco).
   */
  accent: '#A27E6F',
  accentText: '#86675A',
  accentSoft: '#F5EFEC',
  /** Líneas de capa (como las de una pieza impresa en FDM) sobre brandSoft. */
  layer: 'rgba(136,73,143,0.2)',
  /** Texto sobre `brand`. */
  onBrand: '#FFFFFF',
  canvas: '#F7F6F3',
  surface: '#FFFFFF',
  line: '#E7E5E0',
  ink: '#1C1917',
  muted: '#78716C',
  /** Borde de las muestras de color de filamento. */
  swatchBorder: 'rgba(0,0,0,0.15)',
  success: '#307351',
  successSoft: '#E8F2EC',
  warning: '#B45309',
  warningSoft: '#FFFBEB',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  info: '#0369A1',
  infoSoft: '#F0F9FF',
  /** Estado "Revisar": gris pizarra, para no confundirse con el violeta de las acciones. */
  special: '#475569',
  specialSoft: '#EEF1F5',
};

export type Palette = typeof light;

const dark: Palette = {
  brand: '#9D5EA4',
  brandText: '#C69CCB',
  brandSoft: '#261B28',
  accent: '#A27E6F',
  accentText: '#B8978A',
  accentSoft: '#2A2421',
  layer: 'rgba(180,125,187,0.16)',
  onBrand: '#FFFFFF',
  canvas: '#121110',
  surface: '#1C1A18',
  line: '#33302C',
  ink: '#F2F0ED',
  muted: '#A8A29E',
  swatchBorder: 'rgba(255,255,255,0.2)',
  success: '#55AB7F',
  successSoft: '#14261C',
  warning: '#FBBF24',
  warningSoft: '#2E2410',
  danger: '#F87171',
  dangerSoft: '#331717',
  info: '#38BDF8',
  infoSoft: '#0E2636',
  special: '#B4BFCF',
  specialSoft: '#262A31',
};

function createStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.canvas },
    button: { borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
    buttonPrimary: { backgroundColor: colors.brand },
    buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
    buttonText: { color: colors.onBrand, fontWeight: '600', fontSize: 15 },
    card: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 16 },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 15,
      color: colors.ink,
    },
    chip: { borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 6 },
    chipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
    chipText: { fontSize: 13, fontWeight: '500', color: colors.muted },
    chipTextActive: { color: colors.surface },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    stepperButton: { width: 34, height: 34, borderRadius: 8, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center' },
    stepperSign: { fontSize: 18, fontWeight: '600', color: colors.ink },
    stepperValue: { minWidth: 28, textAlign: 'center', fontWeight: '700', fontSize: 15, color: colors.ink },
    badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
    badgeText: { fontSize: 11, fontWeight: '600' },
    error: { color: colors.danger, backgroundColor: colors.dangerSoft, padding: 10, borderRadius: 8, fontSize: 13 },
    success: { color: colors.success, backgroundColor: colors.successSoft, padding: 10, borderRadius: 8 },
    title: { fontSize: 22, fontWeight: '700', color: colors.ink },
    label: { fontSize: 13, fontWeight: '600', color: colors.ink, marginBottom: 6 },
    muted: { color: colors.muted, fontSize: 13 },
    row: { flexDirection: 'row', alignItems: 'center' },
  });
}

export type ColorScheme = 'light' | 'dark';

const THEMES = {
  light: { scheme: 'light' as ColorScheme, colors: light, styles: createStyles(light) },
  dark: { scheme: 'dark' as ColorScheme, colors: dark, styles: createStyles(dark) },
};

interface ThemeContextValue {
  scheme: ColorScheme;
  colors: Palette;
  styles: ReturnType<typeof createStyles>;
  setScheme: (scheme: ColorScheme) => void;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY = 'inv3d-theme';

/** Sin elección guardada se sigue al sistema. La elección se guarda en AsyncStorage. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  // undefined = todavía leyendo; null = seguir al sistema.
  const [chosen, setChosen] = useState<ColorScheme | null | undefined>(undefined);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((v) => setChosen(v === 'light' || v === 'dark' ? v : null))
      .catch(() => setChosen(null));
  }, []);

  // Forzar el esquema a nivel nativo hace que teclado, diálogos y barras del sistema lo sigan.
  useEffect(() => {
    if (chosen === undefined || Platform.OS === 'web') return;
    Appearance.setColorScheme(chosen ?? 'auto');
  }, [chosen]);

  const scheme: ColorScheme = chosen ?? (system === 'dark' ? 'dark' : 'light');

  const setScheme = useCallback((next: ColorScheme) => {
    setChosen(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ ...THEMES[scheme], setScheme, toggle: () => setScheme(scheme === 'dark' ? 'light' : 'dark') }),
    [scheme, setScheme],
  );

  // Esperar la preferencia guardada evita mostrar un instante el tema equivocado.
  if (chosen === undefined) return null;
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme se usa dentro de <ThemeProvider>');
  return ctx;
}
