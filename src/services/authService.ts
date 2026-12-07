import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { get, push, ref, serverTimestamp, set, update } from 'firebase/database';
import { firebaseServices } from './firebase';
import type { AccountStatus, UserProfile, UserRole } from '../types/auction';

const VALID_ROLES: ReadonlySet<UserRole> = new Set([
  'super_admin',
  'auction_admin',
  'team_manager',
  'viewer',
]);

function requireAuth() {
  if (!firebaseServices.auth) {
    throw new Error('Firebase Authentication is not configured. Check your .env variables.');
  }
  return firebaseServices.auth;
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const auth = requireAuth();
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  await syncUserProfileOnLogin(credential.user, 'password');
  return credential.user;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<User> {
  const auth = requireAuth();
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName.trim()) {
    await updateProfile(credential.user, { displayName: displayName.trim() });
  }
  await syncUserProfileOnLogin(credential.user, 'password');
  return credential.user;
}

export async function loginWithGoogle(): Promise<User> {
  const auth = requireAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const credential = await signInWithPopup(auth, provider);
  await syncUserProfileOnLogin(credential.user, 'google');
  return credential.user;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const auth = requireAuth();
  await sendPasswordResetEmail(auth, email.trim());
}

export function createInvisibleRecaptcha(containerId: string): RecaptchaVerifier {
  const auth = requireAuth();
  return new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
  });
}

export async function sendSmsOtp(
  phoneNumberE164: string,
  verifier: RecaptchaVerifier
): Promise<ConfirmationResult> {
  const auth = requireAuth();
  const cleaned = phoneNumberE164.trim();
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    throw new Error('Enter a valid phone number in international format (e.g. +923001234567).');
  }
  return signInWithPhoneNumber(auth, cleaned, verifier);
}

export async function verifySmsOtp(
  confirmation: ConfirmationResult,
  code: string
): Promise<User> {
  const credential = await confirmation.confirm(code.trim());
  await syncUserProfileOnLogin(credential.user, 'phone_sms');
  return credential.user;
}

export interface WhatsAppOtpResponse {
  ok: boolean;
  message: string;
  cooldownSeconds?: number;
  expiresInSeconds?: number;
}

/**
 * WhatsApp OTP uses a legitimate WhatsApp Business Cloud API provider via
 * our deployed Firebase Cloud Functions backend (never simulated in frontend).
 */
export async function requestWhatsAppOtp(phoneNumberE164: string): Promise<WhatsAppOtpResponse> {
  const baseUrl = firebaseServices.functionsBaseUrl;
  if (!baseUrl) {
    throw new Error(
      'WhatsApp OTP backend is not configured. Deploy functions and set VITE_FUNCTIONS_BASE_URL plus Meta WhatsApp Cloud API secrets on the server.'
    );
  }
  const cleaned = phoneNumberE164.trim();
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    throw new Error('Enter a valid phone number in E.164 format (e.g. +923001234567).');
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/requestWhatsAppOtp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phoneNumber: cleaned }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
    cooldownSeconds?: number;
    expiresInSeconds?: number;
  };

  if (!res.ok) {
    throw new Error(payload.error || 'Failed to send WhatsApp OTP.');
  }

  return {
    ok: true,
    message: payload.message || 'Verification code sent via WhatsApp.',
    cooldownSeconds: payload.cooldownSeconds ?? 60,
    expiresInSeconds: payload.expiresInSeconds ?? 300,
  };
}

export async function verifyWhatsAppOtp(phoneNumberE164: string, code: string): Promise<User> {
  const baseUrl = firebaseServices.functionsBaseUrl;
  if (!baseUrl) {
    throw new Error('WhatsApp OTP backend is not configured (missing VITE_FUNCTIONS_BASE_URL).');
  }
  const auth = requireAuth();

  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/verifyWhatsAppOtp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phoneNumber: phoneNumberE164.trim(), code: code.trim() }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    customToken?: string;
    error?: string;
  };

  if (!res.ok || !payload.customToken) {
    throw new Error(payload.error || 'Invalid or expired WhatsApp verification code.');
  }

  const credential = await signInWithCustomToken(auth, payload.customToken);
  await syncUserProfileOnLogin(credential.user, 'whatsapp_otp');
  return credential.user;
}

export async function logoutUser(): Promise<void> {
  const auth = requireAuth();
  await signOut(auth);
}

/**
 * Resolves the user's trusted role strictly from Firebase Auth custom claims
 * or server-controlled /roles/{uid}. Never grants admin automatically on login.
 */
export async function resolveUserProfile(user: User): Promise<UserProfile> {
  let role: UserRole = 'viewer';
  let status: AccountStatus = 'active';
  let assignedTeamId: string | null = null;
  let assignedTournamentId: string | null = null;

  try {
    const tokenResult = await user.getIdTokenResult();
    const claimRole = tokenResult.claims.role;
    if (typeof claimRole === 'string' && VALID_ROLES.has(claimRole as UserRole)) {
      role = claimRole as UserRole;
    }
  } catch {
    // Keep default viewer role
  }

  if (firebaseServices.db) {
    try {
      const roleSnap = await get(ref(firebaseServices.db, `roles/${user.uid}`));
      if (roleSnap.exists()) {
        const val = roleSnap.val() as {
          role?: string;
          status?: AccountStatus;
          assignedTeamId?: string | null;
          assignedTournamentId?: string | null;
        };
        if (val.role && VALID_ROLES.has(val.role as UserRole)) {
          role = val.role as UserRole;
        }
        if (val.status === 'suspended' || val.status === 'pending' || val.status === 'active') {
          status = val.status;
        }
        assignedTeamId = val.assignedTeamId ?? null;
        assignedTournamentId = val.assignedTournamentId ?? null;
      }
    } catch {
      // If user cannot read /roles yet or rules restrict, stay viewer
    }
  }

  return {
    uid: user.uid,
    email: user.email,
    phoneNumber: user.phoneNumber,
    displayName: user.displayName || user.email || user.phoneNumber || 'User',
    photoURL: user.photoURL,
    role,
    status,
    assignedTeamId,
    assignedTournamentId,
    createdAt: user.metadata.creationTime
      ? new Date(user.metadata.creationTime).getTime()
      : Date.now(),
    lastLoginAt: Date.now(),
    lastProvider: user.providerData[0]?.providerId ?? 'custom',
  };
}

/**
 * Writes ONLY safe self-owned profile metadata to /users/{uid}.
 * Role fields are intentionally excluded so clients cannot self-escalate.
 */
export async function syncUserProfileOnLogin(user: User, provider: string): Promise<void> {
  if (!firebaseServices.db) return;
  try {
    const userRef = ref(firebaseServices.db, `users/${user.uid}`);
    await update(userRef, {
      uid: user.uid,
      email: user.email ?? null,
      phoneNumber: user.phoneNumber ?? null,
      displayName: user.displayName || user.email || user.phoneNumber || 'User',
      photoURL: user.photoURL ?? null,
      lastLoginAt: serverTimestamp(),
      lastProvider: provider,
    });

    const activityRef = push(ref(firebaseServices.db, `loginActivity/${user.uid}`));
    await set(activityRef, {
      uid: user.uid,
      provider,
      timestamp: serverTimestamp(),
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 180) : 'unknown',
    });
  } catch {
    // Non-fatal if DB rules block uninitialized paths before deployment
  }
}

/**
 * Invokes the trusted Cloud Function to safely claim the very first Super Admin
 * account (locks permanently once a Super Admin exists in /roles).
 */
export async function callBootstrapSuperAdmin(user: User, setupSecret: string): Promise<string> {
  const baseUrl = firebaseServices.functionsBaseUrl;
  if (!baseUrl) {
    throw new Error(
      'Cloud Functions URL is not configured (VITE_FUNCTIONS_BASE_URL). Follow docs/FIREBASE_SETUP_GUIDE.md to assign the initial Super Admin.'
    );
  }
  const idToken = await user.getIdToken();
  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/bootstrapSuperAdmin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ setupSecret: setupSecret.trim() }),
  });

  const payload = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
  if (!res.ok) {
    throw new Error(payload.error || 'Bootstrap failed.');
  }
  await user.getIdToken(true);
  return payload.message || 'Super Admin role granted.';
}
