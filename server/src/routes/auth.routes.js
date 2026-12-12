const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const ctrl = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const { authenticate, optionalAuthenticate } = require('../middleware/auth');
const v = require('../validators/auth.validators');
const env = require('../config/env');

// Brute-force protection on credential endpoints.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isTest ? 1000 : 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, error: { code: 'TOO_MANY_REQUESTS', message: 'Too many attempts, try again later' } },
});

router.get('/providers', ctrl.providers);
router.post('/register', authLimiter, validate({ body: v.register }), ctrl.register);
router.post('/login', authLimiter, validate({ body: v.login }), ctrl.login);
router.post('/google', authLimiter, validate({ body: v.google }), ctrl.google);
router.post('/facebook', authLimiter, validate({ body: v.facebook }), ctrl.facebook);
router.post('/refresh', ctrl.refresh);
router.post('/logout', optionalAuthenticate, ctrl.logout);
router.get('/me', authenticate, ctrl.me);
router.put('/profile', authenticate, validate({ body: v.profile }), ctrl.updateProfile);

module.exports = router;
