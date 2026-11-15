import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../lib/theme';

// Igual que en el panel web: el nombre de la app "se imprime" capa por capa de abajo hacia
// arriba, una sola vez, con un cabezal que marca la capa actual. Sin animación si el sistema
// pide reducir el movimiento.

const LAYERS = 18;
const DURATION = 900;
/** Avanza a saltos, como capas: equivale a steps(18) en CSS. */
const stepped = (t: number) => Math.floor(t * LAYERS) / LAYERS;

const HEIGHT = 300;
const LINE_GAP = 5;

/** Líneas horizontales cada `gap` px, de `thickness` px, del color dado. */
function Lines({ color, gap, thickness, offset = 0, height }: { color: string; gap: number; thickness: number; offset?: number; height: number }) {
  const count = Math.ceil(height / gap);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height, overflow: 'hidden' }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: offset + i * gap, height: thickness, backgroundColor: color }} />
      ))}
    </View>
  );
}

export function PrintedHero() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // "Capas" ocupa unas 3 veces el tamaño de letra: que entre en el ancho con margen.
  const wordSize = Math.min(96, Math.floor((width - 48) / 3.4));
  const wordLine = Math.round(wordSize * 0.88);
  const progress = useRef(new Animated.Value(0)).current;
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        progress.setValue(1);
        setDone(true);
        return;
      }
      Animated.timing(progress, { toValue: 1, duration: DURATION, easing: stepped, useNativeDriver: false }).start(() => setDone(true));
    });
    return () => {
      cancelled = true;
    };
  }, [progress]);

  const height = HEIGHT + insets.top;
  // Lo que todavía no se imprimió queda tapado con el color de fondo de la pantalla.
  const coverHeight = progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] });
  const headBottom = progress.interpolate({ inputRange: [0, 1], outputRange: [0, height] });

  return (
    <View style={{ height }} accessibilityRole="header" accessibilityLabel="Capas 3D">
      <View style={{ flex: 1, backgroundColor: colors.brandSoft, overflow: 'hidden' }}>
        <Lines color={colors.layer} gap={LINE_GAP} thickness={1} height={height} />
        <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: 24, paddingBottom: 24 }}>
          {/* Texto "impreso": líneas del color del fondo encima de las letras dejan ver las capas. */}
          <View style={{ alignSelf: 'flex-start' }}>
            <Text style={{ color: colors.brand, fontSize: wordSize, lineHeight: wordLine, fontWeight: '900', letterSpacing: -2.5 }}>
              {'Capas\n3D'}
            </Text>
            <Lines color={colors.brandSoft} gap={4} thickness={1} offset={3} height={wordLine * 2 + 8} />
          </View>
          <Text style={{ marginTop: 14, color: colors.muted, fontSize: 14, maxWidth: 320 }}>
            Stock, producción, pedidos, ventas y costos de tu emprendimiento de impresión 3D.
          </Text>
        </View>
      </View>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: coverHeight, backgroundColor: colors.canvas }} />
      {!done && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: headBottom,
            height: 2,
            backgroundColor: colors.brand,
            shadowColor: colors.brand,
            shadowOpacity: 0.8,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 0 },
            elevation: 4,
          }}
        />
      )}
    </View>
  );
}
