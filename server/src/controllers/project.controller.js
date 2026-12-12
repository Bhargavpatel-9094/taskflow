const projectService = require('../services/project.service');
const { asyncHandler, sendSuccess } = require('../utils/http');

const list = asyncHandler(async (req, res) => {
  const { items, meta } = await projectService.list(req.user, req.validated.query);
  return sendSuccess(res, items, { meta });
});

const getById = asyncHandler(async (req, res) =>
  sendSuccess(res, await projectService.getById(req.user, req.validated.params.id))
);

const create = asyncHandler(async (req, res) =>
  sendSuccess(res, await projectService.create(req.user, req.validated.body), {
    status: 201,
    message: 'Project created',
  })
);

const update = asyncHandler(async (req, res) =>
  sendSuccess(res, await projectService.update(req.user, req.validated.params.id, req.validated.body), {
    message: 'Project updated',
  })
);

const remove = asyncHandler(async (req, res) =>
  sendSuccess(res, await projectService.remove(req.user, req.validated.params.id), {
    message: 'Project and its tasks were deleted',
  })
);

module.exports = { list, getById, create, update, remove };
