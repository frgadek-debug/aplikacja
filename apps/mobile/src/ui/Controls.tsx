import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius } from '../theme/tokens';
import { Press } from './Pressable';
import { Text } from './Text';

export function Chip({ label, count, selected, onPress }: { label: string; count?: number; selected?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Press
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[
        styles.chip,
        selected ? { backgroundColor: t.ink, borderColor: t.ink } : { borderColor: t.grout },
      ]}
    >
      <Text style={{ fontFamily: fonts.medium, fontSize: 14.5, color: selected ? t.ground : t.ink }}>{label}</Text>
      {count !== undefined && (
        <Text tabular style={{ fontSize: 13, opacity: 0.7, color: selected ? t.ground : t.ink }}>
          {count}
        </Text>
      )}
    </Press>
  );
}

export function Switch({ value, onChange, disabled, label }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  const t = useTheme();
  return (
    <Press
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      hitSlop={8}
      style={[styles.sw, { backgroundColor: value ? t.cobalt : t.grout, opacity: disabled ? 0.5 : 1 }]}
    >
      <View style={[styles.knob, { transform: [{ translateX: value ? 20 : 0 }] }]} />
    </Press>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const t = useTheme();
  return (
    <View style={[styles.seg, { backgroundColor: t.tile2 }]} accessibilityRole="radiogroup">
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Press
            key={v}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(v)}
            style={[styles.segBtn, on && { backgroundColor: t.tile, borderColor: t.grout, borderWidth: 1 }]}
          >
            <Text style={{ fontSize: 14.5, fontFamily: on ? fonts.semibold : fonts.medium, color: on ? t.ink : t.muted }}>{label}</Text>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    minHeight: 40,
  },
  sw: { width: 52, height: 32, borderRadius: 16, padding: 4 },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  seg: { flexDirection: 'row', borderRadius: 12, padding: 3, gap: 3 },
  segBtn: { flex: 1, minHeight: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});
