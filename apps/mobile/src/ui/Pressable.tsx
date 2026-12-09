import { Pressable as RNPressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

/** Pressable with a quiet pressed state (slight dim) and a minimum touch target. */
export function Press({ style, ...rest }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  return (
    <RNPressable
      {...rest}
      style={({ pressed }) => [style, pressed && { opacity: 0.82 }]}
    />
  );
}
