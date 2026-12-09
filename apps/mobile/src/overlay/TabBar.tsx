import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp } from '../state/store';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import type { IconName } from '../ui/Icon';
import { Icon } from '../ui/Icon';
import { Press } from '../ui/Pressable';
import { Text } from '../ui/Text';

const ICONS: Record<string, IconName> = { index: 'today', inbox: 'inbox', calendar: 'calendar', assistant: 'tune' };

/** Android-style navigation bar; on wide screens (web panel) it becomes a rail on the left. */
export function TabBar({ state, descriptors, navigateToTab, insets, wide }: BottomTabBarProps & { wide: boolean }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const waiting = useApp((s) => s.conversations.filter((c) => c.status === 'needs_owner').length);
  const businessName = useApp((s) => s.business.profile.name);

  return (
    <View
      accessibilityRole="tablist"
      aria-label={tr('a11y.mainNav')}
      style={
        wide
          ? [styles.rail, { backgroundColor: t.tile, borderRightColor: t.grout, paddingTop: insets.top + 24 }]
          : [styles.bar, { backgroundColor: t.tile, borderTopColor: t.grout, paddingBottom: insets.bottom + 14 }]
      }
    >
      {wide && (
        <Text style={{ fontFamily: fonts.displayBold, fontSize: 20, marginBottom: 20, paddingHorizontal: 12 }} numberOfLines={1}>
          {businessName}
        </Text>
      )}
      {state.routes.map((route, i) => {
        const focused = state.index === i;
        const label = descriptors[route.key]?.options.title ?? route.name;
        const badge = route.name === 'inbox' && waiting > 0 ? waiting : 0;
        return (
          <Press
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={badge ? `${label}, ${badge}` : label}
            onPress={() => navigateToTab(route.key)}
            style={wide ? styles.railItem : styles.item}
          >
            <View style={[styles.pill, focused && { backgroundColor: t.cobaltSoft }]}>
              <Icon name={ICONS[route.name] ?? 'today'} size={22} color={focused ? t.cobalt : t.muted} />
              {badge > 0 && (
                <View style={[styles.badge, { backgroundColor: t.chalk, borderColor: t.tile }]}>
                  <Text tabular style={{ color: t.chalkInk, fontSize: 11, fontFamily: fonts.bold, lineHeight: 14 }}>
                    {badge}
                  </Text>
                </View>
              )}
            </View>
            <Text style={{ fontSize: wide ? 15 : 12.5, fontFamily: focused ? fonts.bold : fonts.medium, color: focused ? t.ink : t.muted }}>{label}</Text>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 8, paddingHorizontal: 4 },
  item: { flex: 1, alignItems: 'center', gap: 4, minHeight: 52 },
  rail: { width: 232, borderRightWidth: 1, paddingHorizontal: 12, gap: 4 },
  railItem: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 4 },
  pill: { width: 60, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -6,
    left: 36,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
