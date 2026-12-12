const Project = require('../models/Project');
const ApiError = require('../utils/ApiError');
const { ROLES } = require('../config/constants');

const isAdmin = (user) => user.role === ROLES.ADMIN;
const isManagerOrAdmin = (user) => user.role === ROLES.ADMIN || user.role === ROLES.MANAGER;

/** Mongo filter for the projects a user may see. */
const projectScope = (user) =>
  isAdmin(user) ? {} : { $or: [{ owner: user._id }, { members: user._id }] };

/** Ids of every project the user can access (null = unrestricted/admin). */
async function accessibleProjectIds(user) {
  if (isAdmin(user)) return null;
  const projects = await Project.find(projectScope(user)).select('_id').lean();
  return projects.map((p) => p._id);
}

/** Load a project and ensure the user may view it. */
async function loadProjectForUser(user, projectId) {
  const project = await Project.findById(projectId);
  if (!project) throw ApiError.notFound('Project not found');
  if (!isAdmin(user) && !project.hasMember(user._id)) {
    throw ApiError.forbidden('You are not a member of this project');
  }
  return project;
}

/** Admins manage everything; Managers manage projects they belong to. */
const canManageProject = (user, project) =>
  isAdmin(user) || (user.role === ROLES.MANAGER && project.hasMember(user._id));

const assertCanManageProject = (user, project) => {
  if (!canManageProject(user, project)) {
    throw ApiError.forbidden('Only an Admin or a Manager of this project can do this');
  }
};

module.exports = {
  isAdmin,
  isManagerOrAdmin,
  projectScope,
  accessibleProjectIds,
  loadProjectForUser,
  canManageProject,
  assertCanManageProject,
};
