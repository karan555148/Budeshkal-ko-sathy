import { useState, useCallback } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, textStyles } from '@/theme';
import { useAppointmentsStore, useAuthStore } from '@/store';
import { AppointmentForm } from '@/components/appointments/AppointmentForm';
import type { Appointment } from '@/store/types';

export default function EditAppointmentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [loading, setLoading] = useState(false);

  const uid = useAuthStore((s) => s.user)?.uid ?? null;
  const getById = useAppointmentsStore((s) => s.getAppointmentById);
  const updateAppointment = useAppointmentsStore((s) => s.updateAppointment);
  const deleteAppointment = useAppointmentsStore((s) => s.deleteAppointment);

  const appointment = id ? getById(id) : undefined;

  const handleSubmit = useCallback(
    async (data: Omit<Appointment, 'id'>) => {
      if (!id) return;
      setLoading(true);
      try {
        await updateAppointment(uid, id, data);
        Alert.alert('Updated', 'Appointment has been updated.', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } catch {
        Alert.alert('Error', 'Failed to update. Changes will sync when online.');
        router.back();
      } finally {
        setLoading(false);
      }
    },
    [uid, id, updateAppointment, router],
  );

  const handleDelete = useCallback(() => {
    if (!id) return;
    Alert.alert('Delete Appointment', 'This action cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteAppointment(uid, id);
          router.back();
        },
      },
    ]);
  }, [uid, id, deleteAppointment, router]);

  if (!appointment) {
    return (
      <View style={[st.root, st.center, { paddingTop: insets.top }]}>
        <Ionicons name="alert-circle-outline" size={48} color={colors.textMuted} />
        <Text style={st.notFoundTitle}>Appointment not found</Text>
        <Text style={st.notFoundSub}>It may have been deleted.</Text>
      </View>
    );
  }

  return (
    <View style={[st.root, { paddingTop: insets.top }]}>
      <AppointmentForm
        initial={appointment}
        onSubmit={handleSubmit}
        onCancel={() => router.back()}
        loading={loading}
        submitLabel="Update Appointment"
      />
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  notFoundTitle: { ...textStyles.bodyMedium, color: colors.textSecondary, marginTop: spacing.md },
  notFoundSub: { ...textStyles.caption, color: colors.textMuted, marginTop: spacing.xs },
});
