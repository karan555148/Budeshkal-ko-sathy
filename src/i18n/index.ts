import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLocales } from 'expo-localization';

import en from './locales/en';
import ne from './locales/ne';

import type { AppLanguage } from '@/store/types';

const LANG_MAP: Record<AppLanguage, string> = {
  ne: 'ne',
  en: 'en',
};

function getDeviceLanguage(): string {
  try {
    const locales = getLocales();
    const tag = locales?.[0]?.languageCode ?? 'ne';
    if (tag.startsWith('en')) return 'en';
    return 'ne';
  } catch {
    return 'ne';
  }
}

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ne: { translation: ne },
  },
  lng: getDeviceLanguage(),
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
  react: {
    useSuspense: false,
  },
});

/**
 * Change the active language at runtime.
 * Called by the settings store when the user picks a language.
 */
export function setAppLanguage(lang: AppLanguage): void {
  const resolved = LANG_MAP[lang] ?? 'ne';
  if (i18n.language !== resolved) {
    i18n.changeLanguage(resolved);
  }
}

export default i18n;
