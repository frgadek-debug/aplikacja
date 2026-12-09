import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { GUTTER } from '../theme/tokens';
import { Text } from './Text';

/** Maximum content width; on a wide web screen the app reads as a focused column. */
export const COLUMN = 560;

export function Screen({ children, bottomSpace = 110 }: { children: ReactNode; bottomSpace?: number }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.ground }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 18, paddingBottom: bottomSpace }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.column}>{children}</View>
    </ScrollView>
  );
}

/** Content inset from the screen edges. Deck-like rows skip it to bleed edge to edge. */
export function Inset({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[{ paddingHorizontal: GUTTER }, style]}>{children}</View>;
}

export function Header({ kicker, title, sub, right }: { kicker?: string; title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <Inset style={{ gap: 6 }}>
      {kicker ? (
        <Text variant="body" tone="muted" style={{ fontSize: 15 }}>
          {kicker}
        </Text>
      ) : null}
      <View style={styles.titleRow}>
        <Text variant="h1" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </Text>
        {right}
      </View>
      {sub ? (
        <Text variant="body" tone="muted" style={{ fontSize: 15.5, maxWidth: 340 }}>
          {sub}
        </Text>
      ) : null}
    </Inset>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text variant="h2" accessibilityRole="header">
        {title}
      </Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: 'center' },
  column: { width: '100%', maxWidth: COLUMN, gap: 28, ...(Platform.OS === 'web' ? { alignSelf: 'center' } : null) },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
});
