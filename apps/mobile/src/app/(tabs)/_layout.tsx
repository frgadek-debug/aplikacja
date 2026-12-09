import { Redirect, Tabs, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fab } from '../../overlay/Fab';
import { SheetHost } from '../../overlay/SheetHost';
import { TabBar } from '../../overlay/TabBar';
import { Toast } from '../../overlay/Toast';
import { wallClock } from '../../state/scheduling';
import { useApp } from '../../state/store';
import { useUi } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';

/** Width from which the web panel shows a side rail instead of the bottom bar. */
const WIDE = 900;
const BAR_HEIGHT = 75;

export default function TabsLayout() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const sheetOpen = useUi((s) => s.sheet !== null);
  const wide = Platform.OS === 'web' && width >= WIDE;
  const barSpace = wide ? 0 : BAR_HEIGHT + insets.bottom;
  const showFab = !sheetOpen && (pathname === '/' || pathname === '/calendar');
  const phase = useApp((s) => s.phase);
  const live = useApp((s) => !s.business.demo);

  // A real business runs on the wall clock; the demo stays at 7:41 on its Tuesday.
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => useApp.setState({ clock: wallClock() }), 30_000);
    return () => clearInterval(id);
  }, [live]);

  if (phase === 'welcome') return <Redirect href="/start" />;

  return (
    <View style={{ flex: 1, backgroundColor: t.ground }}>
      <Tabs
        tabBar={(props) => <TabBar {...props} wide={wide} />}
        screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', sceneStyle: { backgroundColor: t.ground }, animation: 'none' }}
      >
        <Tabs.Screen name="index" options={{ title: tr('tabs.today') }} />
        <Tabs.Screen name="inbox" options={{ title: tr('tabs.inbox') }} />
        <Tabs.Screen name="calendar" options={{ title: tr('tabs.calendar') }} />
        <Tabs.Screen name="assistant" options={{ title: tr('tabs.assistant') }} />
      </Tabs>
      {showFab && <Fab bottom={barSpace + 18} right={wide ? Math.max(24, (width - 232 - 560) / 2 - 80) : 18} />}
      <SheetHost />
      <Toast bottom={barSpace + 18} />
    </View>
  );
}
