import { StyleSheet, View } from 'react-native';
import { LogoMark } from '@/components/Illustrations';
import { Loop } from '@/components/Motion';

/** Layar muat saat sesi diperiksa (server bisa lambat bangun): logo berdenyut, cincin memancar, tiga titik kuning memantul.
 *  Tanpa teks karena font mungkin belum siap; warnanya sama dengan splash bawaan (#004aad). */
export function LoadingScreen() {
  return (
    <View style={styles.root} accessibilityRole="progressbar" accessibilityLabel="Memuat Rupialog">
      <View style={styles.center}>
        <Loop kind="ripple" duration={2000} style={styles.ring} />
        <Loop kind="ripple" duration={2000} delay={1000} style={styles.ring} />
        <Loop kind="pulse" duration={1600} style={styles.logo}>
          <LogoMark size={60} />
        </Loop>
      </View>
      <View style={styles.dots}>
        {[0, 1, 2].map((i) => (
          <Loop key={i} kind="bounce" duration={900} delay={i * 150} distance={8} style={styles.dot} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#004aad', alignItems: 'center', justifyContent: 'center', gap: 56 },
  center: { width: 104, height: 104, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 104, height: 104, borderRadius: 52, borderWidth: 2, borderColor: '#ffffff' },
  logo: { width: 104, height: 104, borderRadius: 52, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 10, height: 20, alignItems: 'flex-end' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#ffbd59' },
});
