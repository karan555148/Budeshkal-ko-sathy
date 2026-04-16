import { Stack } from 'expo-router';
import { colors } from '@/theme';

export default function MedicineStackLayout() {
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
      <Stack.Screen name="add" options={{ title: 'Add Medicine' }} />
      <Stack.Screen name="[id]" options={{ title: 'Medicine Details' }} />
    </Stack>
  );
}
