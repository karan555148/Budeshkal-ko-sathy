import { Tabs } from 'expo-router';
import { Platform, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, textStyles, spacing, shadows, layout } from '@/theme';
import { useFamilyStore } from '@/store/useFamilyStore';
import { useFamilyLogout } from '@/hooks/useFamilyLogout';

type TabIcon = keyof typeof Ionicons.glyphMap;

interface TabDef {
  name: string;
  title: string;
  icon: TabIcon;
  iconFocused: TabIcon;
}

const TAB_ITEMS: TabDef[] = [
  { name: 'index',     title: 'Dashboard',  icon: 'grid-outline',       iconFocused: 'grid' },
  { name: 'medicines', title: 'Medicines',  icon: 'medical-outline',    iconFocused: 'medical' },
  { name: 'vitals',    title: 'Vitals',     icon: 'heart-outline',      iconFocused: 'heart' },
  { name: 'alerts',    title: 'Alerts',     icon: 'notifications-outline', iconFocused: 'notifications' },
  { name: 'location',  title: 'Location',   icon: 'location-outline',   iconFocused: 'location' },
];

export default function FamilyTabsLayout() {
  const connections = useFamilyStore((s) => s.connections);
  const unlinked = connections.length === 0;
  const { logout, isLoggingOut } = useFamilyLogout();

  return (
    <Tabs
      screenOptions={{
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
            title: tab.title,
            headerShown: unlinked && tab.name !== 'index',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: '600', color: colors.text },
            headerRight:
              unlinked && tab.name !== 'index'
                ? () => (
                    <TouchableOpacity
                      onPress={logout}
                      disabled={isLoggingOut}
                      style={styles.headerLogout}
                      accessibilityRole="button"
                      accessibilityLabel="Log out"
                    >
                      <Text style={styles.headerLogoutText}>
                        {isLoggingOut ? '…' : 'Log out'}
                      </Text>
                    </TouchableOpacity>
                  )
                : undefined,
            tabBarIcon: ({ focused, color }) => (
              <Ionicons
                name={focused ? tab.iconFocused : tab.icon}
                size={24}
                color={color}
              />
            ),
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
  headerLogout: {
    marginRight: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    minWidth: 64,
    alignItems: 'flex-end',
  },
  headerLogoutText: {
    ...textStyles.label,
    color: colors.primary,
    fontWeight: '700',
  },
});
