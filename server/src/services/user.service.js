const User = require('../models/User');
const Project = require('../models/Project');
const Task = require('../models/Task');
const ApiError = require('../utils/ApiError');
const { ROLES, OPEN_STATUSES } = require('../config/constants');
const { paginationMeta, escapeRegex } = require('../utils/http');

async function list({ page, limit, search, role, isActive, sort, order }) {
  const filter = {};
  if (role) filter.role = role;
  if (isActive !== undefined) filter.isActive = isActive;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const [items, total] = await Promise.all([
    User.find(filter)
      .sort({ [sort]: order === 'asc' ? 1 : -1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  // Attach open task counts for the page in one query.
  const counts = await Task.aggregate([
    { $match: { assignedTo: { $in: items.map((u) => u._id) }, status: { $in: OPEN_STATUSES } } },
    { $group: { _id: '$assignedTo', open: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.open]));

  return {
    items: items.map((u) => ({ ...u.toJSON(), openTasks: countMap.get(u.id) || 0 })),
    meta: paginationMeta({ page, limit, total }),
  };
}

/** Admin-only: change role or activate/deactivate an account. */
async function update(actor, id, { role, isActive }) {
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  if (String(user._id) === String(actor._id)) {
    throw ApiError.businessRule('You cannot change your own role or status');
  }

  // Never leave the system without an active admin.
  const losingAdmin = user.role === ROLES.ADMIN && ((role && role !== ROLES.ADMIN) || isActive === false);
  if (losingAdmin) {
    const admins = await User.countDocuments({ role: ROLES.ADMIN, isActive: true });
    if (admins <= 1) throw ApiError.businessRule('At least one active Admin is required');
  }

  const sessionsChange = (role && role !== user.role) || isActive === false;
  if (role) user.role = role;
  if (isActive !== undefined) user.isActive = isActive;
  if (sessionsChange) user.tokenVersion += 1; // force re-login with new permissions

  await user.save();
  return user.toJSON();
}

async function getById(id) {
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  const projects = await Project.countDocuments({ $or: [{ owner: id }, { members: id }] });
  return { ...user.toJSON(), projects };
}

module.exports = { list, update, getById };
