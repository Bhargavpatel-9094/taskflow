const authService = require('../services/auth.service');
const User = require('../models/User');
const { asyncHandler, sendSuccess } = require('../utils/http');
const { setAuthCookies, clearAuthCookies, REFRESH_COOKIE } = require('../utils/tokens');

/**
 * Tokens are set as httpOnly cookies. The access token is also returned in the body
 * so non-browser API clients (Postman, mobile) can use the Authorization header;
 * the React app ignores it and never persists it.
 */
const respondWithSession = (res, user, status = 200) => {
  const { accessToken } = setAuthCookies(res, user);
  return sendSuccess(res, { user: user.toJSON(), accessToken }, { status });
};

const register = asyncHandler(async (req, res) => {
  const user = await authService.register(req.validated.body);
  return respondWithSession(res, user, 201);
});

const login = asyncHandler(async (req, res) => {
  const user = await authService.login(req.validated.body);
  return respondWithSession(res, user);
});

const google = asyncHandler(async (req, res) => {
  const user = await authService.googleLogin(req.validated.body.idToken);
  return respondWithSession(res, user);
});

const facebook = asyncHandler(async (req, res) => {
  const user = await authService.facebookLogin(req.validated.body.accessToken);
  return respondWithSession(res, user);
});

/** Rotate tokens using the refresh cookie. */
const refresh = asyncHandler(async (req, res) => {
  try {
    const user = await authService.refresh(req.cookies?.[REFRESH_COOKIE]);
    return respondWithSession(res, user);
  } catch (err) {
    clearAuthCookies(res);
    throw err;
  }
});

const me = asyncHandler(async (req, res) => sendSuccess(res, { user: req.user.toJSON() }));

const updateProfile = asyncHandler(async (req, res) => {
  const { user, passwordChanged } = await authService.updateProfile(req.user._id, req.validated.body);
  if (passwordChanged) {
    // Sign out every other device, then issue fresh cookies for this one.
    await authService.revokeSessions(user._id);
    const fresh = await User.findById(user._id);
    return respondWithSession(res, fresh);
  }
  return sendSuccess(res, { user: user.toJSON() }, { message: 'Profile updated' });
});

const logout = asyncHandler(async (req, res) => {
  let userId = req.user?._id;
  if (!userId) {
    // Access token may have expired; fall back to the refresh token to identify the session.
    try {
      userId = (await authService.refresh(req.cookies?.[REFRESH_COOKIE]))._id;
    } catch {
      userId = null;
    }
  }
  if (userId) await authService.revokeSessions(userId);
  clearAuthCookies(res);
  return sendSuccess(res, null, { message: 'Logged out' });
});

/** Public config the frontend needs to render social buttons (no secrets). */
const providers = (_req, res) => {
  const env = require('../config/env');
  const firebaseConfig = {
    apiKey: env.firebase.apiKey,
    authDomain: env.firebase.authDomain,
    projectId: env.firebase.projectId,
    appId: env.firebase.appId,
  };
  const firebaseConfigured = Object.values(firebaseConfig).every(Boolean);
  return sendSuccess(res, {
    google: { enabled: firebaseConfigured, firebaseConfig: firebaseConfigured ? firebaseConfig : null },
    facebook: { enabled: Boolean(env.facebook.appId && env.facebook.appSecret), appId: env.facebook.appId || null },
  });
};

module.exports = { register, login, google, facebook, refresh, me, updateProfile, logout, providers };
