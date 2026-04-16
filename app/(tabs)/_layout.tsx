import { Tabs } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors, textStyles, spacing, radius, shadows, layout } from '@/theme';

type TabIcon = keyof typeof Ionicons.glyphMap;

interface TabDef {
  name: string;
  titleKey: 'home' | 'medicine' | 'sos' | 'health' | 'profile';
  icon: TabIcon;
  iconFocused: TabIcon;
}

const TAB_ITEMS: TabDef[] = [
  { name: 'index',    titleKey: 'home',     icon: 'home-outline',    iconFocused: 'home' },
  { name: 'medicine', titleKey: 'medicine', icon: 'medical-outline', iconFocused: 'medical' },
  { name: 'sos',      titleKey: 'sos',      icon: 'warning-outline', iconFocused: 'warning' },
  { name: 'health',   titleKey: 'health',   icon: 'heart-outline',   iconFocused: 'heart' },
  { name: 'profile',  titleKey: 'profile',  icon: 'person-outline',  iconFocused: 'person' },
];

export default function TabsLayout() {
  const { t } = useTranslation();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: styles.tabLabel,
        tabBarStyle: styles.tabBar,
        tabBarItemStyle: styles.tabItem,
      }}
    >
      {TAB_ITEMS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(`tabs.${tab.titleKey}`),
            tabBarIcon: ({ focused, color }) => {
              if (tab.name === 'sos') {
                return (
                  <View style={[styles.sosCircle, focused && styles.sosCircleFocused]}>
                    <Ionicons name={focused ? tab.iconFocused : tab.icon} size={26} color={focused ? colors.white : colors.sos} />
                  </View>
                );
              }
              return (
                <Ionicons name={focused ? tab.iconFocused : tab.icon} size={24} color={color} />
              );
            },
            ...(tab.name === 'sos' && {
              tabBarLabel: 'SOS',
              tabBarActiveTintColor: colors.sos,
            }),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.borderLight,
    borderTopWidth: 1,
    height: layout.tabBarHeight,
    paddingBottom: Platform.OS === 'ios' ? spacing.sm : spacing.md,
    paddingTop: spacing.sm,
    ...shadows.md,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  tabItem: {
    paddingTop: 4,
  },
  sosCircle: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.sosLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -12,
    ...shadows.sm,
  },
  sosCircleFocused: {
    backgroundColor: colors.sos,
    ...shadows.sos,
  },
});
