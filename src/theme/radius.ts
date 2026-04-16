/** Border radius tokens — generous rounding for friendly feel */
export const radius = {
  xs:   4,
  sm:   8,
  md:   12,
  lg:   16,
  xl:   20,
  '2xl': 24,
  '3xl': 28,
  full: 999,
} as const;

export type RadiusToken = keyof typeof radius;
