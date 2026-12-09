import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import type { Job } from '../../state/types';
import { useTheme } from '../../theme/ThemeProvider';

import { Text } from '../../ui/Text';
import { Hatch } from '../calendar/Timeline';

/** A multi-day job as a strip of tiles: laid (done), being laid (today), still to lay. */
export function JobProgress({ job, today }: { job: Job; today: string }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const dayIndex = job.days.indexOf(today);
  const done = dayIndex >= 0 ? dayIndex : job.days.filter((d) => d < today).length;
  const progress = tr('a11y.progressDays', { day: dayIndex + 1, total: job.days.length });
  return (
    <View style={[styles.tile, { backgroundColor: t.tile, borderColor: t.grout }]}>
      <View style={{ flex: 1 }}>
        <Text variant="strong">{job.title}</Text>
        <Text variant="small" tone="muted">
          {tr('today.jobProgress', { day: dayIndex + 1, total: job.days.length })} {job.nextStep ?? ''}
        </Text>
      </View>
      <View style={[styles.strip, { backgroundColor: t.grout }]} accessibilityRole="image" accessibilityLabel={progress}>
        {job.days.map((d, i) => (
          <View key={d} style={[styles.cell, { backgroundColor: i < done ? t.cobalt : i === dayIndex ? t.cobaltSoft : t.tile2 }]}>
            {i === dayIndex && <Hatch color={t.cobalt} id={`job-${job.id}`} gap={6} stroke={3} />}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1 },
  strip: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 6 },
  cell: { width: 18, height: 18, borderRadius: 2, overflow: 'hidden' },
});
