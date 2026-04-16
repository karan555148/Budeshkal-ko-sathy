import { useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ScreenContainer,
  AppCard,
  AvatarBadge,
  AppButton,
  EmptyState,
} from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows } from '@/theme';
import { useContactsStore, useAuthStore } from '@/store';
import type { EmergencyContact } from '@/store';

export default function ContactsListScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const contacts = useContactsStore((s) => s.contacts);
  const isLoading = useContactsStore((s) => s.isLoading);
  const removeContact = useContactsStore((s) => s.removeContact);
  const setPrimary = useContactsStore((s) => s.setPrimary);

  const uid = user?.uid ?? null;

  const handleCall = useCallback((phone: string) => {
    const cleaned = phone.replace(/\s/g, '');
    Linking.openURL(`tel:${cleaned}`).catch(() => {
      Alert.alert('Error', 'Could not open the dialler.');
    });
  }, []);

  const handleDelete = useCallback((contact: EmergencyContact) => {
    Alert.alert(
      'Delete Contact',
      `Remove ${contact.name} from emergency contacts?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => removeContact(uid, contact.id),
        },
      ],
    );
  }, [uid, removeContact]);

  const handleSetPrimary = useCallback((contact: EmergencyContact) => {
    if (contact.isPrimary) return;
    Alert.alert(
      'Set Primary',
      `Make ${contact.name} your primary emergency contact?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Confirm', onPress: () => setPrimary(uid, contact.id) },
      ],
    );
  }, [uid, setPrimary]);

  const handleEdit = useCallback((id: string) => {
    router.push({ pathname: '/contacts/edit', params: { id } });
  }, [router]);

  if (isLoading) {
    return (
      <ScreenContainer>
        <View style={st.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer scroll>
      {/* Header */}
      <Text style={st.heading}>Emergency Contacts</Text>
      <Text style={st.sub}>
        These contacts will be notified during SOS alerts
      </Text>

      {/* Empty state */}
      {contacts.length === 0 && (
        <EmptyState
          icon="people-outline"
          title="No Emergency Contacts"
          subtitle="Add your family members, friends, or doctors so they can be reached instantly during emergencies."
        />
      )}

      {/* Contact list */}
      {contacts.map((c) => (
        <AppCard
          key={c.id}
          shadow="md"
          style={c.isPrimary ? st.primaryCard : undefined}
          accent={c.isPrimary ? colors.primary : undefined}
        >
          {c.isPrimary && (
            <View style={st.primaryBadge}>
              <Ionicons name="star" size={10} color={colors.white} />
              <Text style={st.primaryBadgeText}>PRIMARY</Text>
            </View>
          )}

          <View style={st.contactRow}>
            <AvatarBadge name={c.name} size={50} online={c.online} />
            <View style={st.contactInfo}>
              <Text style={st.name}>{c.name}</Text>
              <Text style={st.relation}>{c.relation}</Text>
              <View style={st.phoneRow}>
                <Ionicons name="call-outline" size={12} color={colors.textMuted} />
                <Text style={st.phone}>{c.phone}</Text>
              </View>
            </View>
          </View>

          {/* Action row */}
          <View style={st.actionRow}>
            <TouchableOpacity
              style={[st.actionBtn, { backgroundColor: colors.successLight }]}
              onPress={() => handleCall(c.phone)}
              activeOpacity={0.7}
            >
              <Ionicons name="call" size={16} color={colors.success} />
              <Text style={[st.actionBtnText, { color: colors.success }]}>Call</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[st.actionBtn, { backgroundColor: colors.infoLight }]}
              onPress={() => handleEdit(c.id)}
              activeOpacity={0.7}
            >
              <Ionicons name="create-outline" size={16} color={colors.info} />
              <Text style={[st.actionBtnText, { color: colors.info }]}>Edit</Text>
            </TouchableOpacity>

            {!c.isPrimary && (
              <TouchableOpacity
                style={[st.actionBtn, { backgroundColor: colors.primaryMuted }]}
                onPress={() => handleSetPrimary(c)}
                activeOpacity={0.7}
              >
                <Ionicons name="star-outline" size={16} color={colors.primary} />
                <Text style={[st.actionBtnText, { color: colors.primary }]}>Primary</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[st.actionBtn, { backgroundColor: colors.errorLight }]}
              onPress={() => handleDelete(c)}
              activeOpacity={0.7}
            >
              <Ionicons name="trash-outline" size={16} color={colors.error} />
              <Text style={[st.actionBtnText, { color: colors.error }]}>Delete</Text>
            </TouchableOpacity>
          </View>
        </AppCard>
      ))}

      {/* Add button */}
      <AppButton
        title="+ Add Emergency Contact"
        variant="outline"
        size="lg"
        onPress={() => router.push('/contacts/add')}
        style={st.addBtn}
      />

      {/* Info note */}
      <View style={st.infoNote}>
        <Ionicons name="information-circle-outline" size={16} color={colors.primary} />
        <Text style={st.infoNoteText}>
          Your primary contact will be the first person called during an SOS emergency trigger.
        </Text>
      </View>
    </ScreenContainer>
  );
}

const st = StyleSheet.create({
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 100 },

  heading: { ...textStyles.h2, color: colors.text, marginBottom: spacing.xs },
  sub: { ...textStyles.body, color: colors.textSecondary, marginBottom: spacing['2xl'] },

  primaryCard: { borderWidth: 1.5, borderColor: colors.primary },
  primaryBadge: {
    position: 'absolute', top: spacing.sm, right: spacing.sm,
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm, paddingVertical: 2,
    borderRadius: radius.full, zIndex: 1,
  },
  primaryBadgeText: { ...textStyles.tiny, color: colors.white, fontWeight: '800', letterSpacing: 0.5 },

  contactRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  contactInfo: { flex: 1 },
  name: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  relation: { ...textStyles.caption, color: colors.primary, fontWeight: '600' },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 2 },
  phone: { ...textStyles.tiny, color: colors.textMuted },

  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: spacing.md,
    flexWrap: 'wrap',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
  },
  actionBtnText: { ...textStyles.tiny, fontWeight: '700' },

  addBtn: { marginTop: spacing.lg },

  infoNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  infoNoteText: {
    ...textStyles.caption,
    color: colors.textSecondary,
    flex: 1,
    lineHeight: 20,
  },
});
