const Project = require('../models/Project');
const Task = require('../models/Task');
const User = require('../models/User');
const access = require('./access.service');
const activity = require('./activity.service');
const { OPEN_STATUSES, TASK_STATUS_LIST, PRIORITY_LIST } = require('../config/constants');

const zeroMap = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));

async function countBy(match, field, keys) {
  const rows = await Task.aggregate([{ $match: match }, { $group: { _id: `$${field}`, count: { $sum: 1 } } }]);
  const out = zeroMap(keys);
  rows.forEach((r) => {
    if (r._id in out) out[r._id] = r.count;
  });
  return out;
}

async function getSummary(user) {
  const now = new Date();
  const inTwoWeeks = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const projectIds = await access.accessibleProjectIds(user);
  const projectScope = projectIds ? { _id: { $in: projectIds } } : {};
  const taskScope = projectIds ? { projectId: { $in: projectIds } } : {};
  const mine = { ...taskScope, assignedTo: user._id };

  const [totalProjects, activeProjects, myOpenTasks, myOverdueTasks, myByStatus, myByPriority, upcoming] =
    await Promise.all([
      Project.countDocuments(projectScope),
      Project.countDocuments({ ...projectScope, status: 'Active' }),
      Task.countDocuments({ ...mine, status: { $in: OPEN_STATUSES } }),
      Task.countDocuments({ ...mine, status: { $in: OPEN_STATUSES }, dueDate: { $lt: now, $ne: null } }),
      countBy(mine, 'status', TASK_STATUS_LIST),
      countBy({ ...mine, status: { $in: OPEN_STATUSES } }, 'priority', PRIORITY_LIST),
      Task.find({ ...mine, status: { $in: OPEN_STATUSES }, dueDate: { $ne: null, $lte: inTwoWeeks } })
        .sort({ dueDate: 1 })
        .limit(6)
        .populate('projectId', 'name')
        .lean(),
    ]);

  const summary = {
    cards: { totalProjects, activeProjects, myOpenTasks, overdueTasks: myOverdueTasks },
    mine: { byStatus: myByStatus, byPriority: myByPriority },
    upcoming: upcoming.map((t) => ({
      id: String(t._id),
      title: t.title,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate,
      overdue: t.dueDate < now,
      project: t.projectId ? { id: String(t.projectId._id), name: t.projectId.name } : null,
    })),
    team: null,
  };

  // Team-level view only for roles authorised to see it, limited to projects they can access.
  if (access.isManagerOrAdmin(user)) {
    const [teamByStatus, teamByPriority, teamOverdue, workload, recentActivity] = await Promise.all([
      countBy(taskScope, 'status', TASK_STATUS_LIST),
      countBy({ ...taskScope, status: { $in: OPEN_STATUSES } }, 'priority', PRIORITY_LIST),
      Task.countDocuments({ ...taskScope, status: { $in: OPEN_STATUSES }, dueDate: { $lt: now, $ne: null } }),
      Task.aggregate([
        { $match: { ...taskScope, assignedTo: { $ne: null } } },
        {
          $group: {
            _id: '$assignedTo',
            open: { $sum: { $cond: [{ $in: ['$status', OPEN_STATUSES] }, 1, 0] } },
            completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } },
            overdue: {
              $sum: {
                $cond: [
                  { $and: [{ $in: ['$status', OPEN_STATUSES] }, { $ne: ['$dueDate', null] }, { $lt: ['$dueDate', now] }] },
                  1,
                  0,
                ],
              },
            },
          },
        },
        { $sort: { open: -1 } },
        { $limit: 10 },
      ]),
      activity.listRecent(projectIds, 8),
    ]);
    const users = await User.find({ _id: { $in: workload.map((w) => w._id) } }).select('name avatar role').lean();
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    summary.team = {
      byStatus: teamByStatus,
      byPriority: teamByPriority,
      overdueTasks: teamOverdue,
      workload: workload.map((w) => {
        const u = userMap.get(String(w._id));
        return {
          user: u ? { id: String(u._id), name: u.name, avatar: u.avatar, role: u.role } : { id: String(w._id), name: 'Unknown' },
          open: w.open,
          completed: w.completed,
          overdue: w.overdue,
        };
      }),
      recentActivity,
    };
  }

  return summary;
}

module.exports = { getSummary };
