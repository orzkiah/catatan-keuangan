// Daftar yang urutannya bisa diubah: tekan lama sebuah baris, lalu geser ke atas/bawah.
// Posisi disimpan di shared value `positions` ({ id: indeks }) milik pemanggil; baca dengan positions.get() saat menyimpan.
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

export type Positions = Record<string, number>;

export function SortableList({
  ids,
  positions,
  rowHeight,
  gap = 8,
  renderRow,
}: {
  ids: string[];
  positions: SharedValue<Positions>;
  rowHeight: number;
  gap?: number;
  renderRow: (id: string) => ReactNode;
}) {
  const step = rowHeight + gap;
  return (
    <View style={{ height: ids.length * step - gap }}>
      {ids.map((id, i) => (
        <SortableRow key={id} id={id} index={i} count={ids.length} positions={positions} step={step} height={rowHeight}>
          {renderRow(id)}
        </SortableRow>
      ))}
    </View>
  );
}

function SortableRow({
  id,
  index,
  count,
  positions,
  step,
  height,
  children,
}: {
  id: string;
  /** Posisi awal (urutan ids saat daftar dibuka) */
  index: number;
  count: number;
  positions: SharedValue<Positions>;
  step: number;
  height: number;
  children: ReactNode;
}) {
  const top = useSharedValue(index * step);
  const startTop = useSharedValue(0);
  const dragging = useSharedValue(false);

  // Baris lain bergeser saat posisinya diubah oleh baris yang sedang diseret.
  useAnimatedReaction(
    () => positions.get()[id],
    (now, before) => {
      if (now !== before && now !== undefined && !dragging.get()) top.set(withTiming(now * step, { duration: 160 }));
    },
  );

  const pan = Gesture.Pan()
    .activateAfterLongPress(200)
    .onStart(() => {
      dragging.set(true);
      startTop.set(top.get());
    })
    .onUpdate((e) => {
      const y = Math.max(-step / 2, Math.min((count - 1) * step + step / 2, startTop.get() + e.translationY));
      top.set(y);
      const from = positions.get()[id]!;
      const to = Math.max(0, Math.min(count - 1, Math.round(y / step)));
      if (to === from) return;
      const next: Positions = {};
      for (const k in positions.get()) {
        const p = positions.get()[k]!;
        next[k] = k === id ? to : from < to && p > from && p <= to ? p - 1 : from > to && p < from && p >= to ? p + 1 : p;
      }
      positions.set(next);
    })
    .onFinalize(() => {
      dragging.set(false);
      top.set(withTiming(positions.get()[id]! * step, { duration: 160 }));
    });

  const style = useAnimatedStyle(() => ({
    top: top.get(),
    zIndex: dragging.get() ? 10 : 0,
    opacity: withTiming(dragging.get() ? 0.92 : 1, { duration: 120 }),
    transform: [{ scale: withTiming(dragging.get() ? 1.03 : 1, { duration: 120 }) }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, height }, style]}>{children}</Animated.View>
    </GestureDetector>
  );
}
