import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

export type BubbleKind = 'client' | 'owner' | 'ai';

/** Chat bubble: client on the left, the owner (cobalt) and the AI (soft cobalt) on the right. */
export function Bubble({ kind, text, meta }: { kind: BubbleKind; text: string; meta?: string }) {
  const t = useTheme();
  const bg = kind === 'owner' ? t.cobalt : kind === 'ai' ? t.cobaltSoft : t.tile;
  const fg = kind === 'owner' ? t.cobaltInk : t.ink;
  return (
    <View
      style={[
        styles.b,
        { backgroundColor: bg },
        kind === 'client'
          ? { alignSelf: 'flex-start', borderBottomLeftRadius: 6, borderWidth: 1, borderColor: t.grout }
          : { alignSelf: 'flex-end', borderBottomRightRadius: 6 },
      ]}
    >
      <Text style={{ color: fg, fontSize: 15.5, lineHeight: 22 }}>{text}</Text>
      {meta ? <Text variant="caption" style={{ color: fg, opacity: 0.72, marginTop: 5 }}>{meta}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  b: { maxWidth: '86%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20 },
});
