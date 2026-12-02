import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence, getAuth, getRedirectResult, GoogleAuthProvider, onAuthStateChanged, setPersistence,
  signInWithPopup, signInWithRedirect, signOut, type Auth, type User,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

const RUNTIME_CFG_KEY = 'acc-firebase-config-v1';

function readEnvConfig(): FirebaseWebConfig | null {
  const env = (typeof import.meta !== 'undefined' ? (import.meta as { env?: Record<string, string | undefined> }).env : undefined) ?? {};
  const apiKey = env.VITE_FIREBASE_API_KEY?.trim();
  const authDomain = env.VITE_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = env.VITE_FIREBASE_PROJECT_ID?.trim();
  const appId = env.VITE_FIREBASE_APP_ID?.trim();
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || `${projectId}.firebasestorage.app`,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim(),
    appId,
  };
}

export function readRuntimeFirebaseConfig(): FirebaseWebConfig | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(RUNTIME_CFG_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<FirebaseWebConfig>;
    if (!p.apiKey || !p.authDomain || !p.projectId || !p.appId) return null;
    return {
      apiKey: p.apiKey.trim(),
      authDomain: p.authDomain.trim(),
      projectId: p.projectId.trim(),
      storageBucket: p.storageBucket?.trim() || `${p.projectId.trim()}.firebasestorage.app`,
      messagingSenderId: p.messagingSenderId?.trim(),
      appId: p.appId.trim(),
    };
  } catch {
    return null;
  }
}

export function saveRuntimeFirebaseConfig(cfg: FirebaseWebConfig): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(RUNTIME_CFG_KEY, JSON.stringify(cfg));
  }
}

export function clearRuntimeFirebaseConfig(): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(RUNTIME_CFG_KEY);
  }
}

export function getFirebaseConfig(): FirebaseWebConfig | null {
  return readEnvConfig() ?? readRuntimeFirebaseConfig();
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseConfig() !== null;
}

export interface FirebaseClients {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  storage: FirebaseStorage;
}

let cachedClients: FirebaseClients | null = null;
let persistenceApplied = false;

export function getFirebaseClients(): FirebaseClients | null {
  if (cachedClients) return cachedClients;
  const cfg = getFirebaseConfig();
  if (!cfg) return null;

  const app = getApps().length ? getApp() : initializeApp(cfg);
  const auth = getAuth(app);
  if (!persistenceApplied) {
    persistenceApplied = true;
    void setPersistence(auth, browserLocalPersistence).catch(() => { /* fallback default */ });
    void getRedirectResult(auth).catch(() => { /* ignore redirect state errors */ });
  }
  const db = getFirestore(app);
  const storage = getStorage(app);
  cachedClients = { app, auth, db, storage };
  return cachedClients;
}

export const toAuthSummary = (u: User | null): AuthUserSummary | null =>
  u ? { uid: u.uid, email: u.email, displayName: u.displayName, photoURL: u.photoURL } : null;

export async function signInWithGooglePopupOrRedirect(): Promise<AuthUserSummary | null> {
  const clients = getFirebaseClients();
  if (!clients) {
    throw new Error('Firebase is not configured yet. Add VITE_FIREBASE_* variables or paste your Firebase Web Config in Settings.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(clients.auth, provider);
    return toAuthSummary(cred.user);
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(clients.auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signOutFirebase(): Promise<void> {
  const clients = getFirebaseClients();
  if (!clients) return;
  await signOut(clients.auth);
}

export function subscribeAuthState(cb: (user: AuthUserSummary | null) => void): () => void {
  const clients = getFirebaseClients();
  if (!clients) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(clients.auth, (user) => cb(toAuthSummary(user)));
}
