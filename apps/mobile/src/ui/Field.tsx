import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius } from '../theme/tokens';
import { Text } from './Text';

/** A labelled text field, tall enough for a gloved thumb. Multiline fields get room for a few lines. */
export function Field({ label, hint, ...input }: { label: string; hint?: string } & Omit<TextInputProps, 'style'>) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={hint}
        placeholderTextColor={t.muted}
        {...input}
        onFocus={(e) => {
          setFocused(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          input.onBlur?.(e);
        }}
        style={[styles.input, input.multiline && styles.multiline, { backgroundColor: t.tile, color: t.ink, borderColor: focused ? t.cobalt : t.grout }]}
      />
      {hint ? (
        <Text variant="small" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  input: {
    minHeight: 54,
    borderRadius: radius.md,
    borderWidth: 2,
    paddingHorizontal: 16,
    fontFamily: fonts.regular,
    fontSize: 17,
    // On the web the cobalt border is the focus ring; React Native's types do not know "none".
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  multiline: { minHeight: 112, paddingTop: 14, paddingBottom: 14, textAlignVertical: 'top' },
});
