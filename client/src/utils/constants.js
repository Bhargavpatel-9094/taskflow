export const ROLES = { ADMIN: 'Admin', MANAGER: 'Manager', MEMBER: 'Member' };
export const ROLE_LIST = Object.values(ROLES);

export const TASK_STATUSES = ['Todo', 'In Progress', 'Review', 'Completed', 'Cancelled'];
export const OPEN_STATUSES = ['Todo', 'In Progress', 'Review'];
export const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
export const PROJECT_STATUSES = ['Planning', 'Active', 'On Hold', 'Completed', 'Archived'];

// Mirrors the server workflow so the UI can disable invalid moves (server still enforces it).
export const STATUS_TRANSITIONS = {
  Todo: ['In Progress', 'Cancelled'],
  'In Progress': ['Todo', 'Review', 'Cancelled'],
  Review: ['In Progress', 'Completed', 'Cancelled'],
  Completed: ['In Progress'],
  Cancelled: ['Todo'],
};

export const ACTIVITY_LABELS = {
  'project.created': 'created the project',
  'project.updated': 'updated the project',
  'project.member_added': 'added a member to',
  'project.member_removed': 'removed a member from',
  'task.created': 'created',
  'task.updated': 'edited',
  'task.assigned': 'changed the assignee of',
  'task.status_changed': 'changed the status of',
  'task.priority_changed': 'changed the priority of',
  'task.deleted': 'deleted',
  'comment.added': 'commented on',
};
