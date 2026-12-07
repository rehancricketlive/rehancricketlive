import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { getRequiredEnvStatus } from '../types/auction';

export const DEFAULT_DATABASE_URL =
  'https://rehan-cricket-live-default-rtdb.asia-southeast1.firebasedatabase.app';
export const EXPECTED_PROJECT_ID = 'rehan-cricket-live';

export interface FirebaseServiceBundle {
  configured: boolean;
  missingVars: readonly string[];
  databaseUrl: string;
  functionsBaseUrl: string;
  vapidKey: string;
  app: FirebaseApp | null;
  auth: Auth | null;
  db: Database | null;
  storage: FirebaseStorage | null;
  initError: string | null;
}

function buildFirebaseBundle(): FirebaseServiceBundle {
  const envStatus = getRequiredEnvStatus();

  if (!envStatus.isConfigured) {
    return {
      configured: false,
      missingVars: envStatus.missing,
      databaseUrl: envStatus.databaseUrl,
      functionsBaseUrl: envStatus.functionsBaseUrl,
      vapidKey: envStatus.vapidKey,
      app: null,
      auth: null,
      db: null,
      storage: null,
      initError: null,
    };
  }

  try {
    const config = {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string,
      appId: import.meta.env.VITE_FIREBASE_APP_ID as string,
      databaseURL: envStatus.databaseUrl,
    };

    const app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
    const auth = getAuth(app);
    const db = getDatabase(app, envStatus.databaseUrl);
    const storage = getStorage(app);

    return {
      configured: true,
      missingVars: [],
      databaseUrl: envStatus.databaseUrl,
      functionsBaseUrl: envStatus.functionsBaseUrl,
      vapidKey: envStatus.vapidKey,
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
      databaseUrl: envStatus.databaseUrl,
      functionsBaseUrl: envStatus.functionsBaseUrl,
      vapidKey: envStatus.vapidKey,
      app: null,
      auth: null,
      db: null,
      storage: null,
      initError: err instanceof Error ? err.message : 'Failed to initialize Firebase SDK.',
    };
  }
}

export const firebaseServices = buildFirebaseBundle();
