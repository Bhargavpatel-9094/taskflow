const { OAuth2Client } = require('google-auth-library');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const GRAPH = 'https://graph.facebook.com/v19.0';
let googleClient;

/**
 * Verify a Google Identity Services ID token (JWT) server-side.
 * Checks signature, expiry and that the audience is OUR client id.
 */
async function verifyGoogle(credential) {
  if (!env.google.clientId) throw new ApiError(503, 'Google login is not configured', 'NOT_CONFIGURED');
  googleClient = googleClient || new OAuth2Client(env.google.clientId);
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: env.google.clientId });
    payload = ticket.getPayload();
  } catch {
    throw ApiError.unauthorized('Google authentication failed');
  }
  if (!payload?.email || !payload.email_verified) {
    throw ApiError.unauthorized('Your Google account email is not verified');
  }
  return {
    providerId: payload.sub,
    email: payload.email,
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
