import { getApps, initializeApp } from 'firebase/app';
import {
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  getRedirectResult,
  initializeAuth,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';

const APP_NAME = 'taskflow-google-auth';
let authInstance;
let redirectIdTokenPromise;

export async function signInWithGoogle(firebaseConfig) {
  const auth = getFirebaseAuth(firebaseConfig);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await signInWithPopup(auth, provider);
    try {
      return await result.user.getIdToken();
    } finally {
      await signOut(auth).catch(() => {});
    }
  } catch (error) {
    if (error?.code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw error;
  }
}

export function getGoogleRedirectIdToken(firebaseConfig) {
  redirectIdTokenPromise ||= completeGoogleRedirect(firebaseConfig);
  return redirectIdTokenPromise;
}

async function completeGoogleRedirect(firebaseConfig) {
  const auth = getFirebaseAuth(firebaseConfig);
  const result = await getRedirectResult(auth);
  if (!result) return null;

  try {
    return await result.user.getIdToken();
  } finally {
    await signOut(auth).catch(() => {});
  }
}

function getFirebaseAuth(firebaseConfig) {
  const app = getApps().find((existing) => existing.name === APP_NAME)
    || initializeApp(firebaseConfig, APP_NAME);
  if (authInstance) return authInstance;

  try {
    authInstance = initializeAuth(app, {
      persistence: browserSessionPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch (error) {
    if (error?.code !== 'auth/already-initialized') throw error;
    authInstance = getAuth(app);
  }
  return authInstance;
}
