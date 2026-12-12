const router = require('express').Router();
const ctrl = require('../controllers/task.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const v = require('../validators/task.validators');
const { idParams } = require('../validators/common');

router.use(authenticate);

router.route('/').get(validate({ query: v.list }), ctrl.list).post(validate({ body: v.create }), ctrl.create);

router
  .route('/:id')
  .get(validate({ params: idParams }), ctrl.getById)
  .put(validate({ params: idParams, body: v.update }), ctrl.update)
  .delete(validate({ params: idParams }), ctrl.remove);

router.patch('/:id/status', validate({ params: idParams, body: v.status }), ctrl.changeStatus);

router
  .route('/:id/comments')
  .get(validate({ params: idParams, query: v.commentList }), ctrl.listComments)
  .post(validate({ params: idParams, body: v.comment }), ctrl.addComment);

// Read-only: there is intentionally no write endpoint for activity history.
router.get('/:id/activity', validate({ params: idParams, query: v.commentList }), ctrl.listActivity);

module.exports = router;
