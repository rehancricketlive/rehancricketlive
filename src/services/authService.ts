import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  getRedirectResult,
  sendPasswordResetEmail,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  OWNER_SUPER_ADMIN_EMAILS,
  OperationType,
  firebaseServices,
  handleFirestoreError,
} from './firebase';
import type { AccountStatus, UserProfile, UserRole } from '../types/auction';

const VALID_ROLES: ReadonlySet<UserRole> = new Set([
  'super_admin',
  'auction_admin',
  'team_manager',
  'viewer',
]);

function requireAuth() {
  if (!firebaseServices.auth) {
    throw new Error('Firebase Authentication is not configured.');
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

export async function loginWithGoogleRedirect(): Promise<void> {
  const auth = requireAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  await signInWithRedirect(auth, provider);
}

export async function consumeGoogleRedirectResult(): Promise<User | null> {
  if (!firebaseServices.auth) return null;
  try {
    const result = await getRedirectResult(firebaseServices.auth);
    if (result?.user) {
      await syncUserProfileOnLogin(result.user, 'google_redirect');
      return result.user;
    }
  } catch {
    // Ignore stale redirect errors on unrelated page loads
  }
  return null;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const auth = requireAuth();
  await sendPasswordResetEmail(auth, email.trim());
}

export function formatFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const rawMsg = err instanceof Error ? err.message : '';

  if (rawMsg.includes('BILLING_NOT_ENABLED')) {
    return `Real SMS OTP requires upgrading Firebase project gen-lang-client-0037135202 to the Blaze plan, or adding a free Test Phone Number under Authentication → Sign-in method → Phone → Phone numbers for testing.${code ? ` (${code})` : ''}`;
  }

  if (rawMsg.toLowerCase().includes('region')) {
    return `SMS OTP is blocked for this country in Firebase SMS region policy. Open Firebase Console → Authentication → Settings → SMS region policy and allow your country.${code ? ` [${code}]` : ''}`;
  }

  let friendly: string;
  switch (code) {
    case 'auth/operation-not-allowed':
      friendly =
        'This sign-in method (or SMS region) is currently blocked in Firebase Console. Check Authentication → Sign-in method and Authentication → Settings → SMS region policy.';
      break;
    case 'auth/unauthorized-domain':
      friendly =
        'This domain is not listed under Firebase Authentication → Settings → Authorized domains. Add this URL in Firebase Console.';
      break;
    case 'auth/billing-not-enabled':
      friendly =
        'Real SMS OTP requires Blaze billing enabled on Firebase, or add your number under Authentication → Sign-in method → Phone → Phone numbers for testing.';
      break;
    case 'auth/invalid-app-credential':
    case 'auth/captcha-check-failed':
      friendly =
        'reCAPTCHA verification failed. Please complete the "I\'m not a robot" checkbox below and tap Send SMS OTP again.';
      break;
    case 'auth/invalid-phone-number':
      friendly =
        'Invalid phone number. Select your country code and enter a valid mobile number without extra leading zeros.';
      break;
    case 'auth/missing-phone-number':
      friendly = 'Please enter your mobile number.';
      break;
    case 'auth/quota-exceeded':
      friendly =
        'Daily SMS OTP quota reached for this Firebase project. Try again tomorrow or use Google / Email login.';
      break;
    case 'auth/too-many-requests':
      friendly =
        'Too many OTP requests on this device/number. Wait a few minutes before retrying, or use Google / Email login.';
      break;
    case 'auth/invalid-verification-code':
      friendly = 'Incorrect 6-digit OTP code. Please check the SMS and try again.';
      break;
    case 'auth/code-expired':
      friendly = 'OTP code has expired. Tap Resend to request a new 6-digit code.';
      break;
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      friendly = 'Invalid email or password. Please check your details or create a new account.';
      break;
    case 'auth/email-already-in-use':
      friendly = 'An account with this email already exists. Switch to Sign In instead.';
      break;
    case 'auth/weak-password':
      friendly = 'Password is too weak. Use at least 6 characters.';
      break;
    case 'auth/invalid-email':
      friendly = 'Please enter a valid email address.';
      break;
    case 'auth/popup-blocked':
      friendly =
        'Browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
      break;
    case 'auth/popup-closed-by-user':
      friendly = 'Sign-in popup was closed before completing login. Please try again.';
      break;
    case 'auth/network-request-failed':
      friendly =
        'Network error while connecting to Firebase. Check your internet connection and retry.';
      break;
    default:
      return rawMsg || 'Authentication failed. Please try again.';
  }

  return code ? `${friendly} (${code})` : friendly;
}

export function createRecaptchaVerifier(
  containerOrId: string | HTMLElement,
  size: 'invisible' | 'normal' = 'invisible',
  callbacks?: {
    onSolved?: () => void;
    onExpired?: () => void;
  }
): RecaptchaVerifier {
  const auth = requireAuth();
  auth.useDeviceLanguage();
  return new RecaptchaVerifier(auth, containerOrId, {
    size,
    callback: () => {
      callbacks?.onSolved?.();
    },
    'expired-callback': () => {
      callbacks?.onExpired?.();
    },
  });
}

export function createInvisibleRecaptcha(containerOrId: string | HTMLElement): RecaptchaVerifier {
  return createRecaptchaVerifier(containerOrId, 'invisible');
}

export async function sendSmsOtp(
  phoneNumberE164: string,
  verifier: RecaptchaVerifier
): Promise<ConfirmationResult> {
  const auth = requireAuth();
  auth.useDeviceLanguage();
  const cleaned = phoneNumberE164.trim();
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    throw new Error('Select a country code and enter a valid mobile number.');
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
 * Resolves the user's trusted role strictly from verified primary owner email
 * (matching firestore.rules), Firebase Auth custom claims, or Firestore /roles/{uid}.
 */
export async function resolveUserProfile(user: User): Promise<UserProfile> {
  let role: UserRole = 'viewer';
  let status: AccountStatus = 'active';
  let assignedTeamId: string | null = null;
  let assignedTournamentId: string | null = null;

  const isPrimaryOwner =
    user.emailVerified &&
    typeof user.email === 'string' &&
    OWNER_SUPER_ADMIN_EMAILS.has(user.email.toLowerCase());

  if (isPrimaryOwner) {
    role = 'super_admin';
  } else {
    try {
      const tokenResult = await user.getIdTokenResult();
      const claimRole = tokenResult.claims.role;
      const claimStatus = tokenResult.claims.status;
      if (
        claimStatus !== 'suspended' &&
        claimStatus !== 'pending' &&
        typeof claimRole === 'string' &&
        VALID_ROLES.has(claimRole as UserRole)
      ) {
        role = claimRole as UserRole;
      }
    } catch {
      // Keep default viewer role
    }
  }

  if (firebaseServices.db) {
    const rolePath = `roles/${user.uid}`;
    try {
      const roleSnap = await getDoc(doc(firebaseServices.db, 'roles', user.uid));
      if (roleSnap.exists()) {
        const val = roleSnap.data() as {
          role?: string;
          status?: AccountStatus;
          assignedTeamId?: string | null;
          assignedTournamentId?: string | null;
        };
        if (!isPrimaryOwner && val.role && VALID_ROLES.has(val.role as UserRole)) {
          role = val.role as UserRole;
        }
        if (val.status === 'suspended' || val.status === 'pending' || val.status === 'active') {
          status = isPrimaryOwner ? 'active' : val.status;
        }
        assignedTeamId = val.assignedTeamId ?? null;
        assignedTournamentId = val.assignedTournamentId ?? null;
      } else if (isPrimaryOwner) {
        // Seed the primary owner's role document so they appear in the Admin Roles panel
        try {
          await setDoc(doc(firebaseServices.db, 'roles', user.uid), {
            role: 'super_admin',
            email: user.email ?? '',
            displayName: (user.displayName || user.email || 'Super Admin').slice(0, 160),
            status: 'active',
            assignedTeamId: null,
            assignedTournamentId: null,
            updatedAt: serverTimestamp(),
            updatedBy: user.uid,
          });
        } catch {
          // Non-fatal if rules have not synced yet
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('insufficient permissions')) {
        handleFirestoreError(err, OperationType.GET, rolePath);
      }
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
 * Writes ONLY safe self-owned profile metadata to Firestore /users/{uid}.
 * Role fields are intentionally excluded so clients cannot self-escalate.
 */
export async function syncUserProfileOnLogin(user: User, provider: string): Promise<void> {
  if (!firebaseServices.db) return;
  try {
    const userDocRef = doc(firebaseServices.db, 'users', user.uid);
    await setDoc(
      userDocRef,
      {
        uid: user.uid,
        email: user.email ? user.email.slice(0, 320) : null,
        phoneNumber: user.phoneNumber ? user.phoneNumber.slice(0, 32) : null,
        displayName: (user.displayName || user.email || user.phoneNumber || 'User').slice(0, 160),
        photoURL: user.photoURL ? user.photoURL.slice(0, 1000) : null,
        lastLoginAt: serverTimestamp(),
        lastProvider: provider.slice(0, 64),
      },
      { merge: true }
    );

    await addDoc(collection(firebaseServices.db, 'users', user.uid, 'loginActivity'), {
      uid: user.uid,
      provider: provider.slice(0, 64),
      timestamp: serverTimestamp(),
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 180) : 'unknown',
    });
  } catch (err) {
    // Non-fatal so login itself is never blocked by transient audit write issues
    console.warn('Profile sync warning:', err instanceof Error ? err.message : String(err));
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
      'Cloud Functions URL is not configured (VITE_FUNCTIONS_BASE_URL). Sign in with the configured Super Admin Google account instead.'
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
