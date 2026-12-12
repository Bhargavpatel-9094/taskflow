const userService = require('../services/user.service');
const dashboardService = require('../services/dashboard.service');
const { asyncHandler, sendSuccess } = require('../utils/http');

const list = asyncHandler(async (req, res) => {
  const { items, meta } = await userService.list(req.validated.query);
  return sendSuccess(res, items, { meta });
});

const getById = asyncHandler(async (req, res) => sendSuccess(res, await userService.getById(req.validated.params.id)));

const update = asyncHandler(async (req, res) =>
  sendSuccess(res, await userService.update(req.user, req.validated.params.id, req.validated.body), {
    message: 'User updated',
  })
);

const dashboard = asyncHandler(async (req, res) => sendSuccess(res, await dashboardService.getSummary(req.user)));

module.exports = { list, getById, update, dashboard };
