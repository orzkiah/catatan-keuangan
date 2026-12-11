import { Tabs } from 'expo-router';
import { TabBar } from '@/features/shell/TabBar';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" options={{ title: 'Beranda' }} />
      <Tabs.Screen name="transactions" options={{ title: 'Transaksi' }} />
      <Tabs.Screen name="accounts" options={{ title: 'Akun' }} />
      <Tabs.Screen name="more" options={{ title: 'Lainnya' }} />
    </Tabs>
  );
}
