import { FirebaseOptions } from 'firebase/app';

/**
 * Active FitMind AI Firebase Web SDK configuration (fitmind-ai-web).
 * Connects to the project's default Cloud Firestore database ("(default)").
 * Firebase Cloud Storage is intentionally not initialized (Spark-plan Firestore-only architecture).
 */
export const FITMIND_FIREBASE_PROJECT_ID = 'fitmind-ai-web';

export const FITMIND_FIREBASE_CONFIG: FirebaseOptions = {
  apiKey: 'AIzaSyAsln6UvB-nIBjrQa8XnEgab3LUqFb12uY',
  authDomain: 'fitmind-ai-web.firebaseapp.com',
  projectId: FITMIND_FIREBASE_PROJECT_ID,
  storageBucket: 'fitmind-ai-web.firebasestorage.app',
  messagingSenderId: '784988985677',
  appId: '1:784988985677:web:132032bcfd51468cc8ff04',
};
