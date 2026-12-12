const taskService = require('../services/task.service');
const { asyncHandler, sendSuccess } = require('../utils/http');

const list = asyncHandler(async (req, res) => {
  const { items, meta } = await taskService.list(req.user, req.validated.query);
  return sendSuccess(res, items, { meta });
});

const getById = asyncHandler(async (req, res) =>
  sendSuccess(res, await taskService.getById(req.user, req.validated.params.id))
);

const create = asyncHandler(async (req, res) =>
  sendSuccess(res, await taskService.create(req.user, req.validated.body), { status: 201, message: 'Task created' })
);

const update = asyncHandler(async (req, res) =>
  sendSuccess(res, await taskService.update(req.user, req.validated.params.id, req.validated.body), {
    message: 'Task updated',
  })
);

const changeStatus = asyncHandler(async (req, res) =>
  sendSuccess(res, await taskService.changeStatus(req.user, req.validated.params.id, req.validated.body), {
    message: 'Status updated',
  })
);

const remove = asyncHandler(async (req, res) =>
  sendSuccess(res, await taskService.remove(req.user, req.validated.params.id), { message: 'Task deleted' })
);

const addComment = asyncHandler(async (req, res) =>
  sendSuccess(res, await taskService.addComment(req.user, req.validated.params.id, req.validated.body), {
    status: 201,
  })
);

const listComments = asyncHandler(async (req, res) => {
  const { items, meta } = await taskService.listComments(req.user, req.validated.params.id, req.validated.query);
  return sendSuccess(res, items, { meta });
});

const listActivity = asyncHandler(async (req, res) => {
  const { items, meta } = await taskService.listActivity(req.user, req.validated.params.id, req.validated.query);
  return sendSuccess(res, items, { meta });
});

module.exports = { list, getById, create, update, changeStatus, remove, addComment, listComments, listActivity };
