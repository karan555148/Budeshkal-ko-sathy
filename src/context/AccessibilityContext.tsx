import React, { createContext, useContext, useMemo } from 'react';
import { useSettingsStore } from '@/store/useSettingsStore';
import type { AppSettings } from '@/store/types';

type FontSizeLevel = AppSettings['fontSize'];

interface A11yContextValue {
  fontScale: number;
  sizeLevel: FontSizeLevel;
  simplified: boolean;
  voiceAlerts: boolean;
  /** Minimum touchable height (px) for elderly-friendly targets */
  minTouchHeight: number;
  /** Minimum touchable width (px) */
  minTouchWidth: number;
}

const FONT_SCALE: Record<FontSizeLevel, number> = {
  normal: 1,
  large: 1.15,
  'extra-large': 1.35,
};

const MIN_TOUCH: Record<FontSizeLevel, number> = {
  normal: 48,
  large: 52,
  'extra-large': 56,
};

const AccessibilityContext = createContext<A11yContextValue>({
  fontScale: FONT_SCALE.large,
  sizeLevel: 'large',
  simplified: false,
  voiceAlerts: false,
  minTouchHeight: MIN_TOUCH.large,
  minTouchWidth: MIN_TOUCH.large,
});

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const settings = useSettingsStore((s) => s.settings);

  const value = useMemo<A11yContextValue>(() => ({
    fontScale: FONT_SCALE[settings.fontSize],
    sizeLevel: settings.fontSize,
    simplified: settings.simplifiedMode,
    voiceAlerts: settings.voiceAlerts,
    minTouchHeight: MIN_TOUCH[settings.fontSize],
    minTouchWidth: MIN_TOUCH[settings.fontSize],
  }), [settings.fontSize, settings.simplifiedMode, settings.voiceAlerts]);

  return (
    <AccessibilityContext.Provider value={value}>
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useA11y(): A11yContextValue {
  return useContext(AccessibilityContext);
}

export function scaledFontSize(base: number, scale: number): number {
  return Math.round(base * scale);
}
