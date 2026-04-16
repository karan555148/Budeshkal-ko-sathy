import { useState, useCallback } from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/theme';
import { useAppointmentsStore, useAuthStore } from '@/store';
import { AppointmentForm } from '@/components/appointments/AppointmentForm';
import type { Appointment } from '@/store/types';

export default function AddAppointmentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);

  const uid = useAuthStore((s) => s.user)?.uid ?? null;
  const addAppointment = useAppointmentsStore((s) => s.addAppointment);

  const handleSubmit = useCallback(
    async (data: Omit<Appointment, 'id'>) => {
      setLoading(true);
      try {
        await addAppointment(uid, data);
        Alert.alert('Appointment Booked', `${data.doctor} on ${data.date} at ${data.time}`, [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } catch {
        Alert.alert('Error', 'Failed to save appointment. It will sync when you are back online.');
        router.back();
      } finally {
        setLoading(false);
      }
    },
    [uid, addAppointment, router],
  );

  return (
    <View style={[st.root, { paddingTop: insets.top }]}>
      <AppointmentForm
        onSubmit={handleSubmit}
        onCancel={() => router.back()}
        loading={loading}
        submitLabel="Book Appointment"
      />
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
});
