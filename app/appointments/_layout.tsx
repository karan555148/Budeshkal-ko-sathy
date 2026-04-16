import { Stack } from 'expo-router';
import { colors } from '@/theme';

export default function AppointmentsStackLayout() {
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
      <Stack.Screen name="index" options={{ title: 'Appointments', headerShown: false }} />
      <Stack.Screen name="add" options={{ title: 'Book Appointment' }} />
      <Stack.Screen name="edit" options={{ title: 'Edit Appointment' }} />
    </Stack>
  );
}
