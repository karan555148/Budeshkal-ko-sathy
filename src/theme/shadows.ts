import { Platform, ViewStyle } from 'react-native';

function shadow(
  elevation: number,
  shadowColor = '#1B2E22',
  opacity = 0.08,
): ViewStyle {
  if (Platform.OS === 'android') {
    return { elevation };
  }
  return {
    shadowColor,
    shadowOffset: { width: 0, height: elevation / 2 },
    shadowOpacity: opacity,
    shadowRadius: elevation,
  };
}

export const shadows = {
  none: {} as ViewStyle,
  sm:   shadow(2),
  md:   shadow(4),
  lg:   shadow(8),
  xl:   shadow(12, '#1B2E22', 0.12),
  card: shadow(3, '#1B2E22', 0.06),
  button: shadow(4, '#2E7D52', 0.18),
  sos: shadow(10, '#D32F2F', 0.35),
} as const;

export type ShadowToken = keyof typeof shadows;
