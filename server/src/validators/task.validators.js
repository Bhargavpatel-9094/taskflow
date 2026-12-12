const { TASK_STATUS_LIST, PRIORITY_LIST } = require('../config/constants');
const { z, objectId, paginationQuery, optionalDate, booleanString } = require('./common');

const labels = z
  .array(z.string().trim().min(1).max(30))
  .max(10, 'At most 10 labels')
  .transform((arr) => [...new Set(arr.map((l) => l.toLowerCase()))]);

const create = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
  description: z.string().trim().max(5000).optional(),
  projectId: objectId,
  assignedTo: objectId.nullable().optional(),
  priority: z.enum(PRIORITY_LIST).optional(),
  status: z.enum(['Todo', 'In Progress']).optional(),
  dueDate: optionalDate,
  labels: labels.optional(),
});

const update = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200).optional(),
    description: z.string().trim().max(5000).optional(),
    assignedTo: objectId.nullable().optional(),
    priority: z.enum(PRIORITY_LIST).optional(),
    status: z.enum(TASK_STATUS_LIST).optional(),
    dueDate: optionalDate,
    labels: labels.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

const status = z.object({
  status: z.enum(TASK_STATUS_LIST),
  position: z.number().min(0).optional(),
});

const list = z.object({
  ...paginationQuery,
  projectId: objectId.optional(),
  assignedTo: z.union([objectId, z.literal('me'), z.literal('unassigned')]).optional(),
  status: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').map((s) => s.trim()) : undefined))
    .pipe(z.array(z.enum(TASK_STATUS_LIST)).optional()),
  priority: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').map((s) => s.trim()) : undefined))
    .pipe(z.array(z.enum(PRIORITY_LIST)).optional()),
  label: z.string().trim().toLowerCase().max(30).optional(),
  overdue: booleanString,
  dueFrom: optionalDate,
  dueTo: optionalDate,
  sort: z
    .enum(['createdAt', 'updatedAt', 'dueDate', 'priority', 'status', 'title', 'position'])
    .default('createdAt'),
});

const comment = z.object({ body: z.string().trim().min(1, 'Comment cannot be empty').max(2000) });

const commentList = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = { create, update, status, list, comment, commentList };
