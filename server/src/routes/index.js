const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { dashboard } = require('../controllers/user.controller');

router.get('/health', (_req, res) => res.json({ success: true, data: { status: 'ok', time: new Date().toISOString() } }));
router.use('/auth', require('./auth.routes'));
router.use('/projects', require('./project.routes'));
router.use('/tasks', require('./task.routes'));
router.use('/users', require('./user.routes'));
router.get('/dashboard', authenticate, dashboard);

module.exports = router;
