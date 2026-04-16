/**
 * Barrel export — import all stores from '@/store'.
 *
 * Usage:
 *   import { useAuthStore, useMedicineStore } from '@/store';
 */

export { useAuthStore, type RegisterData } from './useAuthStore';
export { useProfileStore } from './useProfileStore';
export { useMedicineStore } from './useMedicineStore';
export { useVitalsStore, computeHealthScore, computeTrends } from './useVitalsStore';
export { useAppointmentsStore } from './useAppointmentsStore';
export { useContactsStore } from './useContactsStore';
export { useFamilyStore } from './useFamilyStore';
export { useSettingsStore } from './useSettingsStore';
export { useSyncStore } from './useSyncStore';

export type * from './types';
