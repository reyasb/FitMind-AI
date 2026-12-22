import { FirebaseOptions, getApp, getApps, initializeApp } from 'firebase/app';
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  type AppCheck,
} from 'firebase/app-check';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { FITMIND_FIREBASE_CONFIG } from './firebaseConfig';

function readViteEnv(key: string): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.[key]?.trim() ?? '';
}

const envApiKey = readViteEnv('VITE_FIREBASE_API_KEY');
const envAuthDomain = readViteEnv('VITE_FIREBASE_AUTH_DOMAIN');
const envProjectId = readViteEnv('VITE_FIREBASE_PROJECT_ID');
const envStorageBucket = readViteEnv('VITE_FIREBASE_STORAGE_BUCKET');
const envMessagingSenderId = readViteEnv('VITE_FIREBASE_MESSAGING_SENDER_ID');
const envAppId = readViteEnv('VITE_FIREBASE_APP_ID');
const envMeasurementId = readViteEnv('VITE_FIREBASE_MEASUREMENT_ID');
const envDatabaseId = readViteEnv('VITE_FIREBASE_DATABASE_ID');
const envRecaptchaV3Key = readViteEnv('VITE_FIREBASE_APP_CHECK_RECAPTCHA_SITE_KEY');
const envRecaptchaEnterpriseKey = readViteEnv(
  'VITE_FIREBASE_APP_CHECK_RECAPTCHA_ENTERPRISE_SITE_KEY'
);
const envAppCheckDebugToken = readViteEnv('VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN');
const envFirebaseAiModel = readViteEnv('VITE_FIREBASE_AI_MODEL');

const hasCustomWebSdkEnv = Boolean(envApiKey && envProjectId && envAppId);

const resolvedFirebaseConfig: FirebaseOptions = hasCustomWebSdkEnv
  ? {
      apiKey: envApiKey,
      authDomain: envAuthDomain || `${envProjectId}.firebaseapp.com`,
      projectId: envProjectId,
      ...(envStorageBucket ? { storageBucket: envStorageBucket } : {}),
      messagingSenderId: envMessagingSenderId || undefined,
      appId: envAppId,
      ...(envMeasurementId ? { measurementId: envMeasurementId } : {}),
    }
  : FITMIND_FIREBASE_CONFIG;

// Connect to the default Cloud Firestore database unless VITE_FIREBASE_DATABASE_ID is explicitly set
const resolvedDatabaseId: string | undefined =
  envDatabaseId && envDatabaseId !== '(default)' ? envDatabaseId : undefined;

export const activeFirebaseProjectId = resolvedFirebaseConfig.projectId ?? '';
export const activeFirestoreDatabaseId = resolvedDatabaseId ?? '(default)';
export const DEFAULT_FIREBASE_AI_MODEL = envFirebaseAiModel || 'gemini-2.5-flash';

export const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(resolvedFirebaseConfig);

// Firebase App Check (browser-only; supports production reCAPTCHA v3 / Enterprise and dev-only debug tokens)
export type AppCheckMode = 'recaptcha-enterprise' | 'recaptcha-v3' | 'debug-only' | 'unconfigured';

function isLocalDevEnvironment(): boolean {
  const env = (import.meta as unknown as { env?: { DEV?: boolean } }).env;
  if (env?.DEV) return true;
  if (typeof window === 'undefined') return false;
  const host = window.location?.hostname ?? '';
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

let initializedAppCheck: AppCheck | null = null;
let resolvedAppCheckMode: AppCheckMode = 'unconfigured';

if (typeof window !== 'undefined') {
  try {
    const canUseDebugToken = isLocalDevEnvironment() && Boolean(envAppCheckDebugToken);
    if (canUseDebugToken) {
      const globalScope = window as unknown as Record<string, unknown>;
      globalScope.FIREBASE_APPCHECK_DEBUG_TOKEN =
        envAppCheckDebugToken === 'true' ? true : envAppCheckDebugToken;
    }

    if (envRecaptchaEnterpriseKey) {
      initializedAppCheck = initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaEnterpriseProvider(envRecaptchaEnterpriseKey),
        isTokenAutoRefreshEnabled: true,
      });
      resolvedAppCheckMode = 'recaptcha-enterprise';
    } else if (envRecaptchaV3Key) {
      initializedAppCheck = initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaV3Provider(envRecaptchaV3Key),
        isTokenAutoRefreshEnabled: true,
      });
      resolvedAppCheckMode = 'recaptcha-v3';
    } else if (canUseDebugToken) {
      // In local dev with FIREBASE_APPCHECK_DEBUG_TOKEN set, Firebase SDK intercepts the provider with its debug token flow
      initializedAppCheck = initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaV3Provider('fitmind-local-dev-debug-provider'),
        isTokenAutoRefreshEnabled: true,
      });
      resolvedAppCheckMode = 'debug-only';
    }
  } catch (err) {
    console.warn('Firebase App Check initialization skipped:', err);
  }
}

export const appCheck = initializedAppCheck;
export const appCheckMode: AppCheckMode = resolvedAppCheckMode;
export const isAppCheckConfigured = Boolean(initializedAppCheck);

// Firebase AI Logic using the Gemini Developer API backend (free-tier compatible, zero exposed Gemini API keys)
let cachedFirebaseAI: AI | null = null;
export function getFirebaseAI(): AI {
  if (!cachedFirebaseAI) {
    cachedFirebaseAI = getAI(firebaseApp, { backend: new GoogleAIBackend() });
  }
  return cachedFirebaseAI;
}

export const db = resolvedDatabaseId
  ? getFirestore(firebaseApp, resolvedDatabaseId)
  : getFirestore(firebaseApp);
export const auth = getAuth(firebaseApp);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Ensure Firebase Authentication persists across page reloads
if (typeof window !== 'undefined') {
  void setPersistence(auth, browserLocalPersistence).catch((err) => {
    console.warn('Could not set browserLocalPersistence:', err);
  });
}

/**
 * Returns the authenticated Firebase user only if signed in and email-verified.
 * Never trusts a user-supplied UID — always derives identity from Firebase Auth.
 */
export function requireVerifiedAuthUser(): FirebaseUser {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required. Please sign in to continue.');
  }
  if (!user.emailVerified) {
    throw new Error('Email verification required before accessing your FitMind AI cloud data.');
  }
  return user;
}

export function requireAuthenticatedUid(): string {
  return requireVerifiedAuthUser().uid;
}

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
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
