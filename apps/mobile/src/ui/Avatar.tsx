import { StyleSheet, View } from 'react-native';
import type { ChannelType } from '../state/types';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

/** Client initials with a small badge for the channel the conversation came from. */
export function Avatar({ initials, channel, size = 42 }: { initials: string; channel: ChannelType; size?: number }) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.av,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: t.tile2, borderColor: t.grout },
      ]}
    >
      <Text style={{ fontFamily: fonts.semibold, fontSize: 14.5 }}>{initials}</Text>
      <View style={[styles.badge, { backgroundColor: t.ink, borderColor: t.tile }]}>
        <Icon name={channel} size={11} color={t.ground} strokeWidth={2.4} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  av: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  badge: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
