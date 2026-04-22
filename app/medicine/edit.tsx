import { useState, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, textStyles } from '@/theme';
import { useAuthStore, useMedicineStore } from '@/store';
import { MedicineFormScreen } from '@/components/medicine/MedicineFormScreen';
import type { Medicine } from '@/store/types';

export default function EditMedicineScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deleteInFlight = useRef(false);

  const uid = useAuthStore((s) => s.user?.uid ?? null);
  const med = useMedicineStore((s) => s.medicines.find((m) => m.id === id));
  const updateMedicine = useMedicineStore((s) => s.updateMedicine);
  const deleteMedicine = useMedicineStore((s) => s.deleteMedicine);
  const hydrate = useMedicineStore((s) => s.hydrate);

  const handleSubmit = useCallback(
    async (payload: Omit<Medicine, 'id'>) => {
      if (!id) return;
      setSubmitting(true);
      try {
        await updateMedicine(uid, id, payload);
        await hydrate(uid);
        Alert.alert('Medicine Updated', `${payload.name} has been saved successfully.`, [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } catch (err: unknown) {
        let msg = 'Failed to update medicine. Please try again.';
        if (err instanceof Error) msg = err.message;
        Alert.alert('Error', msg);
      } finally {
        setSubmitting(false);
      }
    },
    [uid, id, updateMedicine, hydrate, router],
  );

  const runDelete = useCallback(async () => {
    if (!id || deleteInFlight.current) return;
    deleteInFlight.current = true;
    setDeleting(true);
    try {
      await deleteMedicine(uid, id);
      await hydrate(uid);
      Alert.alert('Deleted', 'The medicine was removed.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not delete the medicine.';
      Alert.alert('Error', msg);
    } finally {
      deleteInFlight.current = false;
      setDeleting(false);
    }
  }, [uid, id, deleteMedicine, hydrate, router]);

  const handleDeletePress = useCallback(() => {
    if (deleting || submitting) return;
    Alert.alert('Delete Medicine', 'Are you sure you want to delete this medicine?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void runDelete() },
    ]);
  }, [deleting, submitting, runDelete]);

  if (!med) {
    return (
      <View style={[st.root, st.center, { paddingTop: insets.top }]}>
        <Ionicons name="alert-circle-outline" size={48} color={colors.textMuted} />
        <Text style={st.notFoundTitle}>Medicine not found</Text>
        <Text style={st.notFoundSub}>It may have been deleted.</Text>
      </View>
    );
  }

  return (
    <View style={[st.root, { paddingTop: insets.top }]}>
      <MedicineFormScreen
        key={id}
        mode="edit"
        initialMedicine={med}
        submitting={submitting}
        deleteLoading={deleting}
        onSubmit={handleSubmit}
        onCancel={() => router.back()}
        onDeletePress={handleDeletePress}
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
