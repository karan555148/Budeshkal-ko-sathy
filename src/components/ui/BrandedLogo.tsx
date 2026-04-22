import { Image, View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing, shadows } from '@/theme';

/** App brand artwork (`assets/logo.png`) — use on auth headers and marketing surfaces. */
const LOGO = require('../../../assets/logo.png');

type Props = {
  /** White padded card — reads well on green / colored headers. */
  variant?: 'card' | 'plain';
  /** Total width of the image area (height scales). */
  maxWidth?: number;
  style?: StyleProp<ViewStyle>;
};

export function BrandedLogo({ variant = 'card', maxWidth = 248, style }: Props) {
  const h = Math.round(maxWidth * 0.62);
  return (
    <View style={[variant === 'card' && styles.card, { maxWidth, width: maxWidth }, style]}>
      <Image
        source={LOGO}
        style={{ width: maxWidth, height: h }}
        resizeMode="contain"
        accessibilityRole="image"
        accessibilityLabel="Budeshkal ko Sathy. Care. Connect. Stay Safe."
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    ...shadows.md,
  },
});
