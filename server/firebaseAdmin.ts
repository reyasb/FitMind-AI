import {
  App,
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  ServiceAccount,
} from 'firebase-admin/app';
import { Auth, getAuth } from 'firebase-admin/auth';
import { Firestore, getFirestore } from 'firebase-admin/firestore';
import { FITMIND_FIREBASE_PROJECT_ID } from '../src/lib/firebaseConfig';

let cachedApp: App | null = null;
let cachedHasAdminCredentials = false;
let cachedFirestore: Firestore | null | undefined = undefined;

export function getFirebaseProjectId(): string {
  const fromEnv =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (fromEnv) return fromEnv;
  return FITMIND_FIREBASE_PROJECT_ID;
}

export function getFirestoreDatabaseId(): string | undefined {
  const fromEnv =
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    process.env.VITE_FIREBASE_DATABASE_ID?.trim();
  if (fromEnv && fromEnv !== '(default)') return fromEnv;
  // Default Cloud Firestore database for fitmind-ai-web
  return undefined;
}

export function getFirebaseAdminApp(): App {
  if (cachedApp) return cachedApp;
  const existing = getApps();
  if (existing.length > 0) {
    cachedApp = existing[0];
    return cachedApp;
  }

  const projectId = getFirebaseProjectId();
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();

  if (serviceAccountJson) {
    try {
      const parsed = JSON.parse(serviceAccountJson) as ServiceAccount;
      cachedApp = initializeApp({
        credential: cert(parsed),
        projectId: parsed.projectId || projectId,
      });
      cachedHasAdminCredentials = true;
      return cachedApp;
    } catch {
      console.error(
        '[FitMind Firebase Admin] Invalid FIREBASE_SERVICE_ACCOUNT_JSON format; falling back to projectId-only token verification.'
      );
    }
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim() || process.env.K_SERVICE) {
    try {
      cachedApp = initializeApp({
        credential: applicationDefault(),
        projectId,
      });
      cachedHasAdminCredentials = true;
      return cachedApp;
    } catch {
      // Fall through to public-key ID token verification mode
    }
  }

  // Project-ID-only initialization supports cryptographic Firebase ID token verification
  // via Google's public x509 certificates without requiring private service-account keys.
  cachedApp = initializeApp({ projectId });
  cachedHasAdminCredentials = false;
  return cachedApp;
}

export function getFirebaseAdminAuth(): Auth {
  return getAuth(getFirebaseAdminApp());
}

export function hasFirebaseAdminCredentials(): boolean {
  getFirebaseAdminApp();
  return cachedHasAdminCredentials;
}

/**
 * Returns an Admin Firestore instance only when server-side admin credentials
 * (FIREBASE_SERVICE_ACCOUNT_JSON or GCP Application Default Credentials) are active.
 * Returns null otherwise so callers can safely fall back without crashing.
 */
export function getFirebaseAdminFirestore(): Firestore | null {
  if (cachedFirestore !== undefined) return cachedFirestore;
  const app = getFirebaseAdminApp();
  if (!cachedHasAdminCredentials) {
    cachedFirestore = null;
    return null;
  }
  try {
    const dbId = getFirestoreDatabaseId();
    cachedFirestore = dbId ? getFirestore(app, dbId) : getFirestore(app);
    return cachedFirestore;
  } catch {
    cachedFirestore = null;
    return null;
  }
}
