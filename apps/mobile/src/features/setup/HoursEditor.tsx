import { formatTime, type Weekday, type WorkingHours } from '@terminai/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts, radius } from '../../theme/tokens';
import { GroutList } from '../../ui/Grout';
import { Press } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { TimeStepper } from '../../ui/TimeStepper';
import { canNudge, groupRange, nudge, setGroupRange, toggleDay, WEEK, WEEKEND, WORKWEEK } from './draft';

/** Working days as a row of tiles, plus one time range for weekdays and one for the weekend. Used in setup and in Asystent. */
export function HoursEditor({ hours, onChange }: { hours: WorkingHours; onChange: (hours: WorkingHours) => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const names = tr('dates.weekdaysShort', { returnObjects: true }) as string[];
  const full = tr('dates.weekdays', { returnObjects: true }) as string[];
  const hasWorkweek = WORKWEEK.some((d) => hours[d]?.length);
  const hasWeekend = WEEKEND.some((d) => hours[d]?.length);
  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 10 }}>
        <Text variant="label" tone="muted">
          {tr('setup.daysLabel')}
        </Text>
        <View style={[styles.days, { backgroundColor: t.grout, borderColor: t.grout }]}>
          {WEEK.map((d: Weekday) => {
            const on = !!hours[d]?.length;
            return (
              <Press
                key={d}
                accessibilityRole="switch"
                accessibilityState={{ checked: on }}
                accessibilityLabel={tr(on ? 'setup.dayOn' : 'setup.dayOff', { day: full[d] })}
                onPress={() => onChange(toggleDay(hours, d))}
                style={[styles.day, { backgroundColor: on ? t.cobalt : t.tile }]}
              >
                <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: on ? t.cobaltInk : t.muted }}>{names[d]}</Text>
              </Press>
            );
          })}
        </View>
      </View>
      {hasWorkweek && <RangeEditor title={tr('setup.weekdays')} group={WORKWEEK} hours={hours} onChange={onChange} />}
      {hasWeekend && <RangeEditor title={tr('setup.weekend')} group={WEEKEND} hours={hours} onChange={onChange} />}
    </View>
  );
}

function RangeEditor({ title, group, hours, onChange }: { title: string; group: Weekday[]; hours: WorkingHours; onChange: (hours: WorkingHours) => void }) {
  const { t: tr } = useTranslation();
  const range = groupRange(hours, group)!;
  const edge = (which: 'start' | 'end') => (
    <TimeStepper
      label={`${tr(which === 'start' ? 'setup.from' : 'setup.to')}, ${title}`}
      caption={tr(which === 'start' ? 'setup.from' : 'setup.to')}
      value={formatTime(range[which])}
      canDown={canNudge(range, which, -1)}
      canUp={canNudge(range, which, 1)}
      onStep={(dir) => onChange(setGroupRange(hours, group, nudge(range, which, dir)))}
    />
  );
  return (
    <View style={{ gap: 10 }}>
      <Text variant="label" tone="muted">
        {title}
      </Text>
      <GroutList>
        {edge('start')}
        {edge('end')}
      </GroutList>
    </View>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', gap: 2, padding: 2, borderRadius: radius.lg, borderWidth: 1 },
  day: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
});
