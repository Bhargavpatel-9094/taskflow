const { z } = require('./common');

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

const email = z.string().trim().toLowerCase().email('Enter a valid email address');

const register = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email,
  password,
});

const login = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

const google = z.object({ credential: z.string().min(10, 'Google credential is required') });
const facebook = z.object({ accessToken: z.string().min(10, 'Facebook access token is required') });

const profile = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    jobTitle: z.string().trim().max(80).optional(),
    avatar: z.union([z.string().trim().url('Avatar must be a valid URL'), z.literal('')]).optional(),
    currentPassword: z.string().optional(),
    newPassword: password.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' })
  .refine((v) => !v.newPassword || v.newPassword !== v.currentPassword, {
    message: 'New password must be different from the current password',
    path: ['newPassword'],
  });

module.exports = { register, login, google, facebook, profile };
