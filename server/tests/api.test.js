/**
 * Integration tests against a real in-memory MongoDB (mongodb-memory-server).
 * The first run downloads a MongoDB binary (~70 MB) and caches it.
 */
process.env.NODE_ENV = 'test';
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const app = require('../src/app');
const User = require('../src/models/User');
const social = require('../src/services/social.service');

let mongo;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

/** Register a user, optionally promote them, and return a logged-in supertest agent. */
async function makeUser(name, role = 'Member') {
  const email = `${name.toLowerCase()}@test.dev`;
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name, email, password: 'Password1' });
  expect(res.status).toBe(201);
  if (role !== 'Member') await User.updateOne({ email }, { role });
  return { agent, id: res.body.data.user.id, email };
}

describe('Auth', () => {
  it('registers, sets httpOnly cookies and never returns the password hash', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({ name: 'Alice', email: 'alice@x.dev', password: 'Password1' });
    expect(res.status).toBe(201);
    expect(res.body.data.user).not.toHaveProperty('password');
    expect(res.body.data.user.role).toBe('Member');
    const cookies = res.headers['set-cookie'].join(';');
    expect(cookies).toMatch(/tf_access=.*HttpOnly/);
    expect(cookies).toMatch(/tf_refresh=.*HttpOnly/);

    const stored = await User.findOne({ email: 'alice@x.dev' }).select('+password');
    expect(stored.password).toMatch(/^\$2[aby]\$12\$/); // bcrypt hash

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe('alice@x.dev');
  });

  it('rejects duplicate email with 409 and wrong password with 401', async () => {
    const dup = await request(app).post('/api/auth/register').send({ name: 'Alice', email: 'alice@x.dev', password: 'Password1' });
    expect(dup.status).toBe(409);
    const bad = await request(app).post('/api/auth/login').send({ email: 'alice@x.dev', password: 'Wrong1234' });
    expect(bad.status).toBe(401);
    expect(bad.body.error.message).toBe('Invalid email or password');
  });

  it('refresh rotates the session and logout revokes it', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: 'alice@x.dev', password: 'Password1' });
    expect((await agent.post('/api/auth/refresh')).status).toBe(200);
    expect((await agent.post('/api/auth/logout')).status).toBe(200);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
    expect((await agent.post('/api/auth/refresh')).status).toBe(401);
  });

  it('Google login creates (or links) an account from a verified token', async () => {
    const spy = jest.spyOn(social, 'verifyGoogle').mockResolvedValue({
      providerId: 'g-123',
      email: 'alice@x.dev',
      name: 'Alice G',
      avatar: 'https://example.com/a.png',
    });
    const res = await request(app).post('/api/auth/google').send({ idToken: 'fake-firebase-id-token' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('alice@x.dev');
    expect(res.body.data.user.providers).toEqual(expect.arrayContaining(['local', 'google']));
    expect(spy).toHaveBeenCalledWith('fake-firebase-id-token');
    spy.mockRestore();
  });

  it('Facebook login creates a new member', async () => {
    const spy = jest.spyOn(social, 'verifyFacebook').mockResolvedValue({
      providerId: 'fb-9',
      email: 'fbuser@x.dev',
      name: 'FB User',
      avatar: '',
    });
    const res = await request(app).post('/api/auth/facebook').send({ accessToken: 'fake-facebook-token' });
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ email: 'fbuser@x.dev', role: 'Member', providers: ['facebook'] });
    spy.mockRestore();
  });
});

describe('Projects, tasks and authorization', () => {
  let admin, manager, member, outsider, projectId, taskId;

  beforeAll(async () => {
    admin = await makeUser('Admin', 'Admin');
    manager = await makeUser('Manny', 'Manager');
    member = await makeUser('Mem');
    outsider = await makeUser('Otto');
  });

  it('members cannot create projects (enforced on the backend)', async () => {
    const res = await member.agent.post('/api/projects').send({ name: 'Nope project' });
    expect(res.status).toBe(403);
  });

  it('manager creates a project with members', async () => {
    const res = await manager.agent.post('/api/projects').send({
      name: 'Apollo',
      description: 'Moonshot',
      members: [member.id],
      startDate: '2026-01-01',
      dueDate: '2026-12-31',
    });
    expect(res.status).toBe(201);
    projectId = res.body.data.id;
    expect(res.body.data.members.map((m) => m.id)).toEqual(expect.arrayContaining([manager.id, member.id]));
  });

  it('validates project dates', async () => {
    const res = await manager.agent.post('/api/projects').send({ name: 'Bad dates', startDate: '2026-05-01', dueDate: '2026-01-01' });
    expect(res.status).toBe(422);
    expect(res.body.error.details[0].field).toBe('dueDate');
  });

  it('non-members cannot see the project', async () => {
    expect((await outsider.agent.get(`/api/projects/${projectId}`)).status).toBe(403);
    const list = await outsider.agent.get('/api/projects');
    expect(list.body.data).toHaveLength(0);
  });

  it('prevents assigning a task to a non-member', async () => {
    const res = await manager.agent.post('/api/tasks').send({ title: 'Bad assign', projectId, assignedTo: outsider.id });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('BUSINESS_RULE_VIOLATION');
  });

  it('members cannot assign tasks to other people', async () => {
    const res = await member.agent.post('/api/tasks').send({ title: 'Sneaky', projectId, assignedTo: manager.id });
    expect(res.status).toBe(403);
  });

  it('creates a task and records activity', async () => {
    const res = await manager.agent
      .post('/api/tasks')
      .send({ title: 'Build rocket', projectId, assignedTo: member.id, priority: 'High', labels: ['Eng', 'eng'], dueDate: '2026-02-01' });
    expect(res.status).toBe(201);
    taskId = res.body.data.id;
    expect(res.body.data.labels).toEqual(['eng']);
    const activity = await manager.agent.get(`/api/tasks/${taskId}/activity`);
    expect(activity.body.data.map((a) => a.action)).toEqual(expect.arrayContaining(['task.created', 'task.assigned']));
  });

  it('enforces the status workflow and completion rules', async () => {
    const skip = await member.agent.patch(`/api/tasks/${taskId}/status`).send({ status: 'Completed' });
    expect(skip.status).toBe(422);
    for (const status of ['In Progress', 'Review', 'Completed']) {
      const res = await member.agent.patch(`/api/tasks/${taskId}/status`).send({ status });
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe(status);
    }
    const t = await member.agent.get(`/api/tasks/${taskId}`);
    expect(t.body.data.completedAt).toBeTruthy();
  });

  it('only managers/admins can reassign', async () => {
    const res = await member.agent.put(`/api/tasks/${taskId}`).send({ assignedTo: manager.id });
    expect(res.status).toBe(403);
    const ok = await manager.agent.put(`/api/tasks/${taskId}`).send({ assignedTo: manager.id, priority: 'Critical' });
    expect(ok.status).toBe(200);
    const activity = await manager.agent.get(`/api/tasks/${taskId}/activity`);
    expect(activity.body.data.map((a) => a.action)).toEqual(expect.arrayContaining(['task.priority_changed', 'task.status_changed']));
  });

  it('outsiders cannot read or comment on the task', async () => {
    expect((await outsider.agent.get(`/api/tasks/${taskId}`)).status).toBe(403);
    expect((await outsider.agent.post(`/api/tasks/${taskId}/comments`).send({ body: 'hi' })).status).toBe(403);
  });

  it('members comment on accessible tasks', async () => {
    const res = await member.agent.post(`/api/tasks/${taskId}/comments`).send({ body: 'On it!' });
    expect(res.status).toBe(201);
    const list = await member.agent.get(`/api/tasks/${taskId}/comments`);
    expect(list.body.data[0].body).toBe('On it!');
  });

  it('supports search, filter, sort and server-side pagination', async () => {
    for (let i = 1; i <= 12; i += 1) {
      await manager.agent.post('/api/tasks').send({ title: `Bulk task ${i}`, projectId, priority: i % 2 ? 'Low' : 'High' });
    }
    const page2 = await manager.agent.get('/api/tasks').query({ projectId, search: 'bulk', page: 2, limit: 5, sort: 'title', order: 'asc' });
    expect(page2.status).toBe(200);
    expect(page2.body.meta).toEqual({ page: 2, limit: 5, total: 12, totalPages: 3 });
    expect(page2.body.data).toHaveLength(5);

    const high = await manager.agent.get('/api/tasks').query({ projectId, priority: 'High,Critical', limit: 100 });
    expect(high.body.data.every((t) => ['High', 'Critical'].includes(t.priority))).toBe(true);

    const mine = await member.agent.get('/api/tasks').query({ assignedTo: 'me' });
    expect(mine.status).toBe(200);
  });

  it('dashboard returns computed summaries, with team data for managers only', async () => {
    const m = await member.agent.get('/api/dashboard');
    expect(m.body.data.cards.totalProjects).toBe(1);
    expect(m.body.data.team).toBeNull();
    const mg = await manager.agent.get('/api/dashboard');
    expect(mg.body.data.team.byStatus).toHaveProperty('Todo');
  });

  it('only admins can change roles', async () => {
    expect((await manager.agent.patch(`/api/users/${member.id}`).send({ role: 'Admin' })).status).toBe(403);
    const res = await admin.agent.patch(`/api/users/${member.id}`).send({ role: 'Manager' });
    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe('Manager');
  });

  it('deleting a project removes its tasks and comments', async () => {
    const res = await manager.agent.delete(`/api/projects/${projectId}`);
    expect(res.status).toBe(200);
    expect(res.body.data.deletedTasks).toBe(13);
    expect((await manager.agent.get(`/api/tasks/${taskId}`)).status).toBe(404);
    expect(await mongoose.connection.collection('comments').countDocuments()).toBe(0);
  });
});
