// Gerak berulang kecil (melayang, berdenyut, berputar) untuk dekorasi. Mati otomatis bila pengguna memilih kurangi gerakan.
import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

type Kind = 'float' | 'pulse' | 'spin' | 'bounce' | 'ripple';

/** Bungkus elemen dengan gerak berulang. `delay` (ms) untuk menggeser fase antar-elemen. */
export function Loop({ kind, children, style, duration = 2400, delay = 0, distance = 8 }: { kind: Kind; children?: ReactNode; style?: StyleProp<ViewStyle>; duration?: number; delay?: number; distance?: number }) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    const ease = Easing.inOut(Easing.quad);
    const anim =
      kind === 'spin' || kind === 'ripple'
        ? withRepeat(withTiming(1, { duration, easing: kind === 'spin' ? Easing.linear : Easing.out(Easing.quad) }), -1, false)
        : withRepeat(withSequence(withTiming(1, { duration: duration / 2, easing: ease }), withTiming(0, { duration: duration / 2, easing: ease })), -1, false);
    t.value = withDelay(delay, anim);
  }, [kind, duration, delay, reduced, t]);

  const a = useAnimatedStyle(() => {
    switch (kind) {
      case 'float':
        return { transform: [{ translateY: -distance * t.value }] };
      case 'pulse':
        return { transform: [{ scale: 1 + 0.06 * t.value }] };
      case 'spin':
        return { transform: [{ rotate: `${360 * t.value}deg` }] };
      case 'bounce':
        return { transform: [{ translateY: -distance * t.value }], opacity: 0.5 + 0.5 * t.value };
      case 'ripple':
        return { transform: [{ scale: 1 + 0.9 * t.value }], opacity: 0.5 * (1 - t.value) };
    }
  });
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}
