import { addDays, dayOfMonth, startOfWeek } from '@terminai/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { capitalize, longDay, monthName, weekdayShort } from '../../i18n/format';
import { useTradesWording } from '../../state/hooks';
import { useApp } from '../../state/store';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts } from '../../theme/tokens';
import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { Header, Inset, Screen, SectionHeader } from '../../ui/Screen';
import { Text } from '../../ui/Text';
import { Timeline } from './Timeline';

const WEEKS_AHEAD = 3;
/** A full working day, used to show how loaded each day is. */
const FULL_DAY_MIN = 9 * 60;

export function CalendarScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const clock = useApp((s) => s.clock);
  const events = useApp((s) => s.events);
  const jobs = useApp((s) => s.jobs);
  const thisWeek = startOfWeek(clock.date);
  const [week, setWeek] = useState(thisWeek);
  const [day, setDay] = useState(clock.date);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const lastWeek = addDays(thisWeek, WEEKS_AHEAD * 7);

  const load = (d: string) =>
    Math.min(1, events.filter((e) => e.date === d && e.kind !== 'hold' && !e.transparent).reduce((a, e) => a + e.end - e.start, 0) / FULL_DAY_MIN);

  const goWeek = (delta: number) => {
    const next = addDays(week, delta * 7);
    setWeek(next);
    setDay(next === thisWeek ? clock.date : next);
  };

  const bands = jobs
    .map((j) => {
      const inWeek = days.map((d) => j.days.includes(d));
      const first = inWeek.indexOf(true);
      const last = inWeek.lastIndexOf(true);
      if (first < 0) return null;
      return { job: j, first, last, cont: j.days[0]! < days[0]!, more: j.days[j.days.length - 1]! > days[6]! };
    })
    .filter((b) => b !== null);

  return (
    <Screen>
      <Header
        title={monthName(days[3]!)}
        right={
          <View style={styles.weekNav}>
            <Press accessibilityRole="button" accessibilityLabel={tr('calendar.prevWeek')} disabled={week <= thisWeek} onPress={() => goWeek(-1)} style={[styles.navBtn, week <= thisWeek && { opacity: 0.28 }]}>
              <Icon name="left" color={t.ink} />
            </Press>
            <Text variant="strong" tabular style={{ minWidth: 64, textAlign: 'center' }}>
              {dayOfMonth(days[0]!)}–{dayOfMonth(days[6]!)}
            </Text>
            <Press accessibilityRole="button" accessibilityLabel={tr('calendar.nextWeek')} disabled={week >= lastWeek} onPress={() => goWeek(1)} style={[styles.navBtn, week >= lastWeek && { opacity: 0.28 }]}>
              <Icon name="right" color={t.ink} />
            </Press>
          </View>
        }
      />

      <Inset style={{ gap: 6 }}>
        <View style={[styles.week, { backgroundColor: t.grout }]} accessibilityLabel={tr('calendar.days')}>
          {days.map((d, i) => {
            const on = d === day;
            const l = load(d);
            const isToday = d === clock.date;
            return (
              <Press
                key={d}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={tr('calendar.dayA11y', { day: longDay(d), percent: Math.round(l * 100) })}
                onPress={() => setDay(d)}
                style={[
                  styles.day,
                  { backgroundColor: on ? t.ink : t.tile },
                  i === 0 && { borderTopLeftRadius: 13, borderBottomLeftRadius: 13 },
                  i === 6 && { borderTopRightRadius: 13, borderBottomRightRadius: 13 },
                ]}
              >
                <Text
                  variant="caption"
                  style={{ fontSize: 12.5, color: on ? t.ground : isToday ? t.chalk : t.muted, fontFamily: isToday ? fonts.semibold : fonts.regular, opacity: on ? 0.75 : 1 }}
                >
                  {weekdayShort(d)}
                </Text>
                <Text tabular style={{ fontFamily: fonts.displaySemibold, fontSize: 21, lineHeight: 26, color: on ? t.ground : t.ink }}>
                  {dayOfMonth(d)}
                </Text>
                <View style={[styles.load, { backgroundColor: on ? 'rgba(255,255,255,0.18)' : t.tile2 }]}>
                  <View style={{ width: `${Math.round(l * 100)}%`, height: '100%', borderRadius: 2, backgroundColor: on ? t.ground : t.cobalt }} />
                </View>
              </Press>
            );
          })}
        </View>
        {bands.length > 0 && (
          <View style={styles.bands}>
            {bands.map((b) => (
              <View
                key={b.job.id}
                style={[
                  styles.band,
                  {
                    backgroundColor: t.cobaltSoft,
                    left: `${(b.first / 7) * 100}%`,
                    width: `${((b.last - b.first + 1) / 7) * 100}%`,
                  },
                  b.cont && { borderTopLeftRadius: 0, borderBottomLeftRadius: 0 },
                  b.more && { borderTopRightRadius: 0, borderBottomRightRadius: 0 },
                ]}
                accessibilityLabel={`${b.job.title}: ${b.job.detail}`}
              >
                <Text variant="label" numberOfLines={1} style={{ fontSize: 12.5 }}>
                  {b.job.title}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Inset>

      <Inset style={{ gap: 14 }}>
        <SectionHeader title={`${capitalize(longDay(day))}${day === clock.date ? tr('calendar.todaySuffix') : ''}`} />
        <Timeline date={day} events={events} now={day === clock.date ? clock.minutes : undefined} />
        <Legend />
      </Inset>
    </Screen>
  );
}

function Legend() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const trades = useTradesWording();
  const bookingPage = useApp((s) => s.settings.bookingPage.enabled);
  return (
    <View style={styles.legend}>
      <View style={styles.legendItem}>
        <View style={[styles.swatch, { backgroundColor: t.cobalt }]} />
        <Text variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
          {tr('calendar.legend.job')}
        </Text>
      </View>
      <View style={styles.legendItem}>
        <View style={[styles.swatch, { flexDirection: 'row', gap: 2, backgroundColor: 'transparent' }]}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ width: 3.5, height: 10, backgroundColor: t.cobalt }} />
          ))}
        </View>
        <Text variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
          {tr(trades ? 'calendar.legend.visit' : 'calendar.legend.visitGeneric')}
        </Text>
      </View>
      <View style={styles.legendItem}>
        <View style={[styles.swatch, { borderWidth: 1.5, borderColor: t.cobalt }]} />
        <Text variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
          {tr('calendar.legend.hold')}
        </Text>
      </View>
      {bookingPage && (
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { borderWidth: 1.5, borderColor: t.chalk }]} />
          <Text variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
            {tr('calendar.legend.request')}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  weekNav: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  navBtn: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 16 },
  day: { flex: 1, aspectRatio: 1 / 1.32, borderRadius: 3, paddingTop: 7, alignItems: 'center', gap: 1, overflow: 'hidden' },
  load: { position: 'absolute', left: 6, right: 6, bottom: 7, height: 4, borderRadius: 2, overflow: 'hidden' },
  bands: { height: 30, marginHorizontal: 3 },
  band: { position: 'absolute', top: 0, height: 28, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 7, justifyContent: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 14, height: 10, borderRadius: 3 },
});
