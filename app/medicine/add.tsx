import { useState, useCallback } from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/theme';
import { useAuthStore, useMedicineStore } from '@/store';
import { MedicineFormScreen } from '@/components/medicine/MedicineFormScreen';
import type { Medicine } from '@/store/types';

export default function AddMedicineScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [submitting, setSubmitting] = useState(false);

  const uid = useAuthStore((s) => s.user?.uid ?? null);
  const addMedicine = useMedicineStore((s) => s.addMedicine);
  const hydrate = useMedicineStore((s) => s.hydrate);

  const handleSubmit = useCallback(
    async (payload: Omit<Medicine, 'id'>) => {
      setSubmitting(true);
      try {
        await addMedicine(uid, payload);
        await hydrate(uid);
        Alert.alert('Medicine Added', `${payload.name} has been saved successfully.`, [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } catch (err: unknown) {
        let msg = 'Failed to save medicine. Please try again.';
        if (err instanceof Error) msg = err.message;
        Alert.alert('Error', msg);
      } finally {
        setSubmitting(false);
      }
    },
    [uid, addMedicine, hydrate, router],
  );

  return (
    <View style={[st.root, { paddingTop: insets.top }]}>
      <MedicineFormScreen
        mode="add"
        submitting={submitting}
        onSubmit={handleSubmit}
        onCancel={() => router.back()}
      />
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
});
