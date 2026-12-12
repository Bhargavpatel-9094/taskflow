const { PROJECT_STATUS_LIST } = require('../config/constants');
const { z, objectId, paginationQuery, optionalDate } = require('./common');

const base = {
  name: z.string().trim().min(3, 'Name must be at least 3 characters').max(120),
  description: z.string().trim().max(2000).optional(),
  status: z.enum(PROJECT_STATUS_LIST).optional(),
  startDate: optionalDate,
  dueDate: optionalDate,
  members: z.array(objectId).max(100).optional(),
};

const datesInOrder = (v) => !(v.startDate && v.dueDate) || v.dueDate >= v.startDate;
const datesMessage = { message: 'Due date must be on or after the start date', path: ['dueDate'] };

const create = z.object(base).refine(datesInOrder, datesMessage);

const update = z
  .object({ ...base, name: base.name.optional() })
  .refine(datesInOrder, datesMessage)
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

const list = z.object({
  ...paginationQuery,
  status: z.enum(PROJECT_STATUS_LIST).optional(),
  sort: z.enum(['createdAt', 'updatedAt', 'name', 'dueDate', 'status']).default('updatedAt'),
});

module.exports = { create, update, list };
