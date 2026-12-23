import { Tabs } from 'expo-router';
import { useColorScheme } from 'react-native';

import { Icon, type IconName } from '@/shared/components/ui/icon';
import { colors } from '@/shared/utils/theme';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'devices', title: 'Devices', icon: 'devices' },
  { name: 'alerts', title: 'Alerts', icon: 'alerts' },
  { name: 'account', title: 'Account', icon: 'more' },
];

export default function TabLayout() {
  const isDark = useColorScheme() === 'dark';

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: isDark ? colors.brand : colors.brandDark,
        tabBarInactiveTintColor: isDark ? colors.mutedDark : colors.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: isDark ? colors.cardDark : colors.card,
          borderTopWidth: 0,
          elevation: 0,
        },
        sceneStyle: { backgroundColor: isDark ? colors.backgroundDark : colors.mist },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color }) => <Icon color={String(color)} name={tab.icon} size={23} />,
          }}
        />
      ))}
    </Tabs>
  );
}
