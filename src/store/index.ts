/**
 * Barrel export — prefer importing stores from `@/store`.
 *
 * - **Auth:** state is implemented in `authStore.ts`. `useAuthStore.ts` re-exports the same API for naming consistency.
 * - **Domain:** other files are `use*Store.ts` (Zustand slices).
 *
 * Layout of the repo: `docs/PROJECT_STRUCTURE.md`
 */

export { useAuthStore, type RegisterData, type UserProfile } from './authStore';
export { useProfileStore } from './useProfileStore';
export { useMedicalStore } from './useMedicalStore';
export { useMedicineStore } from './useMedicineStore';
export { useVitalsStore, computeHealthScore, computeTrends } from './useVitalsStore';
export { useAppointmentsStore } from './useAppointmentsStore';
export { useContactsStore } from './useContactsStore';
export { useContactStore } from './useContactStore';
export { useAlertsStore } from './useAlertsStore';
export { useNotificationStore } from './useNotificationStore';
export { useFamilyStore } from './useFamilyStore';
export { useFamilySharedDataStore } from './useFamilySharedDataStore';
export { useSettingsStore } from './useSettingsStore';
export { useSyncStore } from './useSyncStore';

export type * from './types';
