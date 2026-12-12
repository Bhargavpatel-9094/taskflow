/* eslint-disable no-console */
/**
 * Seed demo data: one Admin, one Manager, three Members, two projects and a spread of tasks.
 * Usage: npm run seed   (WARNING: wipes users, projects, tasks, comments and activity)
 */
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Project = require('../models/Project');
const Task = require('../models/Task');
const Comment = require('../models/Comment');
const Activity = require('../models/Activity');

const day = 24 * 60 * 60 * 1000;
const inDays = (n) => new Date(Date.now() + n * day);

async function seed() {
  await connectDB();
  await Promise.all([User, Project, Task, Comment].map((M) => M.deleteMany({})));
  await Activity.collection.deleteMany({});

  const pwd = 'Password@123';
  const admin = await User.create({
    name: 'Ada Admin',
    email: process.env.SEED_ADMIN_EMAIL || 'admin@taskflow.dev',
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin@12345',
    role: 'Admin',
    jobTitle: 'Head of Engineering',
    providers: ['local'],
  });
  const manager = await User.create({ name: 'Maya Manager', email: 'manager@taskflow.dev', password: pwd, role: 'Manager', jobTitle: 'Project Manager', providers: ['local'] });
  const [ravi, sara, tom] = await User.create([
    { name: 'Ravi Kumar', email: 'ravi@taskflow.dev', password: pwd, jobTitle: 'Frontend Developer', providers: ['local'] },
    { name: 'Sara Lee', email: 'sara@taskflow.dev', password: pwd, jobTitle: 'Backend Developer', providers: ['local'] },
    { name: 'Tom Ortiz', email: 'tom@taskflow.dev', password: pwd, jobTitle: 'QA Engineer', providers: ['local'] },
  ]);

  const web = await Project.create({
    name: 'Website Redesign',
    description: 'Refresh the marketing site with the new brand system and improve Core Web Vitals.',
    owner: manager._id,
    members: [manager._id, ravi._id, sara._id, tom._id],
    status: 'Active',
    startDate: inDays(-20),
    dueDate: inDays(25),
  });
  const api = await Project.create({
    name: 'Mobile API v2',
    description: 'Versioned REST API for the mobile apps with pagination and rate limiting.',
    owner: manager._id,
    members: [manager._id, sara._id],
    status: 'Planning',
    startDate: inDays(3),
    dueDate: inDays(60),
  });

  const t = (project, title, extra) => ({ title, projectId: project._id, createdBy: manager._id, ...extra });
  const tasks = [
    t(web, 'Audit current pages for accessibility issues', { assignedTo: tom._id, priority: 'High', status: 'Completed', dueDate: inDays(-8), labels: ['a11y'], completedAt: inDays(-9) }),
    t(web, 'Build new navigation component', { assignedTo: ravi._id, priority: 'High', status: 'In Progress', dueDate: inDays(3), labels: ['frontend'] }),
    t(web, 'Migrate blog to headless CMS', { assignedTo: sara._id, priority: 'Medium', status: 'Todo', dueDate: inDays(10), labels: ['backend', 'cms'] }),
    t(web, 'Optimise hero images', { assignedTo: ravi._id, priority: 'Low', status: 'Review', dueDate: inDays(1), labels: ['performance'] }),
    t(web, 'Fix broken contact form validation', { assignedTo: sara._id, priority: 'Critical', status: 'Todo', dueDate: inDays(-2), labels: ['bug'] }),
    t(web, 'Write regression test plan', { assignedTo: tom._id, priority: 'Medium', status: 'Todo', dueDate: inDays(7), labels: ['qa'] }),
    t(web, 'Evaluate analytics vendors', { priority: 'Low', status: 'Cancelled', labels: ['research'] }),
    t(api, 'Design pagination contract', { assignedTo: sara._id, priority: 'High', status: 'Todo', dueDate: inDays(5), labels: ['api'] }),
    t(api, 'Draft OpenAPI spec', { assignedTo: manager._id, priority: 'Medium', status: 'In Progress', dueDate: inDays(12), labels: ['docs'] }),
  ].map((task, i) => ({ ...task, position: (i + 1) * 1000 }));

  const created = await Task.insertMany(tasks);
  await Activity.insertMany(
    created.map((task) => ({ actor: manager._id, action: 'task.created', task: task._id, project: task.projectId, targetTitle: task.title }))
  );
  await Comment.create({ task: created[1]._id, author: ravi._id, body: 'Mobile breakpoint is done, working on keyboard navigation next.' });

  console.log('\nSeed complete. Accounts:');
  console.log(`  Admin   ${admin.email} / ${process.env.SEED_ADMIN_PASSWORD || 'Admin@12345'}`);
  console.log(`  Manager manager@taskflow.dev / ${pwd}`);
  console.log(`  Members ravi@ / sara@ / tom@taskflow.dev / ${pwd}\n`);
  await disconnectDB();
}

seed().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});

