const Activity = require('../models/Activity');
const { paginationMeta } = require('../utils/http');

const USER_FIELDS = 'name email avatar role';

/** Append an entry to the audit log. Failures are logged, never thrown, so they can't break the main action. */
async function record({ actor, action, task = null, project = null, targetTitle = '', meta = {} }) {
  try {
    return await Activity.create({
      actor: actor?._id ?? actor,
      action,
      task: task?._id ?? task,
      project: project?._id ?? project,
      targetTitle,
      meta,
    });
  } catch (err) {
    console.error('Failed to record activity', err.message);
    return null;
  }
}

async function listForTask(taskId, { page = 1, limit = 50 } = {}) {
  const filter = { task: taskId };
  const [items, total] = await Promise.all([
    Activity.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('actor', USER_FIELDS)
      .lean(),
    Activity.countDocuments(filter),
  ]);
  return { items: items.map(serialise), meta: paginationMeta({ page, limit, total }) };
}

async function listRecent(projectIds, limit = 10) {
  const filter = projectIds ? { project: { $in: projectIds } } : {};
  const items = await Activity.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('actor', USER_FIELDS)
    .lean();
  return items.map(serialise);
}

const serialise = (a) => ({
  id: String(a._id),
  action: a.action,
  actor: a.actor ? { id: String(a.actor._id), name: a.actor.name, avatar: a.actor.avatar } : null,
  task: a.task ? String(a.task) : null,
  project: a.project ? String(a.project) : null,
  targetTitle: a.targetTitle,
  meta: a.meta,
  createdAt: a.createdAt,
});

module.exports = { record, listForTask, listRecent };
