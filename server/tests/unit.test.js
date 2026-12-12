/**
 * Fast tests that need no database: request validation, auth guard, error format,
 * and the task workflow / completion business rules.
 */
process.env.NODE_ENV = 'test';
process.env.FIREBASE_API_KEY = '';
process.env.FIREBASE_AUTH_DOMAIN = '';
process.env.FIREBASE_PROJECT_ID = '';
process.env.FIREBASE_APP_ID = '';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const Project = require('../src/models/Project');
const { _internal } = require('../src/services/task.service');
const taskValidators = require('../src/validators/task.validators');

const oid = () => new mongoose.Types.ObjectId();

describe('HTTP layer (no DB)', () => {
  it('GET /api/health responds ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, data: { status: 'ok' } });
    expect(res.headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
  });

  it('rejects protected routes without a token with 401 + JSON error', async () => {
    const res = await request(app).get('/api/tasks');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
  });

  it('rejects a forged token', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer not.a.jwt');
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid authentication token');
  });

  it('returns field-level validation errors on register', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'nope', password: 'short' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('requires a Firebase ID token for Google sign-in', async () => {
    const res = await request(app).post('/api/auth/google').send({ idToken: 'short' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].field).toBe('idToken');
  });

  it('does not expose Google sign-in until Firebase is configured', async () => {
    const res = await request(app).get('/api/auth/providers');
    expect(res.status).toBe(200);
    expect(res.body.data.google).toEqual({ enabled: false, firebaseConfig: null });
  });

  it('handles malformed JSON with 400', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('returns 404 JSON for unknown routes and never leaks stack traces', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toMatch(/stack|at Object/);
  });
});

describe('task query validation', () => {
  it('parses comma separated filters and coerces pagination', () => {
    const parsed = taskValidators.list.parse({ status: 'Todo,Review', priority: 'High', page: '2', limit: '5' });
    expect(parsed).toMatchObject({ status: ['Todo', 'Review'], priority: ['High'], page: 2, limit: 5, sort: 'createdAt' });
  });

  it('rejects unknown statuses and oversized pages', () => {
    expect(taskValidators.list.safeParse({ status: 'Done' }).success).toBe(false);
    expect(taskValidators.list.safeParse({ limit: '1000' }).success).toBe(false);
  });

  it('strips unknown body fields such as createdBy', () => {
    const parsed = taskValidators.create.parse({ title: 'Valid title', projectId: String(oid()), createdBy: String(oid()) });
    expect(parsed.createdBy).toBeUndefined();
  });
});

describe('status workflow rules', () => {
  const manager = { _id: oid(), role: 'Manager' };
  const member = { _id: oid(), role: 'Member' };
  const outsider = { _id: oid(), role: 'Member' };
  const project = new Project({ name: 'P', owner: manager._id, members: [manager._id, member._id] });
  const task = (status, assignedTo = member._id) => ({ status, assignedTo });
  const check = (user, t, next) => () => _internal.assertStatusChange(user, t, project, next);

  it('allows valid transitions', () => {
    expect(check(member, task('Todo'), 'In Progress')).not.toThrow();
    expect(check(member, task('In Progress'), 'Review')).not.toThrow();
    expect(check(member, task('Review'), 'Completed')).not.toThrow();
  });

  it('blocks skipping review (Todo -> Completed)', () => {
    expect(check(manager, task('Todo'), 'Completed')).toThrow(/Cannot move a task/);
  });

  it('blocks completing an unassigned task', () => {
    expect(check(manager, task('Review', null), 'Completed')).toThrow('Task cannot be marked Completed');
  });

  it('blocks completing when the assignee left the project', () => {
    expect(check(manager, task('Review', outsider._id), 'Completed')).toThrow('Task cannot be marked Completed');
  });

  it('only the assignee or a manager can complete', () => {
    const other = { _id: oid(), role: 'Member' };
    project.members.push(other._id);
    expect(check(other, task('Review'), 'Completed')).toThrow('Task cannot be marked Completed');
    expect(check(manager, task('Review'), 'Completed')).not.toThrow();
  });
});
