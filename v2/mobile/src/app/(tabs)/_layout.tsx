import { Tabs } from 'expo-router';

import { Icon, type IconName } from '@/shared/components/ui/icon';
import { colors } from '@/shared/utils/theme';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'devices', title: 'Devices', icon: 'devices' },
  { name: 'alerts', title: 'Alerts', icon: 'alerts' },
  { name: 'account', title: 'Account', icon: 'more' },
];

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brandDark,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopWidth: 0,
          elevation: 0,
        },
        sceneStyle: { backgroundColor: colors.mist },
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
