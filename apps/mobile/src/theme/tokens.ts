/**
 * Visual language (approved prototype, 9 Dec 2026): a tiler's phone.
 * Mortar ground, chalk-white tiles set in grout lines, cobalt for "AI / you act",
 * chalk-line orange for "needs you". Lists and weeks are laid out like tiles in grout.
 */
export interface Palette {
  ground: string;
  tile: string;
  tile2: string;
  grout: string;
  ink: string;
  muted: string;
  cobalt: string;
  cobaltInk: string;
  cobaltSoft: string;
  chalk: string;
  chalkInk: string;
  chalkSoft: string;
  scrim: string;
  /** Desk behind the phone column on wide web screens. */
  desk: string;
}

export const light: Palette = {
  ground: '#E8E6E0',
  tile: '#FBFAF7',
  tile2: '#F1EFE9',
  grout: '#D6D2C8',
  ink: '#171A1E',
  muted: '#5D636B',
  cobalt: '#1E3FC0',
  cobaltInk: '#FFFFFF',
  cobaltSoft: '#E1E6FA',
  chalk: '#C9450F',
  chalkInk: '#FFFFFF',
  chalkSoft: '#FBE6DB',
  scrim: 'rgba(10,12,16,0.42)',
  desk: '#CFCBC2',
};

export const dark: Palette = {
  ground: '#111418',
  tile: '#1A1E24',
  tile2: '#22272E',
  grout: '#2C323A',
  ink: '#ECEDEF',
  muted: '#9EA6B0',
  cobalt: '#91A7FF',
  cobaltInk: '#0C1330',
  cobaltSoft: '#1C2650',
  chalk: '#FF8D5C',
  chalkInk: '#2A0F02',
  chalkSoft: '#3A2118',
  scrim: 'rgba(0,0,0,0.55)',
  desk: '#07090B',
};

/**
 * Geologica only. Headings use the sharp-cornered cut (SHRP 100), body text stays soft.
 * React Native cannot set variable axes, so each cut is a separate static file.
 */
export const fonts = {
  regular: 'Geologica-Regular',
  medium: 'Geologica-Medium',
  semibold: 'Geologica-SemiBold',
  bold: 'Geologica-Bold',
  displaySemibold: 'GeologicaSharp-SemiBold',
  displayBold: 'GeologicaSharp-Bold',
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  sheet: 26,
} as const;

/** Horizontal page padding. */
export const GUTTER = 20;

/** Minimum touch target: the app must work for a tiler wearing gloves (doc, section 0). */
export const HIT = 48;
