import { dayOfMonth, type LocalDate } from '@terminai/core';
import { ScrollView, StyleSheet } from 'react-native';
import { shortDay, weekdayShort } from '../i18n/format';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, GUTTER, radius } from '../theme/tokens';
import { Press } from './Pressable';
import { Text } from './Text';

export interface StripDay {
  date: LocalDate;
  /** Shown under the number and read out, e.g. "wolne" or "brak". */
  note?: string;
  /** Muted, but still selectable unless disabled. */
  muted?: boolean;
  disabled?: boolean;
}

/** Days as a horizontal row of tiles; bleeds to the screen edges and scrolls. */
export function DayStrip({ days, value, onChange }: { days: StripDay[]; value: LocalDate; onChange: (d: LocalDate) => void }) {
  const t = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} style={{ marginHorizontal: -GUTTER }} accessibilityRole="radiogroup">
      {days.map(({ date, note, muted, disabled }) => {
        const on = date === value;
        return (
          <Press
            key={date}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, disabled: !!disabled }}
            accessibilityLabel={`${shortDay(date)}${note ? `, ${note}` : ''}`}
            disabled={disabled}
            onPress={() => onChange(date)}
            style={[
              styles.day,
              on ? { backgroundColor: t.ink, borderColor: t.ink } : { backgroundColor: muted || disabled ? t.tile2 : t.tile, borderColor: t.grout },
              disabled && { opacity: 0.55 },
            ]}
          >
            <Text variant="caption" style={{ color: on ? t.ground : t.muted, fontFamily: fonts.medium }}>
              {weekdayShort(date)}
            </Text>
            <Text tabular style={{ fontFamily: fonts.semibold, fontSize: 19, color: on ? t.ground : muted || disabled ? t.muted : t.ink }}>
              {dayOfMonth(date)}
            </Text>
            {note ? (
              <Text variant="caption" style={{ fontSize: 11, color: on ? t.ground : t.muted }}>
                {note}
              </Text>
            ) : null}
          </Press>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: { paddingHorizontal: GUTTER, gap: 6 },
  day: { width: 58, minHeight: 72, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 1 },
});
