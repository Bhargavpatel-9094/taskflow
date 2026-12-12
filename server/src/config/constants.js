const ROLES = Object.freeze({ ADMIN: 'Admin', MANAGER: 'Manager', MEMBER: 'Member' });
const ROLE_LIST = Object.values(ROLES);

const TASK_STATUS = Object.freeze({
  TODO: 'Todo',
  IN_PROGRESS: 'In Progress',
  REVIEW: 'Review',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
});
const TASK_STATUS_LIST = Object.values(TASK_STATUS);
const OPEN_STATUSES = [TASK_STATUS.TODO, TASK_STATUS.IN_PROGRESS, TASK_STATUS.REVIEW];

/**
 * Status workflow. A task may only move along these edges.
 * Completed is reachable only from Review, so work is always reviewed first.
 */
const STATUS_TRANSITIONS = Object.freeze({
  [TASK_STATUS.TODO]: [TASK_STATUS.IN_PROGRESS, TASK_STATUS.CANCELLED],
  [TASK_STATUS.IN_PROGRESS]: [TASK_STATUS.TODO, TASK_STATUS.REVIEW, TASK_STATUS.CANCELLED],
  [TASK_STATUS.REVIEW]: [TASK_STATUS.IN_PROGRESS, TASK_STATUS.COMPLETED, TASK_STATUS.CANCELLED],
  [TASK_STATUS.COMPLETED]: [TASK_STATUS.IN_PROGRESS],
  [TASK_STATUS.CANCELLED]: [TASK_STATUS.TODO],
});

const PRIORITY_LIST = ['Low', 'Medium', 'High', 'Critical'];

const PROJECT_STATUS_LIST = ['Planning', 'Active', 'On Hold', 'Completed', 'Archived'];

const ACTIVITY = Object.freeze({
  PROJECT_CREATED: 'project.created',
  PROJECT_UPDATED: 'project.updated',
  PROJECT_MEMBER_ADDED: 'project.member_added',
  PROJECT_MEMBER_REMOVED: 'project.member_removed',
  TASK_CREATED: 'task.created',
  TASK_UPDATED: 'task.updated',
  TASK_ASSIGNED: 'task.assigned',
  TASK_STATUS_CHANGED: 'task.status_changed',
  TASK_PRIORITY_CHANGED: 'task.priority_changed',
  TASK_DELETED: 'task.deleted',
  COMMENT_ADDED: 'comment.added',
});

module.exports = {
  ROLES,
  ROLE_LIST,
  TASK_STATUS,
  TASK_STATUS_LIST,
  OPEN_STATUSES,
  STATUS_TRANSITIONS,
  PRIORITY_LIST,
  PROJECT_STATUS_LIST,
  ACTIVITY,
};
