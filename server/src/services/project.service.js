const Project = require('../models/Project');
const Task = require('../models/Task');
const Comment = require('../models/Comment');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const activity = require('./activity.service');
const realtime = require('./realtime');
const access = require('./access.service');
const { ACTIVITY, OPEN_STATUSES } = require('../config/constants');
const { paginationMeta, escapeRegex } = require('../utils/http');

const USER_FIELDS = 'name email avatar role jobTitle';

/** All member ids must be real, active users. */
async function assertUsersExist(ids) {
  if (!ids.length) return;
  const count = await User.countDocuments({ _id: { $in: ids }, isActive: true });
  if (count !== new Set(ids.map(String)).size) {
    throw ApiError.validation([{ field: 'members', message: 'One or more members do not exist or are inactive' }]);
  }
}

/** Attach task statistics for a set of projects in a single aggregate. */
async function withTaskStats(projects) {
  if (!projects.length) return projects;
  const ids = projects.map((p) => p._id);
  const stats = await Task.aggregate([
    { $match: { projectId: { $in: ids } } },
    {
      $group: {
        _id: '$projectId',
        total: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } },
        open: { $sum: { $cond: [{ $in: ['$status', OPEN_STATUSES] }, 1, 0] } },
      },
    },
  ]);
  const byId = new Map(stats.map((s) => [String(s._id), s]));
  return projects.map((p) => {
    const s = byId.get(String(p._id)) || { total: 0, completed: 0, open: 0 };
    const json = typeof p.toJSON === 'function' ? p.toJSON() : p;
    return {
      ...json,
      taskStats: {
        total: s.total,
        completed: s.completed,
        open: s.open,
        progress: s.total ? Math.round((s.completed / s.total) * 100) : 0,
      },
    };
  });
}

async function list(user, { page, limit, search, status, sort, order }) {
  const filter = { ...access.projectScope(user) };
  if (status) filter.status = status;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$and = [{ $or: [{ name: rx }, { description: rx }] }];
  }

  const [items, total] = await Promise.all([
    Project.find(filter)
      .sort({ [sort]: order === 'asc' ? 1 : -1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('owner', USER_FIELDS)
      .populate('members', USER_FIELDS),
    Project.countDocuments(filter),
  ]);

  return { items: await withTaskStats(items), meta: paginationMeta({ page, limit, total }) };
}

async function getById(user, id) {
  const project = await access.loadProjectForUser(user, id);
  await project.populate([
    { path: 'owner', select: USER_FIELDS },
    { path: 'members', select: USER_FIELDS },
  ]);
  const [withStats] = await withTaskStats([project]);
  return { ...withStats, permissions: { canManage: access.canManageProject(user, project) } };
}

async function create(user, data) {
  const members = [...new Set([String(user._id), ...(data.members || []).map(String)])];
  await assertUsersExist(members);

  const project = await Project.create({ ...data, owner: user._id, members });
  await activity.record({
    actor: user,
    action: ACTIVITY.PROJECT_CREATED,
    project,
    targetTitle: project.name,
  });
  return getById(user, project._id);
}

async function update(user, id, data) {
  const project = await access.loadProjectForUser(user, id);
  access.assertCanManageProject(user, project);

  if (data.startDate !== undefined || data.dueDate !== undefined) {
    const start = data.startDate !== undefined ? data.startDate : project.startDate;
    const due = data.dueDate !== undefined ? data.dueDate : project.dueDate;
    if (start && due && due < start) {
      throw ApiError.validation([{ field: 'dueDate', message: 'Due date must be on or after the start date' }]);
    }
  }

  const before = project.members.map(String);
  if (data.members) {
    const next = new Set(data.members.map(String));
    next.add(String(project.owner)); // owner can never be removed
    data.members = [...next];
    await assertUsersExist(data.members);

    const removed = before.filter((m) => !next.has(m));
    if (removed.length) {
      // Unassign open tasks belonging to removed members so nothing is assigned to a non-member.
      await Task.updateMany(
        { projectId: project._id, assignedTo: { $in: removed }, status: { $in: OPEN_STATUSES } },
        { $set: { assignedTo: null } }
      );
    }
  }

  Object.assign(project, data);
  await project.save();

  const after = project.members.map(String);
  const added = after.filter((m) => !before.includes(m));
  const removed = before.filter((m) => !after.includes(m));
  await Promise.all([
    activity.record({
      actor: user,
      action: ACTIVITY.PROJECT_UPDATED,
      project,
      targetTitle: project.name,
      meta: { fields: Object.keys(data).filter((k) => k !== 'members') },
    }),
    ...added.map((m) =>
      activity.record({ actor: user, action: ACTIVITY.PROJECT_MEMBER_ADDED, project, targetTitle: project.name, meta: { userId: m } })
    ),
    ...removed.map((m) =>
      activity.record({ actor: user, action: ACTIVITY.PROJECT_MEMBER_REMOVED, project, targetTitle: project.name, meta: { userId: m } })
    ),
  ]);

  realtime.emitToProject(project._id, 'project:updated', { projectId: String(project._id) });
  return getById(user, project._id);
}

/**
 * Delete a project and everything that hangs off it.
 * Children are removed first so a failure never leaves orphaned tasks pointing at a missing project.
 * Activity history is kept (it is an audit log) and still references the project title.
 */
async function remove(user, id) {
  const project = await access.loadProjectForUser(user, id);
  const isOwnerManager = user.role === 'Manager' && String(project.owner) === String(user._id);
  if (!access.isAdmin(user) && !isOwnerManager) {
    throw ApiError.forbidden('Only an Admin or the Manager who owns this project can delete it');
  }

  const taskIds = await Task.find({ projectId: project._id }).distinct('_id');
  await Comment.deleteMany({ task: { $in: taskIds } });
  const { deletedCount } = await Task.deleteMany({ projectId: project._id });
  await project.deleteOne();

  realtime.emitToProject(project._id, 'project:deleted', { projectId: String(project._id) });
  return { id: String(project._id), deletedTasks: deletedCount };
}

module.exports = { list, getById, create, update, remove };
