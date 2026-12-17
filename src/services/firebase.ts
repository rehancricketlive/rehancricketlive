import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import appletFirebaseConfig from '../../firebase-applet-config.json';

export const EXPECTED_PROJECT_ID = appletFirebaseConfig.projectId || 'gen-lang-client-0037135202';
export const FIRESTORE_DATABASE_ID =
  appletFirebaseConfig.firestoreDatabaseId || '(default)';
export const DEFAULT_DATABASE_URL = `https://${EXPECTED_PROJECT_ID}.firebaseio.com`;
export const PRIMARY_SUPER_ADMIN_EMAIL = 'rehanakhtar0746@gmail.com';
export const OWNER_SUPER_ADMIN_EMAILS: ReadonlySet<string> = new Set([
  'rehanakhtar0746@gmail.com',
  'rehanalam7124517@gmail.com',
]);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface FirebaseServiceBundle {
  configured: boolean;
  missingVars: readonly string[];
  projectId: string;
  firestoreDatabaseId: string;
  databaseUrl: string;
  functionsBaseUrl: string;
  vapidKey: string;
  app: FirebaseApp | null;
  auth: Auth | null;
  db: Firestore | null;
  storage: FirebaseStorage | null;
  initError: string | null;
}

function readEnvOrFallback(envVal: unknown, fallback: string): string {
  if (typeof envVal === 'string' && envVal.trim().length > 0) {
    return envVal.trim();
  }
  return fallback;
}

function buildFirebaseBundle(): FirebaseServiceBundle {
  const apiKey = readEnvOrFallback(
    import.meta.env.VITE_FIREBASE_API_KEY,
    appletFirebaseConfig.apiKey || ''
  );
  const authDomain = readEnvOrFallback(
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    appletFirebaseConfig.authDomain || ''
  );
  const projectId = readEnvOrFallback(
    import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appletFirebaseConfig.projectId || ''
  );
  const storageBucket = readEnvOrFallback(
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    appletFirebaseConfig.storageBucket || ''
  );
  const messagingSenderId = readEnvOrFallback(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appletFirebaseConfig.messagingSenderId || ''
  );
  const appId = readEnvOrFallback(
    import.meta.env.VITE_FIREBASE_APP_ID,
    appletFirebaseConfig.appId || ''
  );
  const firestoreDatabaseId = readEnvOrFallback(
    import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID,
    appletFirebaseConfig.firestoreDatabaseId || ''
  );
  const functionsBaseUrl = readEnvOrFallback(import.meta.env.VITE_FUNCTIONS_BASE_URL, '');
  const vapidKey = readEnvOrFallback(import.meta.env.VITE_FIREBASE_VAPID_KEY, '');

  const missing: string[] = [];
  if (!apiKey) missing.push('VITE_FIREBASE_API_KEY');
  if (!authDomain) missing.push('VITE_FIREBASE_AUTH_DOMAIN');
  if (!projectId) missing.push('VITE_FIREBASE_PROJECT_ID');
  if (!appId) missing.push('VITE_FIREBASE_APP_ID');

  if (missing.length > 0) {
    return {
      configured: false,
      missingVars: missing,
      projectId,
      firestoreDatabaseId,
      databaseUrl: DEFAULT_DATABASE_URL,
      functionsBaseUrl,
      vapidKey,
      app: null,
      auth: null,
      db: null,
      storage: null,
      initError: null,
    };
  }

  try {
    const config = {
      apiKey,
      authDomain,
      projectId,
      storageBucket,
      messagingSenderId,
      appId,
    };

    const app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
    const auth = getAuth(app);
    let db: Firestore;
    try {
      db = initializeFirestore(
        app,
        { experimentalForceLongPolling: true },
        firestoreDatabaseId || undefined
      );
    } catch {
      db = firestoreDatabaseId
        ? getFirestore(app, firestoreDatabaseId)
        : getFirestore(app);
    }
    const storage = storageBucket ? getStorage(app) : null;

    return {
      configured: true,
      missingVars: [],
      projectId,
      firestoreDatabaseId: firestoreDatabaseId || '(default)',
      databaseUrl: DEFAULT_DATABASE_URL,
      functionsBaseUrl,
      vapidKey,
      app,
      auth,
      db,
      storage,
      initError: null,
    };
  } catch (err) {
    return {
      configured: false,
      missingVars: [],
      projectId,
      firestoreDatabaseId,
      databaseUrl: DEFAULT_DATABASE_URL,
      functionsBaseUrl,
      vapidKey,
      app: null,
      auth: null,
      db: null,
      storage: null,
      initError: err instanceof Error ? err.message : 'Failed to initialize Firebase SDK.',
    };
  }
}

export const firebaseServices = buildFirebaseBundle();
export const db = firebaseServices.db;
export const auth = firebaseServices.auth;

async function testConnection() {
  if (!firebaseServices.db) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  const probe = () => getDocFromServer(doc(firebaseServices.db!, 'test', 'connection'));
  try {
    await probe();
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      // Retry once after long-polling transport finishes initializing on slow mobile connections
      await new Promise((resolve) => setTimeout(resolve, 5000));
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        await probe();
      } catch (retryError) {
        if (retryError instanceof Error && retryError.message.includes('the client is offline')) {
          console.warn('Firestore connection delayed (client offline or slow network).');
        }
      }
    }
  }
}
void testConnection();

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = firebaseServices.auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
