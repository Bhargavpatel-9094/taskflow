const mongoose = require('mongoose');
const Task = require('../models/Task');
const Comment = require('../models/Comment');
const ApiError = require('../utils/ApiError');
const activity = require('./activity.service');
const realtime = require('./realtime');
const access = require('./access.service');
const {
  ACTIVITY,
  OPEN_STATUSES,
  PRIORITY_LIST,
  STATUS_TRANSITIONS,
  TASK_STATUS,
  TASK_STATUS_LIST,
} = require('../config/constants');
const { paginationMeta, escapeRegex } = require('../utils/http');

const USER_FIELDS = 'name email avatar role';
const POPULATE = [
  { path: 'assignedTo', select: USER_FIELDS },
  { path: 'createdBy', select: USER_FIELDS },
  { path: 'projectId', select: 'name status owner members' },
];

const sameId = (a, b) => String(a?._id ?? a ?? '') === String(b?._id ?? b ?? '');

/* ------------------------------------------------------------------ */
/* Permissions                                                         */
/* ------------------------------------------------------------------ */

function permissionsFor(user, task, project) {
  const manage = access.canManageProject(user, project);
  const isCreator = sameId(task.createdBy, user._id);
  const isAssignee = sameId(task.assignedTo, user._id);
  return {
    canEdit: manage || isCreator || isAssignee,
    canChangeStatus: manage || isCreator || isAssignee,
    canReassign: manage,
    canDelete: manage || isCreator,
    canComment: true,
  };
}

/** Load a task plus its project and verify the user is allowed to see it. */
async function loadTaskWithAccess(user, taskId) {
  const task = await Task.findById(taskId);
  if (!task) throw ApiError.notFound('Task not found');
  const project = await access.loadProjectForUser(user, task.projectId);
  return { task, project, perms: permissionsFor(user, task, project) };
}

function assertAssignable(project, userId) {
  if (userId && !project.hasMember(userId)) {
    throw ApiError.businessRule('Tasks can only be assigned to members of the project', [
      { field: 'assignedTo', message: 'User is not a member of this project' },
    ]);
  }
}

function assertProjectWritable(project) {
  if (['Archived', 'Completed'].includes(project.status)) {
    throw ApiError.businessRule(`Tasks cannot be changed in a project that is ${project.status}`);
  }
}

/**
 * Status workflow + completion business rules.
 * - Only the edges in STATUS_TRANSITIONS are allowed.
 * - Completed requires: coming from Review, an assignee who is still a project member,
 *   and the actor being that assignee or a Manager/Admin of the project.
 */
function assertStatusChange(user, task, project, nextStatus) {
  if (task.status === nextStatus) return;
  const allowed = STATUS_TRANSITIONS[task.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw ApiError.businessRule(
      `Cannot move a task from "${task.status}" to "${nextStatus}". Allowed: ${allowed.join(', ') || 'none'}`,
      [{ field: 'status', message: `Allowed next statuses: ${allowed.join(', ')}` }]
    );
  }
  if (nextStatus === TASK_STATUS.COMPLETED) {
    const problems = [];
    if (!task.assignedTo) problems.push('Task must be assigned before it can be completed');
    else if (!project.hasMember(task.assignedTo)) problems.push('The assignee is no longer a project member');
    if (!access.canManageProject(user, project) && !sameId(task.assignedTo, user._id)) {
      problems.push('Only the assignee or a project Manager/Admin can complete this task');
    }
    if (problems.length) {
      throw ApiError.businessRule(
        'Task cannot be marked Completed',
        problems.map((message) => ({ field: 'status', message }))
      );
    }
  }
}

async function nextPosition(projectId, status) {
  const last = await Task.findOne({ projectId, status }).sort({ position: -1 }).select('position').lean();
  return (last?.position ?? 0) + 1000;
}

const populateTask = async (task) => {
  await task.populate(POPULATE);
  return task.toJSON();
};

const broadcast = (task, type) =>
  realtime.emitToProject(task.projectId?._id ?? task.projectId, 'task:changed', {
    type,
    taskId: String(task._id ?? task.id),
    projectId: String(task.projectId?._id ?? task.projectId),
  });

/* ------------------------------------------------------------------ */
/* Queries                                                             */
/* ------------------------------------------------------------------ */

async function buildFilter(user, q) {
  const filter = {};
  if (q.projectId) {
    await access.loadProjectForUser(user, q.projectId); // throws if no access
    filter.projectId = new mongoose.Types.ObjectId(q.projectId);
  } else {
    const ids = await access.accessibleProjectIds(user);
    if (ids) filter.projectId = { $in: ids };
  }

  if (q.assignedTo === 'me') filter.assignedTo = user._id;
  else if (q.assignedTo === 'unassigned') filter.assignedTo = null;
  else if (q.assignedTo) filter.assignedTo = new mongoose.Types.ObjectId(q.assignedTo);

  if (q.status?.length) filter.status = { $in: q.status };
  if (q.priority?.length) filter.priority = { $in: q.priority };
  if (q.label) filter.labels = q.label;

  const due = {};
  if (q.dueFrom) due.$gte = q.dueFrom;
  if (q.dueTo) due.$lte = q.dueTo;
  if (q.overdue) {
    due.$lt = new Date();
    filter.status = { $in: (q.status?.length ? q.status : OPEN_STATUSES).filter((s) => OPEN_STATUSES.includes(s)) };
  }
  if (Object.keys(due).length) filter.dueDate = { ...due, $ne: null };

  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ title: rx }, { description: rx }, { labels: rx }];
  }
  return filter;
}

async function list(user, q) {
  const filter = await buildFilter(user, q);
  const dir = q.order === 'asc' ? 1 : -1;

  // priority/status are enums, so sort by their logical rank rather than alphabetically.
  // Tasks without a due date always sort last when ordering by dueDate.
  const sortStage = {
    priority: { priorityRank: dir },
    status: { statusRank: dir },
    dueDate: { hasDue: -1, dueDate: dir },
  }[q.sort] || { [q.sort]: dir };

  const [result] = await Task.aggregate([
    { $match: filter },
    {
      $addFields: {
        priorityRank: { $indexOfArray: [PRIORITY_LIST, '$priority'] },
        statusRank: { $indexOfArray: [TASK_STATUS_LIST, '$status'] },
        hasDue: { $cond: [{ $ifNull: ['$dueDate', false] }, 1, 0] },
      },
    },
    { $sort: { ...sortStage, _id: 1 } },
    {
      $facet: {
        items: [{ $skip: (q.page - 1) * q.limit }, { $limit: q.limit }, { $project: { priorityRank: 0, statusRank: 0, hasDue: 0 } }],
        total: [{ $count: 'count' }],
      },
    },
  ]);

  const docs = result.items.map((raw) => Task.hydrate(raw));
  await Task.populate(docs, POPULATE);
  return {
    items: docs.map((d) => d.toJSON()),
    meta: paginationMeta({ page: q.page, limit: q.limit, total: result.total[0]?.count ?? 0 }),
  };
}

async function getById(user, id) {
  const { task, perms } = await loadTaskWithAccess(user, id);
  return { ...(await populateTask(task)), permissions: perms };
}

/* ------------------------------------------------------------------ */
/* Commands                                                            */
/* ------------------------------------------------------------------ */

async function create(user, data) {
  const project = await access.loadProjectForUser(user, data.projectId);
  assertProjectWritable(project);

  const manage = access.canManageProject(user, project);
  if (data.assignedTo && !manage && !sameId(data.assignedTo, user._id)) {
    throw ApiError.forbidden('Only Managers and Admins can assign tasks to other people');
  }
  assertAssignable(project, data.assignedTo);

  const status = data.status || TASK_STATUS.TODO;
  const task = await Task.create({
    ...data,
    status,
    assignedTo: data.assignedTo || null,
    createdBy: user._id,
    position: await nextPosition(project._id, status),
  });

  await activity.record({ actor: user, action: ACTIVITY.TASK_CREATED, task, project, targetTitle: task.title });
  if (task.assignedTo) {
    await activity.record({
      actor: user,
      action: ACTIVITY.TASK_ASSIGNED,
      task,
      project,
      targetTitle: task.title,
      meta: { to: String(task.assignedTo) },
    });
    realtime.emitToUser(task.assignedTo, 'task:assigned', { taskId: task.id, title: task.title });
  }
  broadcast(task, 'created');
  return getById(user, task._id);
}

/** Shared by PUT and PATCH /status: applies changes and writes the audit trail. */
async function applyChanges(user, task, project, perms, data) {
  const events = [];

  if (data.assignedTo !== undefined && !sameId(data.assignedTo, task.assignedTo)) {
    // Members may only pick up an unassigned task for themselves.
    const selfPickup = !task.assignedTo && sameId(data.assignedTo, user._id);
    if (!perms.canReassign && !selfPickup) {
      throw ApiError.forbidden('Only Managers and Admins can reassign tasks');
    }
    assertAssignable(project, data.assignedTo);
    events.push({
      action: ACTIVITY.TASK_ASSIGNED,
      meta: { from: task.assignedTo ? String(task.assignedTo) : null, to: data.assignedTo ? String(data.assignedTo) : null },
    });
    task.assignedTo = data.assignedTo || null;
  }

  if (data.status !== undefined && data.status !== task.status) {
    assertStatusChange(user, task, project, data.status);
    events.push({ action: ACTIVITY.TASK_STATUS_CHANGED, meta: { from: task.status, to: data.status } });
    task.completedAt = data.status === TASK_STATUS.COMPLETED ? new Date() : null;
    task.status = data.status;
    if (data.position === undefined) task.position = await nextPosition(task.projectId, data.status);
  }
  if (data.position !== undefined) task.position = data.position;

  if (data.priority !== undefined && data.priority !== task.priority) {
    events.push({ action: ACTIVITY.TASK_PRIORITY_CHANGED, meta: { from: task.priority, to: data.priority } });
    task.priority = data.priority;
  }

  const changedFields = [];
  for (const field of ['title', 'description', 'dueDate', 'labels']) {
    if (data[field] === undefined) continue;
    const before = JSON.stringify(task[field] ?? null);
    const after = JSON.stringify(data[field] ?? null);
    if (before !== after) {
      task[field] = data[field];
      changedFields.push(field);
    }
  }
  if (changedFields.length) events.push({ action: ACTIVITY.TASK_UPDATED, meta: { fields: changedFields } });

  await task.save();
  await Promise.all(
    events.map((e) => activity.record({ actor: user, task, project, targetTitle: task.title, ...e }))
  );
  if (events.some((e) => e.action === ACTIVITY.TASK_ASSIGNED) && task.assignedTo) {
    realtime.emitToUser(task.assignedTo, 'task:assigned', { taskId: task.id, title: task.title });
  }
  broadcast(task, 'updated');
}

async function update(user, id, data) {
  const { task, project, perms } = await loadTaskWithAccess(user, id);
  if (!perms.canEdit) throw ApiError.forbidden('You can only edit tasks you created or are assigned to');
  assertProjectWritable(project);
  await applyChanges(user, task, project, perms, data);
  return getById(user, id);
}

async function changeStatus(user, id, { status, position }) {
  const { task, project, perms } = await loadTaskWithAccess(user, id);
  if (!perms.canChangeStatus) {
    throw ApiError.forbidden('You can only change the status of tasks you created or are assigned to');
  }
  assertProjectWritable(project);
  await applyChanges(user, task, project, perms, { status, position });
  return getById(user, id);
}

async function remove(user, id) {
  const { task, project, perms } = await loadTaskWithAccess(user, id);
  if (!perms.canDelete) throw ApiError.forbidden('Only the creator or a project Manager/Admin can delete this task');

  await Comment.deleteMany({ task: task._id });
  await task.deleteOne();
  await activity.record({ actor: user, action: ACTIVITY.TASK_DELETED, task, project, targetTitle: task.title });
  broadcast(task, 'deleted');
  return { id: String(task._id) };
}

/* ------------------------------------------------------------------ */
/* Comments & activity                                                 */
/* ------------------------------------------------------------------ */

async function addComment(user, taskId, { body }) {
  const { task, project } = await loadTaskWithAccess(user, taskId);
  const comment = await Comment.create({ task: task._id, author: user._id, body });
  await activity.record({
    actor: user,
    action: ACTIVITY.COMMENT_ADDED,
    task,
    project,
    targetTitle: task.title,
    meta: { commentId: comment.id },
  });
  await comment.populate('author', USER_FIELDS);
  realtime.emitToProject(project._id, 'comment:added', { taskId: String(task._id) });
  return comment.toJSON();
}

async function listComments(user, taskId, { page, limit }) {
  await loadTaskWithAccess(user, taskId);
  const filter = { task: taskId };
  const [items, total] = await Promise.all([
    Comment.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('author', USER_FIELDS),
    Comment.countDocuments(filter),
  ]);
  return { items: items.map((c) => c.toJSON()), meta: paginationMeta({ page, limit, total }) };
}

async function listActivity(user, taskId, query) {
  await loadTaskWithAccess(user, taskId);
  return activity.listForTask(taskId, query);
}

module.exports = {
  list,
  getById,
  create,
  update,
  changeStatus,
  remove,
  addComment,
  listComments,
  listActivity,
  permissionsFor,
  // exported for unit tests
  _internal: { assertStatusChange },
};
