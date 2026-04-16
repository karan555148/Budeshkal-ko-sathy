import { Stack } from 'expo-router';
import { colors } from '@/theme';

export default function HealthStackLayout() {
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
      <Stack.Screen name="vitals" options={{ title: 'Record Vitals' }} />
      <Stack.Screen name="bills" options={{ title: 'Hospital Bills' }} />
      <Stack.Screen name="history" options={{ title: 'Dose History' }} />
    </Stack>
  );
}
