import { useState, useCallback } from 'react';
import { Alert, Text } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ScreenContainer, EmptyState } from '@/components/ui';
import { ContactForm } from '@/components/contacts/ContactForm';
import { useContactsStore, useAuthStore } from '@/store';
import type { EmergencyContact } from '@/store';

export default function EditContactScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const contacts = useContactsStore((s) => s.contacts);
  const updateContact = useContactsStore((s) => s.updateContact);
  const setPrimary = useContactsStore((s) => s.setPrimary);
  const [loading, setLoading] = useState(false);

  const uid = user?.uid ?? null;
  const contact = contacts.find((c) => c.id === id);

  const handleSubmit = useCallback(
    async (data: Omit<EmergencyContact, 'id'>) => {
      if (!id) return;
      setLoading(true);
      try {
        await updateContact(uid, id, {
          name: data.name,
          phone: data.phone,
          relation: data.relation,
        });

        if (data.isPrimary && !contact?.isPrimary) {
          await setPrimary(uid, id);
        }

        Alert.alert('Contact Updated', `${data.name} has been updated.`, [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } catch {
        Alert.alert('Error', 'Could not update contact. Please try again.');
      } finally {
        setLoading(false);
      }
    },
    [uid, id, contact, updateContact, setPrimary, router],
  );

  if (!contact) {
    return (
      <ScreenContainer>
        <EmptyState
          icon="alert-circle-outline"
          title="Contact Not Found"
          subtitle="This contact may have been deleted."
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <ContactForm
        initial={contact}
        onSubmit={handleSubmit}
        onCancel={() => router.back()}
        loading={loading}
        submitLabel="Save Changes"
      />
    </ScreenContainer>
  );
}
