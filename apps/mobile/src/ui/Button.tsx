import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/tokens';
import { Icon, type IconName } from './Icon';
import { Press } from './Pressable';
import { Text } from './Text';

type Kind = 'primary' | 'ghost' | 'plain';

export function Button({
  label,
  onPress,
  kind = 'plain',
  icon,
  large,
  style,
  busy,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  kind?: Kind;
  icon?: IconName;
  large?: boolean;
  style?: StyleProp<ViewStyle>;
  busy?: boolean;
  accessibilityHint?: string;
}) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.cobalt : kind === 'ghost' ? 'transparent' : t.tile2;
  const fg = kind === 'primary' ? t.cobaltInk : t.ink;
  return (
    <Press
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      disabled={busy}
      style={[
        styles.base,
        { backgroundColor: bg, minHeight: large ? 56 : 50 },
        kind === 'ghost' && { borderWidth: 1.5, borderColor: t.grout },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon && <Icon name={icon} size={20} color={fg} strokeWidth={2} />}
          <Text variant="strong" style={{ color: fg, fontSize: large ? 17 : 16 }}>
            {label}
          </Text>
        </View>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.md, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
