/**
 * Design tokens for the app. Kept in one place so screens stay free of
 * hard-coded colours and spacing.
 */
export const colors = {
  background: '#F4F6F8',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF1F5',
  border: '#DCE1E7',
  borderStrong: '#C3CBD4',

  text: '#141A21',
  textMuted: '#5C6874',
  textFaint: '#8A959F',

  primary: '#1B5E9B',
  primaryDark: '#144A7B',
  primarySoft: '#E4EEF7',

  success: '#1B7A4B',
  successSoft: '#E1F2E8',
  warning: '#9A6100',
  warningSoft: '#FBEFD9',
  danger: '#B3261E',
  dangerSoft: '#FBE6E4',

  overlay: 'rgba(15, 22, 30, 0.35)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999,
} as const;

export const typography = {
  title: {fontSize: 20, fontWeight: '700' as const},
  heading: {fontSize: 16, fontWeight: '700' as const},
  body: {fontSize: 15, fontWeight: '400' as const},
  bodyStrong: {fontSize: 15, fontWeight: '600' as const},
  label: {fontSize: 13, fontWeight: '600' as const},
  caption: {fontSize: 12, fontWeight: '400' as const},
} as const;
