import { Tabs } from 'expo-router/js-tabs';
import { View, type ColorValue } from 'react-native';

import { Avatar, Ionicons, type IconName } from '@/components/ui';
import { useColors, useIsWide } from '@/hooks/use-colors';
import { PRACTICE_NAME } from '@/lib/config';
import { useBadges } from '@/lib/selectors';
import { useMe } from '@/lib/store';

const icon =
  (name: IconName, active: IconName) =>
  ({ color, focused, size }: { color: ColorValue; focused: boolean; size: number }) => (
    <Ionicons name={focused ? active : name} color={color as string} size={size} />
  );

export default function TabLayout() {
  const c = useColors();
  const wide = useIsWide();
  const badges = useBadges();
  const me = useMe();
  const badge = (n: number) => (n > 0 ? n : undefined);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.textSecondary,
        tabBarStyle: { backgroundColor: c.card, borderColor: c.border, ...(wide ? { width: 240, paddingTop: 12 } : {}) },
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarVariant: wide ? 'material' : 'uikit',
        tabBarLabelPosition: wide ? 'beside-icon' : 'below-icon',
        tabBarLabelStyle: { fontWeight: '600', ...(wide ? { fontSize: 15 } : {}) },
        tabBarBadgeStyle: { backgroundColor: c.danger, fontSize: 11 },
        headerStyle: { backgroundColor: c.card },
        headerShadowVisible: false,
        headerTitleStyle: { color: c.text, fontWeight: '800', fontSize: 20 },
        sceneStyle: { backgroundColor: c.background },
        headerRight: () => (
          <View style={{ marginRight: 16 }}>
            <Avatar name={me.name} color={me.color} size={30} />
          </View>
        ),
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Start',
          headerTitle: wide ? 'Übersicht' : PRACTICE_NAME,
          tabBarIcon: icon('home-outline', 'home'),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{ title: 'Chat', tabBarIcon: icon('chatbubbles-outline', 'chatbubbles'), tabBarBadge: badge(badges.chat) }}
      />
      <Tabs.Screen
        name="news"
        options={{ title: 'Pinnwand', tabBarIcon: icon('megaphone-outline', 'megaphone'), tabBarBadge: badge(badges.news) }}
      />
      <Tabs.Screen
        name="tasks"
        options={{
          title: 'Aufgaben',
          tabBarIcon: icon('checkbox-outline', 'checkbox'),
          tabBarBadge: badge(badges.tasks),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{ title: 'Mehr', tabBarIcon: icon('grid-outline', 'grid'), tabBarBadge: badge(badges.more) }}
      />
    </Tabs>
  );
}

