const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const GRAPH = 'https://graph.facebook.com/v19.0';
const FIREBASE_APP_NAME = 'taskflow-google-auth';

/**
 * Verify a Firebase ID token and ensure it was issued by the Google provider.
 */
async function verifyGoogle(idToken) {
  if (!env.firebase.projectId) {
    throw new ApiError(503, 'Firebase Google sign-in is not configured', 'NOT_CONFIGURED');
  }

  const app = getApps().find((existing) => existing.name === FIREBASE_APP_NAME)
    || initializeApp({ projectId: env.firebase.projectId }, FIREBASE_APP_NAME);
  const auth = getAuth(app);
  let payload;
  try {
    payload = await auth.verifyIdToken(idToken);
  } catch (error) {
    if (error.code?.startsWith('auth/')) throw ApiError.unauthorized('Google authentication failed');
    throw error;
  }

  if (!payload?.uid || payload.firebase?.sign_in_provider !== 'google.com') {
    throw ApiError.unauthorized('Google authentication failed');
  }
  if (!payload.email || payload.email_verified !== true) {
    throw ApiError.unauthorized('Your Google account email is not verified');
  }
  return {
    providerId: payload.uid,
    email: payload.email.toLowerCase(),
    name: payload.name || payload.email.split('@')[0],
    avatar: payload.picture || '',
  };
}

/**
 * Verify a Facebook user access token. We first ask Graph API's debug_token endpoint
 * (authenticated with our app token) whether the token is valid AND was issued for our app,
 * which prevents tokens minted for other apps being replayed against us.
 */
async function verifyFacebook(accessToken) {
  const { appId, appSecret } = env.facebook;
  if (!appId || !appSecret) throw new ApiError(503, 'Facebook login is not configured', 'NOT_CONFIGURED');

  const appToken = `${appId}|${appSecret}`;
  const debugRes = await fetch(
    `${GRAPH}/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(appToken)}`
  );
  const debug = await debugRes.json().catch(() => ({}));
  if (!debugRes.ok || !debug?.data?.is_valid || String(debug.data.app_id) !== String(appId)) {
    throw ApiError.unauthorized('Facebook authentication failed');
  }

  const meRes = await fetch(
    `${GRAPH}/me?fields=id,name,email,picture.type(large)&access_token=${encodeURIComponent(accessToken)}`
  );
  const me = await meRes.json().catch(() => ({}));
  if (!meRes.ok || !me?.id) throw ApiError.unauthorized('Facebook authentication failed');
  if (!me.email) {
    throw ApiError.badRequest('Please allow access to your email address to sign in with Facebook');
  }
  return {
    providerId: me.id,
    email: me.email.toLowerCase(),
    name: me.name || me.email.split('@')[0],
    avatar: me.picture?.data?.url || '',
  };
}

// Exported as an object so tests can stub the network calls.
module.exports = { verifyGoogle, verifyFacebook };
