const jwt = require('jsonwebtoken');
const env = require('../config/env');

const ACCESS_COOKIE = 'tf_access';
const REFRESH_COOKIE = 'tf_refresh';

const signAccessToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessExpires,
  });

// tokenVersion lets us revoke every refresh token for a user (logout / role change).
const signRefreshToken = (user) =>
  jwt.sign({ sub: user.id, v: user.tokenVersion }, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshExpires,
  });

const verifyAccessToken = (token) => jwt.verify(token, env.jwt.accessSecret);
const verifyRefreshToken = (token) => jwt.verify(token, env.jwt.refreshSecret);

const baseCookie = () => ({
  httpOnly: true,
  secure: env.cookieSecure,
  sameSite: 'lax',
});

/** Tokens live in httpOnly cookies so they are never readable from JS / localStorage. */
const setAuthCookies = (res, user) => {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  res.cookie(ACCESS_COOKIE, accessToken, { ...baseCookie(), maxAge: 15 * 60 * 1000 });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...baseCookie(),
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return { accessToken };
};

const clearAuthCookies = (res) => {
  res.clearCookie(ACCESS_COOKIE, baseCookie());
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie(), path: '/api/auth' });
};

module.exports = {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  setAuthCookies,
  clearAuthCookies,
};
