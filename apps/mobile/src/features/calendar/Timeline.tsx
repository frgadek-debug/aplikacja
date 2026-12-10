import { formatTime } from '@terminai/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Line, Pattern, Rect } from 'react-native-svg';
import { useTradesWording } from '../../state/hooks';
import { estimateTravel } from '../../state/scheduling';
import type { CalendarEvent } from '../../state/types';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { Icon } from '../../ui/Icon';
import { Text } from '../../ui/Text';

const DAY_END = 17 * 60;

/** Diagonal hatch used for free time, like an untiled patch of wall. */
export function Hatch({ color, id, gap = 8, stroke = 1 }: { color: string; id: string; gap?: number; stroke?: number }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <Pattern id={id} patternUnits="userSpaceOnUse" width={gap} height={gap} patternTransform="rotate(45)">
          <Line x1="0" y1="0" x2="0" y2={gap} stroke={color} strokeWidth={stroke} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

function FreeBlock({ text, id }: { text: string; id: string }) {
  const t = useTheme();
  return (
    <View style={[styles.free, { borderColor: t.grout }]}>
      <Hatch color={t.grout} id={id} />
      <Text variant="small" tone="muted">
        {text}
      </Text>
    </View>
  );
}

export function Timeline({ date, events, now, showTail = true }: { date: string; events: CalendarEvent[]; now?: number; showTail?: boolean }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const trades = useTradesWording();
  const day = events.filter((e) => e.date === date).sort((a, b) => a.start - b.start);
  if (!day.length) return <FreeBlock text={tr(trades ? 'timeline.freeDay' : 'timeline.freeDayGeneric')} id={`free-${date}`} />;

  const rows: React.ReactNode[] = [];
  let nowShown = now === undefined;
  const nowRow = () => (
    <View key="now" style={styles.row} accessibilityLabel={tr('timeline.now', { time: formatTime(now!) })}>
      <View style={[styles.time, { paddingTop: 0, justifyContent: 'center' }]}>
        <Text variant="label" tone="chalk" tabular style={{ fontSize: 13.5 }}>
          {formatTime(now!)}
        </Text>
      </View>
      <View style={styles.nowLine}>
        <View style={[styles.nowDot, { backgroundColor: t.chalk }]} />
        <View style={{ flex: 1, height: 2, backgroundColor: t.chalk }} />
      </View>
    </View>
  );

  day.forEach((e, i) => {
    const prev = day[i - 1];
    const drive = e.kind !== 'block' && prev && prev.place && e.place && prev.place !== e.place ? estimateTravel(prev.place, e.place) : 0;
    if (!nowShown && e.start - drive > now!) {
      rows.push(nowRow());
      nowShown = true;
    }
    if (drive) {
      rows.push(
        <View key={`drive-${e.id}`} style={styles.row}>
          <View style={styles.time} />
          <View style={styles.drive}>
            <Icon name="car" size={18} color={t.muted} strokeWidth={1.8} />
            <Text variant="small" tone="muted">
              {tr('timeline.drive', { minutes: drive })}
            </Text>
          </View>
        </View>,
      );
    }
    rows.push(
      <View key={e.id} style={styles.row}>
        <View style={styles.time}>
          <Text variant="strong" tabular style={{ fontSize: 15.5 }}>
            {formatTime(e.start)}
          </Text>
          <Text variant="caption" tone="muted" tabular style={{ marginTop: 3 }}>
            {formatTime(e.end)}
          </Text>
        </View>
        <EventTile e={e} />
      </View>,
    );
  });
  if (!nowShown) rows.push(nowRow());
  const last = day[day.length - 1]!;
  if (showTail && last.end < DAY_END) {
    rows.push(
      <View key="tail" style={styles.row}>
        <View style={styles.time}>
          <Text variant="caption" tone="muted" tabular>
            {formatTime(last.end)}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <FreeBlock text={tr(trades ? 'timeline.freeRest' : 'timeline.freeRestGeneric')} id={`tail-${date}`} />
        </View>
      </View>,
    );
  }
  return <View accessibilityRole="list">{rows}</View>;
}

function EventTile({ e }: { e: CalendarEvent }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const hold = e.kind === 'hold';
  const block = e.kind === 'block';
  // A client's request from the booking page needs the owner: chalk-line orange, not cobalt.
  const request = hold && e.holdNote === 'request';
  return (
    <View
      accessibilityLabel={`${formatTime(e.start)}–${formatTime(e.end)}: ${e.title}, ${e.detail}`}
      style={[
        styles.ev,
        hold
          ? { backgroundColor: 'transparent', borderColor: request ? t.chalk : t.cobalt, borderWidth: 1.5 }
          : block
            ? { backgroundColor: t.tile2, borderColor: 'transparent' }
            : { backgroundColor: t.tile, borderColor: t.grout },
      ]}
    >
      {!hold && <EdgeMark kind={e.kind} />}
      <Text variant="strong" style={{ lineHeight: 21 }}>
        {e.title}
      </Text>
      <Text variant="small" tone="muted">
        {e.detail}
      </Text>
      {hold && (
        <Text variant="label" tone={request ? 'chalk' : 'cobalt'} style={{ marginTop: 6, fontSize: 13.5 }}>
          {tr(request ? 'timeline.requestNote' : e.holdNote === 'moved' ? 'timeline.movedNote' : 'timeline.holdNote')}
        </Text>
      )}
      {!hold && e.reminder && <ReminderMark state={e.reminder} />}
    </View>
  );
}

/** Whether the client confirmed after the reminder (doc 5.8). */
function ReminderMark({ state }: { state: NonNullable<CalendarEvent['reminder']> }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const ok = state === 'confirmed';
  return (
    <View style={styles.mark}>
      <Icon name={ok ? 'check' : 'clock'} size={15} color={ok ? t.cobalt : t.chalk} strokeWidth={2.4} />
      <Text variant="label" tone={ok ? 'cobalt' : 'chalk'} style={{ fontSize: 13.5 }}>
        {tr(ok ? 'reminders.confirmed' : 'reminders.waiting')}
      </Text>
    </View>
  );
}

/** Left edge of an event tile: solid for jobs, dashed for visits, grey for blocked time. */
function EdgeMark({ kind }: { kind: CalendarEvent['kind'] }) {
  const t = useTheme();
  if (kind === 'visit') {
    return (
      <View style={styles.edge}>
        {Array.from({ length: 12 }, (_, i) => (
          <View key={i} style={{ height: 6, marginBottom: 3, backgroundColor: t.cobalt }} />
        ))}
      </View>
    );
  }
  return <View style={[styles.edge, { backgroundColor: kind === 'block' ? t.muted : t.cobalt, opacity: kind === 'block' ? 0.5 : 1 }]} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  time: { width: 50, alignItems: 'flex-end', paddingTop: 12 },
  ev: { flex: 1, borderRadius: radius.md, paddingVertical: 12, paddingLeft: 16, paddingRight: 14, marginBottom: 8, borderWidth: 1, overflow: 'hidden' },
  edge: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, overflow: 'hidden' },
  mark: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  drive: { flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', paddingTop: 2, paddingBottom: 10 },
  free: { borderRadius: radius.md, paddingVertical: 11, paddingHorizontal: 14, marginBottom: 8, borderWidth: 1, overflow: 'hidden' },
  nowLine: { flex: 1, flexDirection: 'row', alignItems: 'center', marginTop: 2, marginBottom: 10 },
  nowDot: { width: 9, height: 9, borderRadius: 5, marginLeft: -4 },
});
