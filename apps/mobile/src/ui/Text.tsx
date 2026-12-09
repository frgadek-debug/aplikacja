import { Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { fonts } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

type Variant = 'h1' | 'h2' | 'h3' | 'body' | 'bodyLg' | 'small' | 'caption' | 'label' | 'strong';
type Tone = 'ink' | 'muted' | 'cobalt' | 'chalk' | 'onCobalt' | 'onInk';

const variants: Record<Variant, TextStyle> = {
  h1: { fontFamily: fonts.displayBold, fontSize: 30, lineHeight: 32, letterSpacing: -0.6 },
  h2: { fontFamily: fonts.displaySemibold, fontSize: 19, lineHeight: 22, letterSpacing: -0.2 },
  h3: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 21 },
  bodyLg: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 24 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  strong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 21 },
  small: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 19 },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 17 },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 18 },
};

export interface AppTextProps extends TextProps {
  variant?: Variant;
  tone?: Tone;
  weight?: 'regular' | 'medium' | 'semibold' | 'bold';
  tabular?: boolean;
}

export function Text({ variant = 'body', tone = 'ink', weight, tabular, style, ...rest }: AppTextProps) {
  const t = useTheme();
  const color = {
    ink: t.ink,
    muted: t.muted,
    cobalt: t.cobalt,
    chalk: t.chalk,
    onCobalt: t.cobaltInk,
    onInk: t.ground,
  }[tone];
  return (
    <RNText
      {...rest}
      style={[
        variants[variant],
        { color },
        weight && { fontFamily: fonts[weight] },
        tabular && { fontVariant: ['tabular-nums'] },
        style,
      ]}
    />
  );
}
