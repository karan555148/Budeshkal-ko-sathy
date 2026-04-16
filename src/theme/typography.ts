import { Platform, TextStyle } from 'react-native';

const fontFamily = Platform.select({
  ios: 'System',
  android: 'Roboto',
  default: 'System',
});

/** Elderly-friendly sizes: minimum 13 px, body 16-17 px */
export const fontSize = {
  xs:    13,
  sm:    14,
  body:  16,
  md:    17,
  lg:    20,
  xl:    24,
  '2xl': 28,
  '3xl': 32,
  hero:  40,
} as const;

/**
 * Returns a scaled fontSize given a base and a multiplier (from AccessibilityContext).
 * Clamps to a reasonable range so layouts don't break.
 */
export function scaledFont(base: number, scale: number, min = 12, max = 48): number {
  return Math.round(Math.min(max, Math.max(min, base * scale)));
}

export const fontWeight = {
  regular:  '400' as TextStyle['fontWeight'],
  medium:   '500' as TextStyle['fontWeight'],
  semibold: '600' as TextStyle['fontWeight'],
  bold:     '700' as TextStyle['fontWeight'],
  heavy:    '800' as TextStyle['fontWeight'],
};

export const lineHeight = {
  tight:  1.2,
  normal: 1.45,
  relaxed: 1.65,
} as const;

/** Pre-composed text styles */
export const textStyles = {
  hero: {
    fontFamily,
    fontSize: fontSize.hero,
    fontWeight: fontWeight.heavy,
    lineHeight: fontSize.hero * lineHeight.tight,
  } as TextStyle,

  h1: {
    fontFamily,
    fontSize: fontSize['3xl'],
    fontWeight: fontWeight.bold,
    lineHeight: fontSize['3xl'] * lineHeight.tight,
  } as TextStyle,

  h2: {
    fontFamily,
    fontSize: fontSize['2xl'],
    fontWeight: fontWeight.bold,
    lineHeight: fontSize['2xl'] * lineHeight.tight,
  } as TextStyle,

  h3: {
    fontFamily,
    fontSize: fontSize.xl,
    fontWeight: fontWeight.semibold,
    lineHeight: fontSize.xl * lineHeight.tight,
  } as TextStyle,

  subtitle: {
    fontFamily,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.semibold,
    lineHeight: fontSize.lg * lineHeight.normal,
  } as TextStyle,

  body: {
    fontFamily,
    fontSize: fontSize.body,
    fontWeight: fontWeight.regular,
    lineHeight: fontSize.body * lineHeight.normal,
  } as TextStyle,

  bodyMedium: {
    fontFamily,
    fontSize: fontSize.md,
    fontWeight: fontWeight.medium,
    lineHeight: fontSize.md * lineHeight.normal,
  } as TextStyle,

  caption: {
    fontFamily,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.regular,
    lineHeight: fontSize.sm * lineHeight.normal,
  } as TextStyle,

  label: {
    fontFamily,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    lineHeight: fontSize.sm * lineHeight.normal,
    letterSpacing: 0.4,
  } as TextStyle,

  button: {
    fontFamily,
    fontSize: fontSize.body,
    fontWeight: fontWeight.bold,
    lineHeight: fontSize.body * lineHeight.tight,
    letterSpacing: 0.3,
  } as TextStyle,

  buttonSmall: {
    fontFamily,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    lineHeight: fontSize.sm * lineHeight.tight,
    letterSpacing: 0.3,
  } as TextStyle,

  tiny: {
    fontFamily,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
    lineHeight: fontSize.xs * lineHeight.normal,
  } as TextStyle,
};

export type TextStyleToken = keyof typeof textStyles;
