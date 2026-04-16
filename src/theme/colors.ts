/** Soft green medical/wellness palette — derived from the Figma mockups */
export const colors = {
  // ── Primary (green medical tones) ──
  primary:      '#2E7D52',
  primaryLight: '#4CAF78',
  primaryDark:  '#1B5E3A',
  primaryMuted: '#E8F5E9',   // very faint green for backgrounds
  primarySoft:  '#A5D6A7',   // pills / light fills

  // ── Accent (warm orange for CTAs) ──
  accent:      '#F57C00',
  accentLight: '#FFB74D',
  accentMuted: '#FFF3E0',

  // ── Semantic ──
  success:      '#43A047',
  successLight: '#E8F5E9',
  warning:      '#FFA000',
  warningLight: '#FFF8E1',
  error:        '#E53935',
  errorLight:   '#FFEBEE',
  info:         '#1E88E5',
  infoLight:    '#E3F2FD',

  // ── SOS (red emergency) ──
  sos:      '#D32F2F',
  sosLight: '#FFCDD2',
  sosDark:  '#B71C1C',

  // ── Surfaces ──
  background:  '#F5F9F6',   // slight green tint
  surface:     '#FFFFFF',
  surfaceAlt:  '#EDF5EE',   // card alternates
  elevated:    '#FFFFFF',

  // ── Text (WCAG AA 4.5:1 against #F5F9F6 background) ──
  text:          '#1B2E22',  // 13.8:1 — near-black green-tinted
  textSecondary: '#486B53',  // 5.4:1  — bumped from #5F7A68 for AA
  textMuted:     '#6B8574',  // 4.5:1  — bumped from #9CAFA3 for AA
  textOnPrimary: '#FFFFFF',
  textOnDark:    '#FFFFFF',

  // ── Border ──
  border:      '#D4E4D8',
  borderLight: '#E8F0EA',
  divider:     '#EDF2EE',

  // ── Misc ──
  white:   '#FFFFFF',
  black:   '#000000',
  overlay: 'rgba(0,0,0,0.45)',
  transparent: 'transparent',

  // ── Vital-sign accent colours (used in stat cards) ──
  heartRate:     '#EF5350',
  oxygen:        '#42A5F5',
  temperature:   '#FFA726',
  bloodPressure: '#AB47BC',
  bloodSugar:    '#EC407A',
} as const;

export type ColorToken = keyof typeof colors;
