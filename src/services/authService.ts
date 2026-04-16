/**
 * authService.ts — Firebase Authentication wrapper.
 *
 * Handles email/password auth, password reset, profile updates,
 * and auth-state observation. Falls back to demo mode when
 * Firebase is not configured.
 */
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
  type User,
  type Unsubscribe,
} from 'firebase/auth';
import { auth, isConfigured } from '@/config/firebase';
import type { UserProfile } from '@/store/types';

// ─── Helpers ───────────────────────────────────────────────────

function toUserProfile(user: User): UserProfile {
  return {
    uid: user.uid,
    email: user.email ?? '',
    displayName: user.displayName ?? '',
    photoURL: user.photoURL ?? undefined,
    phone: user.phoneNumber ?? undefined,
    createdAt: user.metadata.creationTime ?? new Date().toISOString(),
  };
}

function assertAuth(): asserts auth is NonNullable<typeof auth> {
  if (!isConfigured || !auth) {
    throw new Error('Firebase Auth is not configured. Please add your .env file.');
  }
}

// ─── Public API ────────────────────────────────────────────────

export async function register(
  email: string,
  password: string,
  displayName: string,
): Promise<UserProfile> {
  assertAuth();
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(user, { displayName });
  return toUserProfile(user);
}

export async function login(
  email: string,
  password: string,
): Promise<UserProfile> {
  assertAuth();
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  return toUserProfile(user);
}

export async function logout(): Promise<void> {
  assertAuth();
  await signOut(auth);
}

export async function resetPassword(email: string): Promise<void> {
  assertAuth();
  await sendPasswordResetEmail(auth, email);
}

export async function updateDisplayName(name: string): Promise<void> {
  assertAuth();
  if (auth.currentUser) {
    await updateProfile(auth.currentUser, { displayName: name });
  }
}

export async function updateAvatar(photoURL: string): Promise<void> {
  assertAuth();
  if (auth.currentUser) {
    await updateProfile(auth.currentUser, { photoURL });
  }
}

/**
 * Observe Firebase auth-state changes.
 * Returns an unsubscribe function.
 */
export function onAuthChanged(
  callback: (user: UserProfile | null) => void,
): Unsubscribe {
  assertAuth();
  return onAuthStateChanged(auth, (fbUser) => {
    callback(fbUser ? toUserProfile(fbUser) : null);
  });
}

/** Current Firebase user, if any. */
export function getCurrentUser(): UserProfile | null {
  if (!isConfigured || !auth?.currentUser) return null;
  return toUserProfile(auth.currentUser);
}

/** Raw Firebase uid for Firestore path helpers. */
export function getCurrentUid(): string | null {
  if (!isConfigured || !auth?.currentUser) return null;
  return auth.currentUser.uid;
}
