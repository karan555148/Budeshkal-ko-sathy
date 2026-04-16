import { Stack } from 'expo-router';
import { colors } from '@/theme';

export default function ContactsStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTintColor: colors.primary,
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: { color: colors.text, fontWeight: '600' },
        headerShadowVisible: false,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Emergency Contacts' }} />
      <Stack.Screen name="add" options={{ title: 'Add Contact' }} />
      <Stack.Screen name="edit" options={{ title: 'Edit Contact' }} />
    </Stack>
  );
}
