import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius } from '../theme/tokens';
import { Icon } from './Icon';
import { Press } from './Pressable';
import { Text } from './Text';

/** A time with earlier/later buttons, big enough for gloves. Sits in a GroutList row. */
export function TimeStepper({
  label,
  caption,
  value,
  canDown,
  canUp,
  onStep,
}: {
  /** Full name for screen readers, e.g. "Od, poniedziałek do piątku". */
  label: string;
  caption: string;
  value: string;
  canDown: boolean;
  canUp: boolean;
  onStep: (dir: -1 | 1) => void;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const btn = (dir: -1 | 1, enabled: boolean) => (
    <Press
      accessibilityRole="button"
      accessibilityLabel={tr(dir < 0 ? 'time.earlier' : 'time.later', { label })}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={() => onStep(dir)}
      style={[styles.btn, { backgroundColor: t.tile2, opacity: enabled ? 1 : 0.35 }]}
    >
      <Icon name={dir < 0 ? 'left' : 'right'} color={t.ink} />
    </Press>
  );
  return (
    <View style={styles.row} accessibilityLabel={`${label}: ${value}`}>
      <Text variant="strong" style={{ flex: 1 }}>
        {caption}
      </Text>
      {btn(-1, canDown)}
      <Text tabular accessibilityLiveRegion="polite" style={[styles.time, { color: t.ink }]}>
        {value}
      </Text>
      {btn(1, canUp)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingLeft: 16, paddingRight: 8, minHeight: 64 },
  btn: { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  time: { fontFamily: fonts.semibold, fontSize: 20, minWidth: 64, textAlign: 'center' },
});
