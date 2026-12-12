# TaskFlow: MERN Todo & Team Project Management

TaskFlow is a full-stack project and task manager built with **MongoDB, Express, React and Node.js**. Users can sign in with email/password, Google or Facebook. They can then create projects, add team members, assign tasks and move them through a review workflow on a Kanban board. Every task has comments and an activity history.

It is built like a production app rather than a CRUD demo. The backend is layered, uses JWT sessions in httpOnly cookies, enforces role-based authorization on the server, validates all requests with schemas, returns errors in one consistent format and supports server-side pagination. The frontend is a responsive React app with field-level validation and handles loading, empty and error states throughout.

---

## Feature checklist

| Requirement | Where |
|---|---|
| Email/password auth with bcrypt (cost 12) | `server/src/models/User.js`, `services/auth.service.js` |
| Google Authentication through Firebase Authentication (Firebase ID token verified server-side) | `services/social.service.js`, `client/src/components/auth/SocialButtons.jsx` |
| Facebook Authentication (token checked against App ID via Graph `debug_token`) | same as above |
| JWT access + refresh tokens, protected routes | `utils/tokens.js`, `middleware/auth.js`, `client/src/components/layout/guards.jsx` |
| Roles: Admin / Manager / Member, enforced on the backend | `middleware/auth.js` (`authorize`), `services/access.service.js` |
| Project CRUD, member management, safe cascade delete | `services/project.service.js` |
| Task CRUD, assignment, status workflow, completion rules | `services/task.service.js` |
| Block assigning to non-members | `assertAssignable()` in the task service |
| Search, filter, sort, server-side pagination | `GET /api/tasks`, `/api/projects`, `/api/users` |
| Comments + append-only activity history | `models/Activity.js`, `/api/tasks/:id/comments`, `/api/tasks/:id/activity` |
| Dashboard computed from live data (team view for Managers/Admins) | `services/dashboard.service.js`, `pages/DashboardPage.jsx` |
| Validation on frontend (zod + React Hook Form) and backend (zod) | `client/src/utils/schemas.js`, `server/src/validators/*` |
| Centralized error handling, no stack traces/secrets in responses | `middleware/error.js` |
| Responsive UI with a consistent design system | `client/src/styles.css`, `components/ui/index.jsx` |
| Loading, empty, success and error states, plus 404 and a global error boundary | `components/ui` (`AsyncContent`, `EmptyState`, `ErrorState`, toasts), `guards.jsx` |
| **Bonus:** MongoDB/Mongoose with indexes and aggregation | `models/*`, the dashboard and list aggregates |
| **Bonus:** Socket.IO real-time updates | `server/src/socket.js`, `client/src/hooks/useRealtime.js` |
| **Bonus:** Drag-and-drop Kanban with persistent status and order | `components/tasks/KanbanBoard.jsx` |
| **Bonus:** Optimistic UI with rollback | Kanban moves, task status buttons |
| **Bonus:** Refresh-token flow with revocation | `/api/auth/refresh`, `tokenVersion` |
| **Bonus:** Automated tests | `server/tests/` (Jest + Supertest + mongodb-memory-server) |
| **Bonus:** Docker for frontend, backend and MongoDB | `docker-compose.yml` |

---

## Architecture

```
taskflow/
├── server/                     Express REST API
│   └── src/
│       ├── config/             env loading, DB connection, constants (roles, statuses, workflow)
│       ├── models/             Mongoose schemas + indexes (User, Project, Task, Comment, Activity)
│       ├── validators/         zod schemas for body / params / query
│       ├── middleware/         authenticate, authorize(roles), validate(schema), error handler
│       ├── routes/             URL → middleware chain → controller
│       ├── controllers/        HTTP only: read the validated input, call a service, send the response
│       ├── services/           business logic, permissions, activity logging, realtime emits
│       ├── utils/              ApiError, response helpers, JWT/cookie helpers
│       ├── socket.js           Socket.IO with JWT auth and per-project rooms
│       └── server.js           bootstrap + graceful shutdown
│   └── tests/                  unit (no DB) + integration (in-memory Mongo)
└── client/                     React 18 + Vite SPA
    └── src/
        ├── api/                axios instance (silent refresh), endpoint functions, socket
        ├── context/            AuthContext (user in memory), ToastContext
        ├── hooks/              useAsync, useDebounce, useRealtime
        ├── components/ui/      design system: Button, Input, Select, Badge, Modal, Pagination, states…
        ├── components/…        layout & guards, auth, projects, tasks (table, Kanban)
        ├── pages/              one file per screen
        └── utils/              constants, zod schemas, formatters
```

**Request flow:** `route → authenticate → authorize(role) → validate(zod) → controller → service → model`. Errors are thrown as `ApiError` (or come from Mongoose or JWT) and are turned into the JSON format below by one error middleware.

**Response format**

```json
// success
{ "success": true, "data": { … }, "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 } }
// error
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Validation failed",
  "details": [{ "location": "body", "field": "email", "message": "Enter a valid email address" }] } }
```

Status codes: `200/201` success · `400` malformed input · `401` not authenticated · `403` not allowed · `404` not found · `409` duplicate · `422` validation or business-rule violation · `429` rate limited · `500` unexpected (generic message only).

### Authentication flow

1. Login, register, Google or Facebook returns a **15-minute access JWT** and a **7-day refresh JWT**. Both are set as **httpOnly, SameSite=Lax** cookies (`Secure` in production). The refresh cookie is scoped to `/api/auth`. Google redirect state uses session-scoped Firebase persistence and is cleared after the ID token is exchanged; TaskFlow session tokens are never written to browser storage.
2. Every protected request reads the access cookie (or an `Authorization: Bearer` header for API clients). The middleware then **reloads the user from the database**, so a role change or deactivation takes effect immediately.
3. When an access token expires, the axios interceptor calls `POST /api/auth/refresh` once, shared by any requests running at the same time, and retries the original request. Refresh tokens carry a `tokenVersion`. Logout, a password change, a role change or deactivation increments it, which revokes every outstanding refresh token.
4. **Google:** Firebase Authentication redirects the user to Google and returns to the app. The browser sends the Firebase ID token to the API, which verifies its signature, expiry, project audience and Google sign-in provider with Firebase Admin, and requires a verified email.
5. **Facebook:** the browser gets a user access token from the FB JS SDK. The API calls Graph `debug_token` with the app token to confirm the token is valid **and was issued for our App ID**, then reads `/me` for the profile. This stops tokens issued to other apps from being replayed against TaskFlow.
6. Social accounts are matched by provider id first. If there is no match, they are linked to an existing account with the same email, or a new Member account is created. Social-only users can set a password later from their Profile.

### Permission matrix (enforced in the API; the UI only mirrors it)

| Action | Admin | Manager | Member |
|---|---|---|---|
| See projects | all | owned or member | member of |
| Create project | ✅ | ✅ (becomes owner) | ❌ |
| Edit project / add or remove members | ✅ | ✅ if a member of that project | ❌ |
| Delete project | ✅ | ✅ if owner | ❌ |
| Create task in a project | ✅ | ✅ (project member) | ✅ (project member, assign to self only) |
| Edit task / change status | ✅ | ✅ (project) | if creator or assignee |
| Reassign task | ✅ | ✅ (project) | ❌ (can only pick up an unassigned task) |
| Delete task | ✅ | ✅ (project) | if creator |
| Comment / view activity | ✅ | ✅ (project) | ✅ (project) |
| List users | ✅ | ✅ (to add members) | ❌ |
| Change role / disable account | ✅ | ❌ | ❌ |

Further safeguards: an Admin can't change their own role or status, and the last active Admin can't be demoted or disabled.

### Task workflow and business rules

```
Todo ─► In Progress ─► Review ─► Completed
  ▲  ◄──────┘  ▲  ◄──────┘           │
  │            └─────────────────────┘ (reopen)
  └── Cancelled ◄── (from Todo / In Progress / Review)
```

- Only the transitions above are accepted (`STATUS_TRANSITIONS` in `config/constants.js`). Anything else returns `422 BUSINESS_RULE_VIOLATION` with the allowed next statuses.
- A task **can only be marked Completed** if it comes from **Review**, has an **assignee who is still a project member**, and is completed by **that assignee or a Manager/Admin of the project**.
- Tasks can only be assigned to project members. Removing a member from a project unassigns their open tasks.
- Tasks in **Archived** or **Completed** projects are read-only.
- Deleting a project deletes its comments, then its tasks, then the project itself, so no orphans are left. Activity history is kept as an audit log with a snapshot of each title.
- Activity is **append-only**. There is no write endpoint, and the Mongoose model rejects updates to existing entries.

---

## API reference

All routes are prefixed with `/api`. 🔒 means authentication is required.

**Auth:** `POST /auth/register` · `POST /auth/login` · `POST /auth/google` `{idToken}` (Firebase ID token) · `POST /auth/facebook` `{accessToken}` · `POST /auth/refresh` · `POST /auth/logout` · 🔒`GET /auth/me` · 🔒`PUT /auth/profile` · `GET /auth/providers` (public social config, no secrets)

**Projects 🔒:** `POST /projects` · `GET /projects?search=&status=&sort=updatedAt|createdAt|name|dueDate|status&order=&page=&limit=` · `GET /projects/:id` · `PUT /projects/:id` · `DELETE /projects/:id`

**Tasks 🔒:**
`POST /tasks` · `GET /tasks` · `GET /tasks/:id` · `PUT /tasks/:id` · `PATCH /tasks/:id/status` `{status, position?}` · `DELETE /tasks/:id`
`POST /tasks/:id/comments` · `GET /tasks/:id/comments` · `GET /tasks/:id/activity`

`GET /tasks` query params: `search`, `projectId`, `assignedTo=<id>|me|unassigned`, `status=Todo,Review` (comma list), `priority=High,Critical`, `label`, `overdue=true`, `dueFrom`, `dueTo`, `sort=createdAt|updatedAt|dueDate|priority|status|title|position`, `order=asc|desc`, `page`, `limit` (max 100). Priority and status sort by their logical rank, not alphabetically.

**Users 🔒 (Admin/Manager):** `GET /users?search=&role=&isActive=&page=` · `GET /users/:id` · `PATCH /users/:id` `{role?, isActive?}` (Admin only)

**Dashboard 🔒:** `GET /dashboard`. Returns summary cards, my tasks by status and priority, upcoming due tasks and, for Managers/Admins, team status and priority counts, workload per member and recent activity, all limited to projects they can access.

**Socket.IO events** (auth uses the same cookie): the client emits `project:join` (membership is checked); the server emits `task:changed`, `comment:added`, `project:updated`, `project:deleted` to project rooms and `task:assigned` to the assignee.

---

## Getting started

### Prerequisites

- Node.js 18+ (tested with 20/22)
- MongoDB 6+ running locally, or a MongoDB Atlas connection string

### 1. Install

```bash
npm run install:all          # installs server/ and client/
cp server/.env.example server/.env
```

Edit `server/.env`. At minimum set `MONGO_URI` and two long random secrets:

```bash
openssl rand -hex 48         # run twice, for JWT_ACCESS_SECRET and JWT_REFRESH_SECRET
```

### 2. Seed demo data (optional)

```bash
npm run seed
```

| Role | Email | Password |
|---|---|---|
| Admin | admin@taskflow.dev | Admin@12345 |
| Manager | manager@taskflow.dev | Password@123 |
| Members | ravi@ / sara@ / tom@taskflow.dev | Password@123 |

### 3. Run

```bash
npm run dev:server           # API on http://localhost:5000/api
npm run dev:client           # App on http://localhost:5173 (proxies /api and /socket.io)
```

### 4. Enable Google sign-in with Firebase

1. In the [Firebase Console](https://console.firebase.google.com/), create or select a project and register a **Web app** under Project settings → General.
2. In Authentication → Sign-in method, enable **Google** and choose a support email.
3. In Authentication → Settings → Authorized domains, add `localhost` for local development and your production domain when deploying.
4. Copy the Web app's `apiKey`, `authDomain`, `projectId`, and `appId` into `server/.env` as `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, and `FIREBASE_APP_ID`. These web configuration values are public; the API serves them to the client from `GET /api/auth/providers`.
5. Restart the API. The Google button activates when the Firebase web configuration is complete. The API verifies Firebase ID tokens against `FIREBASE_PROJECT_ID`; no service-account private key is needed for this token verification flow.

For browsers that block cross-site redirect storage on a production custom domain, configure a Firebase-supported custom auth domain, set `FIREBASE_AUTH_DOMAIN` to that domain, and add it to Firebase Authentication's authorized domains.

### 5. Enable Facebook sign-in

1. At developers.facebook.com, create an app (type *Consumer*) and add the **Facebook Login** product.
2. In Facebook Login → Settings, add your site URL and `localhost` to **Allowed Domains for the JavaScript SDK**. Request the `email` permission.
3. Set `FACEBOOK_APP_ID` and `FACEBOOK_APP_SECRET` in `server/.env` and restart the API.

> Facebook requires HTTPS for Login on non-localhost domains. Until the keys are set, both social buttons stay visible but disabled, with a tooltip saying what to configure.

### Docker

```bash
cp server/.env.example server/.env   # set the JWT secrets (and social keys if wanted)
docker compose up --build
docker compose exec api node src/scripts/seed.js   # optional demo data
```

The app runs at **http://localhost:8080**. nginx serves the SPA and proxies `/api` and `/socket.io` to the API, and MongoDB data is kept in a named volume.

### Tests

```bash
npm test
```

- `tests/unit.test.js` needs no database. It covers the auth guard, validation errors, the error format and the workflow and completion rules.
- `tests/api.test.js` runs full integration flows against an in-memory MongoDB: auth, cookies, refresh and logout, Google and Facebook (with the provider verification mocked), RBAC, the non-member assignment rule, the workflow, comments and activity, pagination, the dashboard and cascade delete. The first run downloads a MongoDB binary through `mongodb-memory-server`.

### Production build

```bash
npm run build                # client → client/dist
NODE_ENV=production npm --prefix server start
```

Behind HTTPS, set `NODE_ENV=production` so cookies become `Secure`. When the SPA is hosted on a different origin, set `CLIENT_URL` on the API to that origin and set `VITE_API_URL` on the client.

---

## Security notes

- Passwords are hashed with bcrypt (12 rounds). Hashes, `tokenVersion` and provider ids are removed in `toJSON`, so they never reach a response.
- Tokens are stored only in httpOnly cookies, so JavaScript can't read them (XSS can't steal the session). SameSite=Lax and a CORS allow-list reduce CSRF risk.
- `helmet` sets security headers. JSON bodies are limited to 100 kB. Login, register and social endpoints are rate-limited (20 per 15 minutes per IP).
- zod **strips unknown keys**, so clients can't mass-assign `role`, `owner` or `createdBy`. Search input is regex-escaped.
- Logins give the same message for an unknown email and a wrong password, to avoid revealing which accounts exist.
- Error responses never include stack traces. Unexpected errors are logged on the server and the client gets a generic 500 message.

## Design decisions and trade-offs

- **State management:** the server is the source of truth. Pages fetch through a small `useAsync` hook, global state is limited to auth (in memory) and toasts, and filter state lives in the URL so views can be shared and survive a refresh. A larger app could move to RTK Query or React Query for caching.
- **Kanban ordering** uses fractional `position` values. A drop between two cards takes the midpoint, so only the moved card is written. The board loads up to 100 tasks per project; a bigger board would paginate each column.
- **Offset pagination** keeps the UI simple and supports "page X of Y". For very large collections, cursor pagination on an indexed field would scale better.
- **Transactions:** the cascade delete runs as ordered deletes (children first) so it works on a standalone MongoDB. On a replica set it could be wrapped in a session transaction.
- **Indexes:** `{projectId, status, position}` for the board, `{assignedTo, status, dueDate}` for My Tasks and the dashboard, text indexes for search, and `{task, createdAt}` for comments and activity.
