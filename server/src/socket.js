const { Server } = require('socket.io');
const env = require('./config/env');
const User = require('./models/User');
const Project = require('./models/Project');
const realtime = require('./services/realtime');
const { ACCESS_COOKIE, verifyAccessToken } = require('./utils/tokens');

/** Parse the auth cookie from the socket handshake. */
const tokenFromHandshake = (socket) => {
  const raw = socket.handshake.headers.cookie || '';
  const jar = Object.fromEntries(
    raw.split(';').filter(Boolean).map((p) => {
      const i = p.indexOf('=');
      return [p.slice(0, i).trim(), decodeURIComponent(p.slice(i + 1))];
    })
  );
  return jar[ACCESS_COOKIE] || socket.handshake.auth?.token;
};

function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.clientUrl.split(',').map((o) => o.trim()), credentials: true },
  });

  // Authenticate every socket with the same JWT as the REST API.
  io.use(async (socket, next) => {
    try {
      const payload = verifyAccessToken(tokenFromHandshake(socket));
      const user = await User.findById(payload.sub);
      if (!user || !user.isActive) return next(new Error('unauthorized'));
      socket.user = user;
      return next();
    } catch {
      return next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.id}`);

    // Clients ask to watch a project; membership is checked before joining the room.
    socket.on('project:join', async (projectId, ack) => {
      try {
        const project = await Project.findById(projectId);
        const allowed = project && (socket.user.role === 'Admin' || project.hasMember(socket.user._id));
        if (allowed) socket.join(`project:${projectId}`);
        if (typeof ack === 'function') ack({ ok: Boolean(allowed) });
      } catch {
        if (typeof ack === 'function') ack({ ok: false });
      }
    });
    socket.on('project:leave', (projectId) => socket.leave(`project:${projectId}`));
  });

  realtime.setIO(io);
  return io;
}

module.exports = { initSocket };