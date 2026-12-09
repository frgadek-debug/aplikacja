import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { Icon, type IconName } from '../ui/Icon';
import { Press } from '../ui/Pressable';
import { Text } from '../ui/Text';

export function SheetHeader({
  title,
  sub,
  icon = 'close',
  iconLabel,
  onIcon,
  avatar,
  titleId,
}: {
  title: string;
  sub?: string;
  icon?: IconName;
  iconLabel: string;
  onIcon: () => void;
  avatar?: ReactNode;
  titleId?: string;
}) {
  const t = useTheme();
  return (
    <View style={styles.h}>
      <Press accessibilityRole="button" accessibilityLabel={iconLabel} onPress={onIcon} style={styles.ib}>
        <Icon name={icon} color={t.ink} />
      </Press>
      {avatar}
      <View style={{ flex: 1 }}>
        <Text nativeID={titleId} variant="strong" style={{ fontSize: 17 }} accessibilityRole="header">
          {title}
        </Text>
        {sub ? (
          <Text variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  h: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 6, paddingHorizontal: 12, paddingBottom: 10 },
  ib: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
