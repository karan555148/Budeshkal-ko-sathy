/** 4-point grid spacing scale */
export const spacing = {
  xxs: 2,
  xs:  4,
  sm:  8,
  md:  12,
  lg:  16,
  xl:  20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
  '5xl': 48,
  '6xl': 64,
} as const;

export type SpacingToken = keyof typeof spacing;

/** Consistent screen padding */
export const layout = {
  screenPaddingH: spacing['2xl'],
  screenPaddingTop: spacing.lg,
  screenPaddingBottom: spacing['5xl'],
  cardPadding: spacing.lg,
  sectionGap: spacing['2xl'],
  itemGap: spacing.md,
  tabBarHeight: 72,
} as const;
