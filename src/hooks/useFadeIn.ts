import { useRef, useEffect } from 'react';
import { Animated, ViewStyle } from 'react-native';

interface FadeInOptions {
  duration?: number;
  delay?: number;
  translateY?: number;
  /** If false, animation won't run until `trigger` becomes true. */
  trigger?: boolean;
}

/**
 * Shared fade-in + optional slide-up animation.
 * Returns an animated style object to spread on an `Animated.View`.
 *
 * Usage:
 *   const animStyle = useFadeIn({ translateY: 30 });
 *   <Animated.View style={animStyle}> ... </Animated.View>
 */
export function useFadeIn({
  duration = 400,
  delay = 0,
  translateY = 0,
  trigger = true,
}: FadeInOptions = {}): Animated.WithAnimatedObject<ViewStyle> {
  const opacity = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(translateY)).current;

  useEffect(() => {
    if (!trigger) return;

    const anims: Animated.CompositeAnimation[] = [
      Animated.timing(opacity, {
        toValue: 1,
        duration,
        delay,
        useNativeDriver: true,
      }),
    ];
    if (translateY !== 0) {
      anims.push(
        Animated.timing(slide, {
          toValue: 0,
          duration,
          delay,
          useNativeDriver: true,
        }),
      );
    }
    Animated.parallel(anims).start();
  }, [trigger]);

  return translateY !== 0
    ? { opacity, transform: [{ translateY: slide }] }
    : { opacity };
}
