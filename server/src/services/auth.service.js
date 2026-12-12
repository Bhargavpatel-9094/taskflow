const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const social = require('./social.service');
const { verifyRefreshToken } = require('../utils/tokens');

async function register({ name, email, password }) {
  const exists = await User.exists({ email });
  if (exists) throw ApiError.conflict('An account with this email already exists');
  const user = await User.create({ name, email, password, providers: ['local'] });
  return user;
}

async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+password');
  // Same message for unknown email and wrong password to avoid user enumeration.
  const valid = user && (await user.comparePassword(password));
  if (!valid) {
    if (user && !user.password) {
      throw ApiError.unauthorized(
        'This account uses Google or Facebook sign-in. Use that option, or set a password from your profile.'
      );
    }
    throw ApiError.unauthorized('Invalid email or password');
  }
  if (!user.isActive) throw ApiError.forbidden('Your account has been disabled. Contact an administrator.');
  user.lastLoginAt = new Date();
  await user.save();
  return user;
}

/**
 * Find-or-create a user from a verified social profile.
 * Matches by provider id first, then links to an existing account with the same (verified) email.
 */
async function socialLogin(provider, profile) {
  const idField = provider === 'google' ? 'googleId' : 'facebookId';
  let user = await User.findOne({ [idField]: profile.providerId });

  if (!user) {
    user = await User.findOne({ email: profile.email });
    if (user) {
      user[idField] = profile.providerId;
    } else {
      user = new User({ name: profile.name, email: profile.email, [idField]: profile.providerId });
    }
  }
  if (!user.isActive) throw ApiError.forbidden('Your account has been disabled. Contact an administrator.');

  if (!user.providers.includes(provider)) user.providers.push(provider);
  if (!user.avatar && profile.avatar) user.avatar = profile.avatar;
  user.lastLoginAt = new Date();
  await user.save();
  return user;
}

const googleLogin = async (credential) => socialLogin('google', await social.verifyGoogle(credential));
const facebookLogin = async (accessToken) =>
  socialLogin('facebook', await social.verifyFacebook(accessToken));

/** Validate a refresh token and return its user (rotation happens in the controller). */
async function refresh(token) {
  if (!token) throw ApiError.unauthorized('No refresh token');
  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    throw ApiError.unauthorized('Session expired, please log in again');
  }
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive || user.tokenVersion !== payload.v) {
    throw ApiError.unauthorized('Session expired, please log in again');
  }
  return user;
}

/** Invalidate every outstanding refresh token for the user. */
async function revokeSessions(userId) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}

async function updateProfile(userId, updates) {
  const user = await User.findById(userId).select('+password');
  if (!user) throw ApiError.notFound('User not found');

  const { currentPassword, newPassword, ...rest } = updates;
  Object.assign(user, rest);

  if (newPassword) {
    // Social-only accounts may set a first password without a current one.
    if (user.password) {
      if (!currentPassword || !(await user.comparePassword(currentPassword))) {
        throw ApiError.validation([{ field: 'currentPassword', message: 'Current password is incorrect' }]);
      }
    }
    user.password = newPassword;
    if (!user.providers.includes('local')) user.providers.push('local');
  }
  await user.save();
  return { user, passwordChanged: Boolean(newPassword) };
}

module.exports = { register, login, googleLogin, facebookLogin, refresh, revokeSessions, updateProfile };
