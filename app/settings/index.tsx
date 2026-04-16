import { View, Text, StyleSheet, Switch } from 'react-native';
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer, AppCard, SectionHeader } from '@/components/ui';
import { colors, spacing, textStyles, radius } from '@/theme';

function SettingsToggle({ icon, title, sub, value, onChange, color = colors.primary }: any) {
  return (
    <AppCard>
      <View style={styles.settingRow}>
        <View style={[styles.settingIcon, { backgroundColor: color + '15' }]}>
          <Ionicons name={icon} size={20} color={color} />
        </View>
        <View style={styles.settingInfo}>
          <Text style={styles.settingTitle}>{title}</Text>
          {sub && <Text style={styles.settingSub}>{sub}</Text>}
        </View>
        <Switch
          value={value}
          onValueChange={onChange}
          trackColor={{ false: colors.border, true: colors.primarySoft }}
          thumbColor={value ? colors.primary : colors.surface}
        />
      </View>
    </AppCard>
  );
}

export default function SettingsScreen() {
  const [voiceReminder, setVoiceReminder] = useState(true);
  const [vibration, setVibration] = useState(true);
  const [locationSharing, setLocationSharing] = useState(true);
  const [autoCall, setAutoCall] = useState(true);

  return (
    <ScreenContainer scroll>
      <SectionHeader title="Notifications" />
      <SettingsToggle icon="volume-high" title="Voice Reminders" sub="Audible alerts in Nepali" value={voiceReminder} onChange={setVoiceReminder} color={colors.accent} />
      <SettingsToggle icon="phone-portrait" title="Vibration" sub="Haptic feedback for reminders" value={vibration} onChange={setVibration} />

      <SectionHeader title="Safety" />
      <SettingsToggle icon="location" title="Location Sharing" sub="Share location with family" value={locationSharing} onChange={setLocationSharing} color={colors.success} />
      <SettingsToggle icon="call" title="Auto-Call on SOS" sub="Automatically call primary contact" value={autoCall} onChange={setAutoCall} color={colors.sos} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  settingIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  settingInfo: { flex: 1 },
  settingTitle: { ...textStyles.bodyMedium, color: colors.text },
  settingSub: { ...textStyles.caption, color: colors.textMuted },
});
