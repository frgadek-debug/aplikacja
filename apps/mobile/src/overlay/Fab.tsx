import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTradesWording } from '../state/hooks';
import { useUi } from '../state/ui';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius } from '../theme/tokens';
import { Icon, type IconName } from '../ui/Icon';
import { Press } from '../ui/Pressable';
import { Text } from '../ui/Text';

/** Quick actions: add a visit, block time, "I'm sick". */
export function Fab({ bottom, right }: { bottom: number; right: number }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const open = useUi((s) => s.fabOpen);
  const setOpen = useUi((s) => s.setFab);
  const toast = useUi((s) => s.showToast);
  const trades = useTradesWording();

  const item = (icon: IconName, title: string, sub: string, onPress: () => void) => (
    <Press accessibilityRole="menuitem" onPress={onPress} style={styles.item}>
      <Icon name={icon} color={t.ink} />
      <View>
        <Text style={{ fontFamily: fonts.medium }}>{title}</Text>
        <Text variant="caption" tone="muted">
          {sub}
        </Text>
      </View>
    </Press>
  );

  const soon = (feature: string) => () => {
    setOpen(false);
    toast(tr('toast.soon', { feature }));
  };

  return (
    <>
      {open && <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,12,16,0.28)' }]} onPress={() => setOpen(false)} accessibilityElementsHidden importantForAccessibility="no" />}
      {open && (
        <View accessibilityRole="menu" style={[styles.menu, { backgroundColor: t.tile, bottom: bottom + 68, right }]}>
          {item('visit', tr('fab.addVisit'), tr(trades ? 'fab.addVisitSub' : 'fab.addVisitSubGeneric'), soon(tr('fab.addVisit')))}
          {item('lock', tr('fab.block'), tr('fab.blockSub'), soon(tr('fab.block')))}
          {item('sick', tr('fab.sick'), tr('fab.sickSub'), () => {
            setOpen(false);
            toast(tr('toast.sick'));
          })}
        </View>
      )}
      <Press
        accessibilityRole="button"
        accessibilityLabel={tr('fab.open')}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={[styles.fab, { backgroundColor: t.ink, bottom, right }]}
      >
        <View style={{ transform: [{ rotate: open ? '45deg' : '0deg' }] }}>
          <Icon name="plus" size={26} color={t.ground} strokeWidth={2.2} />
        </View>
      </Press>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    width: 58,
    height: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' as const } : null),
  },
  menu: {
    position: 'absolute',
    minWidth: 260,
    borderRadius: radius.lg,
    padding: 6,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 36,
    shadowOffset: { width: 0, height: 12 },
    elevation: 16,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12 },
});
