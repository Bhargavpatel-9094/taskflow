const { ROLE_LIST } = require('../config/constants');
const { z, paginationQuery, booleanString } = require('./common');

const list = z.object({
  ...paginationQuery,
  role: z.enum(ROLE_LIST).optional(),
  isActive: booleanString,
  sort: z.enum(['createdAt', 'name', 'email', 'role']).default('name'),
  order: z.enum(['asc', 'desc']).default('asc'),
});

const update = z
  .object({
    role: z.enum(ROLE_LIST).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

module.exports = { list, update };
