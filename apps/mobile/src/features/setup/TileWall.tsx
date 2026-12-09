import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

const COLS = 7;
const ROWS = 5;
/** Tiles the AI handled, and the single one that waits for the owner. Fixed so the wall never jumps. */
const AI = new Set([0, 2, 3, 5, 8, 9, 11, 13, 14, 16, 17, 19, 22, 24, 25, 27, 29, 30, 33, 34]);
const YOURS = 18;

/**
 * The welcome screen's one loud moment: a wall of tiles laid course by course, each tile a
 * message. Respects the system's reduce-motion setting.
 */
export function TileWall({ label }: { label: string }) {
  const t = useTheme();
  const [progress] = useState(() => Array.from({ length: COLS * ROWS }, () => new Animated.Value(0)));

  useEffect(() => {
    let cancelled = false;
    const native = Platform.OS !== 'web';
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        progress.forEach((v) => v.setValue(1));
        return;
      }
      // Laid bottom course first, like a real wall.
      Animated.stagger(
        28,
        progress
          .map((v, i) => ({
            v,
            order: (ROWS - 1 - Math.floor(i / COLS)) * COLS + (i % COLS),
          }))
          .sort((a, b) => a.order - b.order)
          .map(({ v }) =>
            Animated.spring(v, {
              toValue: 1,
              useNativeDriver: native,
              speed: 14,
              bounciness: 6,
            }),
          ),
      ).start();
    });
    return () => {
      cancelled = true;
    };
  }, [progress]);

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.wall, { backgroundColor: t.grout, borderColor: t.grout }]}>
      {Array.from({ length: ROWS }, (_, row) => (
        <View key={row} style={styles.row}>
          {Array.from({ length: COLS }, (_, col) => {
            const i = row * COLS + col;
            const v = progress[i]!;
            const bg = i === YOURS ? t.chalk : AI.has(i) ? t.cobalt : t.tile;
            return (
              <Animated.View
                key={col}
                style={[
                  styles.tile,
                  {
                    backgroundColor: bg,
                    opacity: v,
                    transform: [
                      {
                        translateY: v.interpolate({
                          inputRange: [0, 1],
                          outputRange: [10, 0],
                        }),
                      },
                      {
                        scale: v.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.86, 1],
                        }),
                      },
                    ],
                  },
                ]}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wall: { gap: 3, padding: 3, borderRadius: 14, borderWidth: 1 },
  row: { flexDirection: 'row', gap: 3 },
  tile: { flex: 1, aspectRatio: 1, borderRadius: 7 },
});
