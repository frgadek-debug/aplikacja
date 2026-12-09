import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import type { ChannelMode } from '../../state/types';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts, radius } from '../../theme/tokens';
import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { Text } from '../../ui/Text';

/** Compact picker: shows the current mode; opens a short list of options. */
export function ChannelModePicker({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: ChannelMode;
  options: [ChannelMode, string][];
  onChange: (m: ChannelMode) => void;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const current = options.find(([v]) => v === value)?.[1] ?? '';
  return (
    <>
      <Press
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current}`}
        onPress={() => setOpen(true)}
        style={[styles.trigger, { backgroundColor: t.tile2 }]}
      >
        <Text style={{ fontFamily: fonts.semibold, fontSize: 14.5 }}>{current}</Text>
        <View style={{ transform: [{ rotate: '90deg' }] }}>
          <Icon name="right" size={14} color={t.muted} strokeWidth={2.4} />
        </View>
      </Press>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={[styles.scrim, { backgroundColor: t.scrim }]} onPress={() => setOpen(false)} accessibilityLabel={label}>
          <View style={[styles.menu, { backgroundColor: t.tile }]} accessibilityRole="radiogroup">
            <Text variant="label" tone="muted" style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 }}>
              {label}
            </Text>
            {options.map(([v, l]) => {
              const on = v === value;
              return (
                <Press
                  key={String(v)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    onChange(v);
                    setOpen(false);
                  }}
                  style={[styles.option, on && { backgroundColor: t.cobaltSoft }]}
                >
                  <Text style={{ fontFamily: on ? fonts.semibold : fonts.medium, flex: 1 }}>{l}</Text>
                  {on && <Icon name="check" size={18} color={t.cobalt} strokeWidth={2.4} />}
                </Press>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 42, paddingLeft: 12, paddingRight: 10, borderRadius: radius.sm },
  scrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  menu: { width: '100%', maxWidth: 320, borderRadius: radius.lg, padding: 6 },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 12, borderRadius: 12 },
});
