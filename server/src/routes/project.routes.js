const router = require('express').Router();
const ctrl = require('../controllers/project.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const v = require('../validators/project.validators');
const { idParams } = require('../validators/common');
const { ROLES } = require('../config/constants');

router.use(authenticate);

router
  .route('/')
  .get(validate({ query: v.list }), ctrl.list)
  .post(authorize(ROLES.ADMIN, ROLES.MANAGER), validate({ body: v.create }), ctrl.create);

router
  .route('/:id')
  .get(validate({ params: idParams }), ctrl.getById)
  // Fine-grained checks (Manager must belong to the project, owner-only delete) live in the service.
  .put(authorize(ROLES.ADMIN, ROLES.MANAGER), validate({ params: idParams, body: v.update }), ctrl.update)
  .delete(authorize(ROLES.ADMIN, ROLES.MANAGER), validate({ params: idParams }), ctrl.remove);

module.exports = router;
