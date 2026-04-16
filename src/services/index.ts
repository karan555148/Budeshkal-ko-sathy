/**
 * Barrel export — import any service from '@/services'.
 *
 * Usage:
 *   import { authService, medicineService } from '@/services';
 */

export * as authService from './authService';
export * as userService from './userService';
export * as medicineService from './medicineService';
export * as vitalsService from './vitalsService';
export * as appointmentService from './appointmentService';
export * as familyService from './familyService';
export * as inviteService from './inviteService';
export * as emergencyService from './emergencyService';
export * as locationService from './locationService';
export * as notificationService from './notificationService';
export * as networkMonitor from './networkMonitor';
export { fireAndQueue, pendingCount } from './syncEngine';
export { enqueue, drain, hasPending } from './offlineQueue';
