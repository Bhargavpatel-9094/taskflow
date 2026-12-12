/**
 * Thin wrapper around Socket.IO so services can broadcast without importing the server.
 * When sockets are not initialised (tests, scripts) emits are no-ops.
 */
let io = null;

const setIO = (instance) => {
  io = instance;
};

const emitToProject = (projectId, event, payload) => {
  if (!io || !projectId) return;
  io.to(`project:${projectId}`).emit(event, payload);
};

const emitToUser = (userId, event, payload) => {
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit(event, payload);
};

module.exports = { setIO, emitToProject, emitToUser };
