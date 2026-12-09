import { Children, Fragment, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/tokens';

/** A list laid like tiles: each row is a tile, separated by 1px grout lines. */
export function GroutList({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.list, { backgroundColor: t.grout, borderColor: t.grout }, style]}>
      {items.map((child, i) => (
        <Fragment key={i}>
          <View style={{ backgroundColor: t.tile, marginTop: i === 0 ? 0 : 1 }}>{child}</View>
        </Fragment>
      ))}
    </View>
  );
}

/** A single tile with a grout outline. */
export function Tile({ children, style, round = radius.xl }: { children: ReactNode; style?: StyleProp<ViewStyle>; round?: number }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.tile, borderRadius: round, borderWidth: 1, borderColor: t.grout }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  list: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1 },
});
