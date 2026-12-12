const router = require('express').Router();
const ctrl = require('../controllers/user.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const v = require('../validators/user.validators');
const { idParams } = require('../validators/common');
const { ROLES } = require('../config/constants');

router.use(authenticate);

// Managers need the directory to add people to projects; only Admins can change accounts.
router.get('/', authorize(ROLES.ADMIN, ROLES.MANAGER), validate({ query: v.list }), ctrl.list);
router.get('/:id', authorize(ROLES.ADMIN, ROLES.MANAGER), validate({ params: idParams }), ctrl.getById);
router.patch('/:id', authorize(ROLES.ADMIN), validate({ params: idParams, body: v.update }), ctrl.update);

module.exports = router;
