import { useState, useCallback } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenContainer } from '@/components/ui';
import { ContactForm } from '@/components/contacts/ContactForm';
import { useContactsStore, useAuthStore } from '@/store';
import type { EmergencyContact } from '@/store';

export default function AddContactScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const addContact = useContactsStore((s) => s.addContact);
  const setPrimary = useContactsStore((s) => s.setPrimary);
  const contacts = useContactsStore((s) => s.contacts);
  const [loading, setLoading] = useState(false);

  const uid = user?.uid ?? null;

  const handleSubmit = useCallback(
    async (data: Omit<EmergencyContact, 'id'>) => {
      setLoading(true);
      try {
        await addContact(uid, data);

        if (data.isPrimary) {
          const latest = useContactsStore.getState().contacts;
          const added = latest[latest.length - 1];
          if (added) await setPrimary(uid, added.id);
        }

        Alert.alert('Contact Added', `${data.name} has been added to your emergency contacts.`, [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } catch {
        Alert.alert('Error', 'Could not add contact. Please try again.');
      } finally {
        setLoading(false);
      }
    },
    [uid, addContact, setPrimary, router],
  );

  return (
    <ScreenContainer>
      <ContactForm
        onSubmit={handleSubmit}
        onCancel={() => router.back()}
        loading={loading}
        submitLabel="Add Contact"
      />
    </ScreenContainer>
  );
}
