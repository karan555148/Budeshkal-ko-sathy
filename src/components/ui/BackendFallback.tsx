import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, textStyles, radius } from '@/theme';
import * as Updates from 'expo-updates';

export function BackendFallback() {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  
  const isUrlLoaded = Boolean(url && url.length > 10);
  const isKeyLoaded = Boolean(anonKey && anonKey.length > 20);

  const handleRetry = async () => {
    try {
      await Updates.reloadAsync();
    } catch {
      Alert.alert(
        'Restart Required',
        'Please restart the Expo app manually (e.g. press "r" in the terminal) after adding your Supabase configuration to .env.'
      );
    }
  };

  return (
    <View style={s.container}>
      <View style={s.iconWrapper}>
        <Ionicons name="cloud-offline" size={64} color={colors.error} />
      </View>
      
      <Text style={s.title}>Backend Not Configured</Text>
      
      <Text style={s.message}>
        Please configure Supabase to enable login and data features.
      </Text>
      
      <View style={s.debugBox}>
        <Text style={s.debugTitle}>Environment Status:</Text>
        <Text style={s.debugText}>
          {isUrlLoaded ? '✅' : '❌'} SUPABASE_URL {isUrlLoaded ? 'Loaded' : 'Missing'}
        </Text>
        <Text style={s.debugText}>
          {isKeyLoaded ? '✅' : '❌'} SUPABASE_ANON_KEY {isKeyLoaded ? 'Loaded' : 'Missing'}
        </Text>
      </View>

      <Text style={s.submessage}>
        1. Add .env file in the root folder{'\n'}
        2. Set EXPO_PUBLIC_ variables{'\n'}
        3. Run: npx expo start --clear
      </Text>

      <TouchableOpacity style={s.button} onPress={handleRetry} activeOpacity={0.8}>
        <Ionicons name="refresh" size={20} color={colors.white} />
        <Text style={s.buttonText}>Retry Connection</Text>
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing['2xl'],
  },
  iconWrapper: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.errorLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  title: {
    ...textStyles.h1,
    color: colors.text,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  message: {
    ...textStyles.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.sm,
    lineHeight: 24,
  },
  submessage: {
    ...textStyles.caption,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: spacing['2xl'],
    lineHeight: 20,
  },
  button: {
    flexDirection: 'row',
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  buttonText: {
    ...textStyles.button,
    color: colors.white,
  },
  debugBox: {
    backgroundColor: colors.surface,
    padding: spacing.lg,
    borderRadius: radius.md,
    width: '100%',
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  debugTitle: {
    ...textStyles.label,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  debugText: {
    ...textStyles.caption,
    color: colors.textSecondary,
    fontFamily: 'monospace',
    marginBottom: 4,
  },
});
