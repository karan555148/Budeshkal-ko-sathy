import { Stack } from 'expo-router';
import { colors } from '@/theme';

export default function LinkElderlyLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text, fontWeight: '600' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Link Elderly Account', headerBackTitle: 'Back' }} />
    </Stack>
  );
}
