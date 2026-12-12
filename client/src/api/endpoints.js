import api from './client';

const data = (res) => res.data.data;
const page = (res) => ({ items: res.data.data, meta: res.data.meta });

/** Drop empty values so query strings stay clean. */
const clean = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null && !(Array.isArray(v) && !v.length))
      .map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : v])
  );

export const authApi = {
  providers: () => api.get('/auth/providers').then(data),
  me: () => api.get('/auth/me').then(data),
  login: (body) => api.post('/auth/login', body).then(data),
  register: (body) => api.post('/auth/register', body).then(data),
  google: (credential) => api.post('/auth/google', { credential }).then(data),
  facebook: (accessToken) => api.post('/auth/facebook', { accessToken }).then(data),
  updateProfile: (body) => api.put('/auth/profile', body).then(data),
  logout: () => api.post('/auth/logout').then(data),
};

export const projectApi = {
  list: (params) => api.get('/projects', { params: clean(params) }).then(page),
  get: (id) => api.get(`/projects/${id}`).then(data),
  create: (body) => api.post('/projects', body).then(data),
  update: (id, body) => api.put(`/projects/${id}`, body).then(data),
  remove: (id) => api.delete(`/projects/${id}`).then(data),
};

export const taskApi = {
  list: (params) => api.get('/tasks', { params: clean(params) }).then(page),
  get: (id) => api.get(`/tasks/${id}`).then(data),
  create: (body) => api.post('/tasks', body).then(data),
  update: (id, body) => api.put(`/tasks/${id}`, body).then(data),
  setStatus: (id, body) => api.patch(`/tasks/${id}/status`, body).then(data),
  remove: (id) => api.delete(`/tasks/${id}`).then(data),
  comments: (id, params) => api.get(`/tasks/${id}/comments`, { params: clean(params) }).then(page),
  addComment: (id, body) => api.post(`/tasks/${id}/comments`, { body }).then(data),
  activity: (id, params) => api.get(`/tasks/${id}/activity`, { params: clean(params) }).then(page),
};

export const userApi = {
  list: (params) => api.get('/users', { params: clean(params) }).then(page),
  update: (id, body) => api.patch(`/users/${id}`, body).then(data),
};

export const dashboardApi = { get: () => api.get('/dashboard').then(data) };
