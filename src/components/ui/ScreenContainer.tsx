import React from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  RefreshControl,
  ViewStyle,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, layout } from '../../theme';

interface ScreenContainerProps {
  children: React.ReactNode;
  /** Use ScrollView (default true). Set false for FlatList screens. */
  scroll?: boolean;
  /** Pull-to-refresh handler */
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Extra padding overrides */
  padH?: number;
  padTop?: number;
  /** Background colour override */
  bg?: string;
  /** Wrap in KeyboardAvoidingView (for form screens) */
  keyboard?: boolean;
  /** Additional container style */
  style?: ViewStyle;
  /** Whether to apply safe-area top inset (default true) */
  safeTop?: boolean;
  /** Whether to apply safe-area bottom inset (default true) */
  safeBottom?: boolean;
}

export function ScreenContainer({
  children,
  scroll = true,
  onRefresh,
  refreshing = false,
  padH = layout.screenPaddingH,
  padTop,
  bg = colors.background,
  keyboard = false,
  style,
  safeTop = true,
  safeBottom = true,
}: ScreenContainerProps) {
  const insets = useSafeAreaInsets();

  const containerStyle: ViewStyle = {
    flex: 1,
    backgroundColor: bg,
    paddingTop: safeTop ? (padTop ?? insets.top + layout.screenPaddingTop) : (padTop ?? layout.screenPaddingTop),
  };

  const contentStyle: ViewStyle = {
    paddingHorizontal: padH,
    paddingBottom: safeBottom ? insets.bottom + layout.screenPaddingBottom : layout.screenPaddingBottom,
  };

  const inner = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[contentStyle, styles.scrollContent, style]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, contentStyle, style]}>{children}</View>
  );

  const content = (
    <View style={containerStyle}>
      <StatusBar barStyle="dark-content" backgroundColor={bg} />
      {inner}
    </View>
  );

  if (keyboard) {
    return (
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {content}
      </KeyboardAvoidingView>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
});
