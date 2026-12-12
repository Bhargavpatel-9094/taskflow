const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { ACCESS_COOKIE, verifyAccessToken } = require('../utils/tokens');

/** Read the access token from the httpOnly cookie, or an Authorization: Bearer header (API clients). */
const extractToken = (req) => {
  if (req.cookies?.[ACCESS_COOKIE]) return req.cookies[ACCESS_COOKIE];
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7);
  return null;
};

const authenticate = async (req, _res, next) => {
  try {
    const token = extractToken(req);
    if (!token) throw ApiError.unauthorized();

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      throw ApiError.unauthorized(
        err.name === 'TokenExpiredError' ? 'Session expired' : 'Invalid authentication token'
      );
    }

    // Load fresh user so role changes / deactivation take effect immediately.
    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) throw ApiError.unauthorized('Account not found or disabled');

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
};

/** Like authenticate, but never fails: attaches req.user when a valid token is present. */
const optionalAuthenticate = (req, res, next) => authenticate(req, res, () => next());

/** Role gate. Usage: authorize('Admin', 'Manager') */
const authorize = (...roles) => (req, _res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (!roles.includes(req.user.role)) return next(ApiError.forbidden());
  return next();
};

module.exports = { authenticate, optionalAuthenticate, authorize, extractToken };
