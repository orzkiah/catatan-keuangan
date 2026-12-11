import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Text } from '@/components';
import { IllustrationAnalyze, IllustrationManage, IllustrationNotes, LogoMark } from '@/components/Illustrations';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

const SLIDES = [
  {
    key: 'catat',
    title: 'Catat Setiap Pengeluaran',
    body: 'Catat pemasukan dan pengeluaran dalam hitungan detik, lengkap dengan kategori, akun, dan catatan.',
    Art: IllustrationNotes,
  },
  {
    key: 'kelola',
    title: 'Kelola Uang dengan Mudah',
    body: 'Atur anggaran bulanan, pindahkan dana antar-akun, dan siapkan target tabungan tanpa repot.',
    Art: IllustrationManage,
  },
  {
    key: 'pantau',
    title: 'Pantau & Analisis',
    body: 'Lihat ke mana uangmu pergi lewat grafik dan laporan yang selalu diperbarui otomatis.',
    Art: IllustrationAnalyze,
  },
];

export default function Onboarding() {
  const { colors } = useTheme();
  const { completeOnboarding } = useAuth();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const pageWidth = Math.min(width, 520);
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList>(null);

  const onViewable = useCallback(({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
    if (viewableItems[0]?.index != null) setIndex(viewableItems[0].index);
  }, []);

  const finish = (to: '/login' | '/register') => {
    completeOnboarding();
    router.replace(to);
  };

  const next = () => {
    if (index < SLIDES.length - 1) {
      list.current?.scrollToIndex({ index: index + 1, animated: true });
      setIndex(index + 1);
    } else finish('/register');
  };

  const artSize = Math.min(pageWidth - 64, height * 0.38, 300);

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.xl }]}>
      <View style={[styles.header, { width: pageWidth }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <LogoMark size={32} />
          <Text variant="subheading">rupialog</Text>
        </View>
        <Button title="Lewati" variant="ghost" size="sm" onPress={() => finish('/login')} />
      </View>

      <FlatList
        ref={list}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.key}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        style={{ flexGrow: 0, width: pageWidth }}
        getItemLayout={(_, i) => ({ length: pageWidth, offset: pageWidth * i, index: i })}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width: pageWidth }]}>
            <item.Art size={artSize} />
            <Text variant="title" align="center" style={{ marginTop: spacing.xxl }}>
              {item.title}
            </Text>
            <Text color="textMuted" align="center" style={{ marginTop: spacing.md, maxWidth: 340 }}>
              {item.body}
            </Text>
          </View>
        )}
      />

      <View style={styles.dots} accessibilityLabel={`Halaman ${index + 1} dari ${SLIDES.length}`}>
        {SLIDES.map((s, i) => (
          <View key={s.key} style={[styles.dot, { backgroundColor: i === index ? colors.primary : colors.border, width: i === index ? 24 : 8 }]} />
        ))}
      </View>

      <View style={{ width: pageWidth, paddingHorizontal: spacing.xxl, gap: spacing.md }}>
        <Button title={index === SLIDES.length - 1 ? 'Mulai Sekarang' : 'Lanjut'} size="lg" fullWidth onPress={next} testID="onboarding-next" />
        <Button title="Sudah punya akun? Masuk" variant="ghost" fullWidth onPress={() => finish('/login')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'space-between' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.xxl },
  slide: { alignItems: 'center', paddingHorizontal: spacing.xxl },
  dots: { flexDirection: 'row', gap: 6, marginVertical: spacing.lg },
  dot: { height: 8, borderRadius: 4 },
});
