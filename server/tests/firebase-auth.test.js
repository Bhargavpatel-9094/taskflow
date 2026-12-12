process.env.NODE_ENV = 'test';
process.env.FIREBASE_PROJECT_ID = 'taskflow-test';

jest.mock('firebase-admin/app', () => ({
  getApps: jest.fn(() => []),
  initializeApp: jest.fn((options, name) => ({ name, options })),
}));
jest.mock('firebase-admin/auth', () => ({ getAuth: jest.fn() }));

const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { verifyGoogle } = require('../src/services/social.service');

const verifyIdToken = jest.fn();
const auth = { verifyIdToken };

beforeEach(() => {
  jest.clearAllMocks();
  getApps.mockReturnValue([]);
  getAuth.mockReturnValue(auth);
});

describe('Firebase Google token verification', () => {
  it('verifies tokens against this Firebase project and returns a Google profile', async () => {
    verifyIdToken.mockResolvedValue({
      uid: 'firebase-user-1',
      email: 'User@Example.com',
      email_verified: true,
      name: 'Firebase User',
      picture: 'https://example.com/avatar.png',
      firebase: { sign_in_provider: 'google.com' },
    });

    await expect(verifyGoogle('firebase-id-token')).resolves.toEqual({
      providerId: 'firebase-user-1',
      email: 'user@example.com',
      name: 'Firebase User',
      avatar: 'https://example.com/avatar.png',
    });
    expect(initializeApp).toHaveBeenCalledWith({ projectId: 'taskflow-test' }, 'taskflow-google-auth');
    expect(verifyIdToken).toHaveBeenCalledWith('firebase-id-token');
  });

  it('rejects a valid Firebase token from a non-Google provider', async () => {
    verifyIdToken.mockResolvedValue({
      uid: 'firebase-user-2',
      email: 'user@example.com',
      email_verified: true,
      firebase: { sign_in_provider: 'password' },
    });

    await expect(verifyGoogle('firebase-id-token')).rejects.toThrow('Google authentication failed');
  });

  it('rejects Firebase tokens that have no verified email', async () => {
    verifyIdToken.mockResolvedValue({
      uid: 'firebase-user-3',
      email: 'user@example.com',
      email_verified: false,
      firebase: { sign_in_provider: 'google.com' },
    });

    await expect(verifyGoogle('firebase-id-token')).rejects.toThrow('Your Google account email is not verified');
  });

  it('returns an authentication error for an invalid or expired token', async () => {
    verifyIdToken.mockRejectedValue(Object.assign(new Error('expired'), { code: 'auth/id-token-expired' }));

    await expect(verifyGoogle('expired-token')).rejects.toThrow('Google authentication failed');
  });
});
