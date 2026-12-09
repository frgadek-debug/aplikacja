import type { Slot } from '@terminai/core';
import { formatTime } from '@terminai/core';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { capitalize, longDay, range } from '../../i18n/format';
import type { CalendarEvent } from '../../state/types';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts } from '../../theme/tokens';
import { Text } from '../../ui/Text';
import { Hatch } from '../calendar/Timeline';
import { shortTitle } from './slotText';

const LO = 7 * 60;
const HI = 19 * 60;
const LABELS = [7, 9, 11, 13, 15, 17, 19];
const PILL_MIN = 44;

/** The proposed time read off a tape measure: the day from 7 to 19 with busy time hatched. */
export function DayRuler({ slot, events }: { slot: Slot; events: CalendarEvent[] }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const [w, setW] = useState(0);
  const busy = events.filter((e) => e.date === slot.date && e.kind !== 'hold').sort((a, b) => a.start - b.start);
  const x = (m: number) => ((Math.min(Math.max(m, LO), HI) - LO) / (HI - LO)) * w;

  const pillW = Math.max(x(slot.end) - x(slot.start), PILL_MIN);
  const pillLeft = x(slot.start) + (x(slot.end) - x(slot.start)) / 2 - pillW / 2;
  const [left] = useState(() => new Animated.Value(pillLeft));
  const first = useRef(true);
  useEffect(() => {
    if (!w) return;
    if (first.current) {
      left.setValue(pillLeft);
      first.current = false;
      return;
    }
    Animated.timing(left, { toValue: pillLeft, duration: 300, easing: Easing.bezier(0.2, 0.85, 0.25, 1), useNativeDriver: false }).start();
  }, [pillLeft, w, left]);

  const descr = busy.length ? busy.map((e) => `${shortTitle(e.title)} ${range(e.start, e.end)}`).join(', ') : tr('case.rulerNothing');

  return (
    <View style={[styles.box, { backgroundColor: t.tile, borderColor: t.grout }]}>
      <View
        style={styles.rl}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        accessibilityRole="image"
        accessibilityLabel={tr('case.ruler', { day: longDay(slot.date), busy: descr, range: range(slot.start, slot.end) })}
      >
        {w > 0 && (
          <>
            {busy.map((e) => (
              <View key={e.id} style={[styles.bz, { left: x(e.start), width: Math.max(x(e.end) - x(e.start), 2), backgroundColor: t.tile2, borderColor: t.grout }]}>
                <Hatch color={t.grout} id={`bz-${e.id}`} gap={6} />
                <Text variant="caption" tone="muted" numberOfLines={1} style={{ fontSize: 11.5 }}>
                  {shortTitle(e.title)}
                </Text>
              </View>
            ))}
            <Svg width={w} height={16} style={styles.scale}>
              {Array.from({ length: 49 }, (_, i) => {
                const hour = i % 4 === 0;
                const half = i % 2 === 0;
                const xx = Math.min((i / 48) * w + 0.75, w - 0.75);
                return <Line key={i} x1={xx} x2={xx} y1={hour ? 0 : half ? 7 : 11} y2={16} stroke={hour ? t.ink : half ? t.muted : t.grout} strokeWidth={hour ? 1.5 : 1} />;
              })}
            </Svg>
            {LABELS.map((h) => (
              <Text key={h} variant="caption" tone="muted" tabular style={[styles.lab, { left: x(h * 60) - 10 }]}>
                {h}
              </Text>
            ))}
            <Animated.View style={[styles.pill, { left, width: pillW, backgroundColor: t.cobalt, borderColor: t.tile }]}>
              <Text tabular style={{ color: t.cobaltInk, fontSize: 12.5, fontFamily: fonts.semibold }}>
                {formatTime(slot.start)}
              </Text>
              <View style={[styles.stem, { backgroundColor: t.cobalt }]} />
            </Animated.View>
          </>
        )}
      </View>
      <Text variant="caption" tone="muted" style={{ fontSize: 13.5, marginTop: 8 }}>
        {capitalize(longDay(slot.date))}: {descr}.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 16, borderWidth: 1, paddingTop: 12, paddingHorizontal: 12, paddingBottom: 10 },
  rl: { height: 64 },
  bz: { position: 'absolute', top: 0, height: 30, borderRadius: 6, borderWidth: 1, paddingHorizontal: 6, justifyContent: 'center', overflow: 'hidden' },
  scale: { position: 'absolute', left: 0, bottom: 0 },
  lab: { position: 'absolute', bottom: 18, width: 20, textAlign: 'center', fontSize: 11.5 },
  pill: {
    position: 'absolute',
    top: -4,
    height: 38,
    borderRadius: 7,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stem: { position: 'absolute', bottom: -27, width: 2, height: 22, left: '50%', marginLeft: -1 },
});
