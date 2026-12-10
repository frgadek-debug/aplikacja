import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { ReactElement } from 'react';

/** Line icons drawn for the prototype (24px grid, round caps). */
const shapes = {
  sms: <Path d="M4 5h16v11H9l-5 4z" />,
  whatsapp: (
    <>
      <Path d="M5 19l1.2-3.6A8 8 0 1 1 9 18.6z" />
      <Path d="M9.5 9.5c.3 2 2 3.8 4 4.2l1-1.2 1.8.8" />
    </>
  ),
  messenger: (
    <>
      <Path d="M12 4c4.6 0 8 3.2 8 7.3s-3.4 7.3-8 7.3c-.9 0-1.7-.1-2.5-.3L6 20v-3.3a7 7 0 0 1-2-5.4C4 7.2 7.4 4 12 4z" />
      <Path d="M8 13l3-3 2 2 3-3" />
    </>
  ),
  instagram: (
    <>
      <Rect x="4" y="4" width="16" height="16" rx="5" />
      <Circle cx="12" cy="12" r="3.6" />
      <Circle cx="16.8" cy="7.2" r=".6" />
    </>
  ),
  email: (
    <>
      <Rect x="3" y="5" width="18" height="14" rx="2" />
      <Path d="M3.5 6.5l8.5 6.5 8.5-6.5" />
    </>
  ),
  web_form: (
    <>
      <Rect x="5" y="3" width="14" height="18" rx="2" />
      <Path d="M9 8h6M9 12h6M9 16h3" />
    </>
  ),
  today: (
    <>
      <Rect x="3" y="3" width="8" height="8" rx="1.5" />
      <Rect x="13" y="3" width="8" height="8" rx="1.5" />
      <Rect x="3" y="13" width="8" height="8" rx="1.5" />
      <Rect x="13" y="13" width="8" height="8" rx="1.5" fill="currentColor" />
    </>
  ),
  inbox: (
    <>
      <Path d="M3 13l3-8h12l3 8v6H3z" />
      <Path d="M3 13h5l1 2h6l1-2h5" />
    </>
  ),
  calendar: (
    <>
      <Rect x="3" y="5" width="18" height="16" rx="2" />
      <Path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  tune: (
    <>
      <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <Circle cx="15" cy="7" r="2" />
      <Circle cx="9" cy="17" r="2" />
    </>
  ),
  back: <Path d="M15 5l-7 7 7 7" />,
  close: <Path d="M6 6l12 12M18 6L6 18" />,
  plus: <Path d="M12 5v14M5 12h14" />,
  check: <Path d="M5 12.5l4.5 4.5L19 7.5" />,
  skip: <Path d="M7 17L17 7" />,
  car: (
    <>
      <Path d="M5 17h14l-1.5-6.5A2 2 0 0 0 15.6 9H8.4a2 2 0 0 0-1.9 1.5z" />
      <Circle cx="8" cy="18" r="1.6" />
      <Circle cx="16" cy="18" r="1.6" />
    </>
  ),
  alert: (
    <>
      <Path d="M12 4l9 16H3z" />
      <Path d="M12 10v4M12 17v.5" />
    </>
  ),
  clock: (
    <>
      <Circle cx="12" cy="12" r="8.5" />
      <Path d="M12 7.5V12l3 2" />
    </>
  ),
  left: <Path d="M15 5l-7 7 7 7" />,
  right: <Path d="M9 5l7 7-7 7" />,
  send: <Path d="M4 12l16-8-6 16-3-7z" />,
  visit: (
    <>
      <Path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <Circle cx="12" cy="10" r="2.3" />
    </>
  ),
  lock: (
    <>
      <Rect x="5" y="10.5" width="14" height="10" rx="2" />
      <Path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  sick: (
    <>
      <Path d="M9 4h6M12 4v3" />
      <Rect x="5" y="7" width="14" height="13" rx="3" />
      <Path d="M12 10.5v6M9 13.5h6" />
    </>
  ),
  /** A shop front: the business profile. */
  shop: (
    <>
      <Path d="M4 9.5L5.5 4h13L20 9.5" />
      <Path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" />
      <Path d="M5.5 11.5V20h13v-8.5M10 20v-5h4v5" />
    </>
  ),
  /** A price tag: the price list. */
  tag: (
    <>
      <Path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.4 1.4 0 0 1 0 2l-6.7 6.7a1.4 1.4 0 0 1-2 0z" />
      <Circle cx="8" cy="8" r="1.4" />
    </>
  ),
  /** An open book: what the AI knows. */
  book: (
    <>
      <Path d="M12 6.5C10 5 7.5 4.5 4 4.5v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-13c-3.5 0-6 .5-8 2z" />
      <Path d="M12 6.5v13" />
    </>
  ),
} satisfies Record<string, ReactElement>;

export type IconName = keyof typeof shapes;

export function Icon({ name, size = 22, color, strokeWidth = 1.9 }: { name: IconName; size?: number; color: string; strokeWidth?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      color={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {shapes[name]}
    </Svg>
  );
}
