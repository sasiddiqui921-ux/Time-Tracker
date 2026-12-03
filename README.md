# TimeTrack

Time tracking, tasks and team management — one Node.js app: Next.js pages and an
Express + MongoDB REST API served by the same server on the same port.

```
Tmetric/
├── app/  components/  lib/    Next.js 15 frontend (pages currently use dummy data in the browser)
├── server/                    Express 5 API: config, models, routes, middleware, utils, seed
├── server.js                  single entry point: /api/* -> Express, everything else -> Next.js
├── .env                       MONGODB_URI, JWT_SECRET, ... (not committed; see .env.example)
└── package.json               one install, one set of scripts
```

## Setup

```bash
npm install
cp .env.example .env         # then fill in MONGODB_URI and JWT_SECRET
npm run seed                 # optional: load demo data
npm run dev                  # http://localhost:3000  (API at http://localhost:3000/api)
```

Production: `npm run build` then `npm start`.
In development, page changes hot-reload; changes under `server/` restart the server.

> Windows PowerShell: if `npm` is blocked by the execution policy, use `npm.cmd` instead.

### Demo accounts (after `npm run seed`)

All use password `password123`.

| Role    | Email                     |
|---------|---------------------------|
| Owner   | alex@timetrack.example    |
| Admin   | priya@timetrack.example   |
| Manager | daniel@timetrack.example  |
| User    | sofia@timetrack.example   |

Re-running the seed replaces only the demo workspace.

## Roles

| Can…                                              | User | Manager | Admin | Owner |
|---------------------------------------------------|:----:|:-------:|:-----:|:-----:|
| Track & edit own time, use the timer              | ✓    | ✓       | ✓     | ✓     |
| See own reports, activity                         | ✓    | ✓       | ✓     | ✓     |
| See time/reports of members of teams they manage  |      | ✓       | ✓     | ✓     |
| Create tasks for others, edit/delete any task     |      | ✓       | ✓     | ✓     |
| See everyone's time & reports                     |      |         | ✓     | ✓     |
| Manage members, teams, projects, clients, tags    |      |         | ✓     | ✓     |
| Edit locked entries, workspace settings           |      |         | ✓     | ✓     |

Regular users only see projects they are a member of, and tasks assigned to them or in those projects.
Entries older than `lockAfterDays` (workspace setting) or explicitly locked can only be changed by admins.

## API

Base URL `http://localhost:3000/api` (same origin as the pages). All routes except `/health` and `/auth/*` (other than `/auth/me`)
need `Authorization: Bearer <token>`. Errors look like `{ "error": { "message": "...", "details": [...] } }`.
Dates in query strings are `YYYY-MM-DD` in the workspace timezone; timestamps in bodies are ISO 8601.

### Auth
| Method | Path | Body / notes |
|---|---|---|
| POST | `/auth/register` | `{ workspaceName, name, email, password }` → creates workspace + Owner, returns `{ token, user, workspace }` |
| POST | `/auth/login` | `{ email, password }` |
| POST | `/auth/accept-invite` | `{ token, password, name? }` |
| GET | `/auth/me` | current user + workspace |
| PATCH | `/auth/me` | `{ name?, title?, color?, email? }` |
| POST | `/auth/change-password` | `{ currentPassword, newPassword }` |

### Workspace & people
| Method | Path | Notes |
|---|---|---|
| GET / PATCH | `/workspace` | PATCH (Admin): `{ name?, taskKeyPrefix?, settings?: { currency, weekStart, timeFormat, durationFormat, lockAfterDays, requireProject, trackActivity, timezone } }` |
| GET | `/members` | includes each member's teams; `rate` hidden from non-admins |
| POST | `/members/invite` | Admin. `{ name, email, role, title?, rate? }` → returns `inviteUrl` to share (no email service yet) |
| POST | `/members/:id/resend-invite` | Admin |
| PATCH | `/members/:id` | Admin. `{ name?, title?, role?, rate?, color?, active? }` |
| DELETE | `/members/:id` | Admin. Only members with no tracked time — otherwise deactivate |
| GET / POST | `/teams` | POST (Admin): `{ name, manager, members[] }` |
| GET / PATCH / DELETE | `/teams/:id` | |

### Clients, projects, tags
| Method | Path | Notes |
|---|---|---|
| GET / POST | `/clients` | list includes projects, `trackedMin`, `billableAmount` |
| GET / PATCH / DELETE | `/clients/:id` | delete refused while the client has projects |
| GET / POST | `/projects` | `?archived=true|false|all`; list includes `trackedMin`, `taskCount` |
| GET / PATCH / DELETE | `/projects/:id` | delete refused if time is tracked — archive instead |
| GET / POST | `/tags` | `{ name, isWorkType }`; list includes `trackedMin`, `taskCount` |
| PATCH / DELETE | `/tags/:id` | delete removes the tag from tasks and entries |

### Tasks
| Method | Path | Notes |
|---|---|---|
| GET | `/tasks` | `?project&assignee=<id|me>&status&q`; includes `trackedMin` |
| POST | `/tasks` | `{ title, project, assignee?, status?, dueDate?, estimateMin?, tags?, description? }` — key like `TSAC-1453` is generated |
| GET / PATCH | `/tasks/:id` | Users may change only status/description/estimate/tags of their tasks |
| DELETE | `/tasks/:id` | Manager+ |

### Time
| Method | Path | Notes |
|---|---|---|
| GET | `/time-entries` | `?from&to&member=<id|me|all>&team&project` → `{ entries, summary: { totalMin, breakMin, billableMin } }` |
| POST | `/time-entries` | `{ start, end, task?, project?, description?, tags?, billable?, isBreak?, member? }` (member: admins only) |
| PATCH / DELETE | `/time-entries/:id` | own entries; locked ones admin-only |
| POST | `/time-entries/bulk` | `{ ids[], action: "update"|"delete"|"addTag"|"setWorkType", patch?: { project?, billable?, locked? }, tag? }` |
| POST | `/time-entries/:id/activity` | `{ samples: [{ at, level 0-100 }] }` — one sample per 10 minutes |
| GET | `/timer` | running timer or `null` |
| POST | `/timer/start` | `{ description?, task?, project?, tags? }` — stops any running timer first |
| POST | `/timer/stop` | timers under 1 minute are discarded |
| PATCH | `/timer` | edit the running timer |

### Analytics
| Method | Path | Notes |
|---|---|---|
| GET | `/dashboard/my-work` | today/week totals, per-day by project, my tasks with tracked time, deadlines |
| GET | `/dashboard/team` | `?team` — status (working/idle/offline), current task, today/week minutes, per-day |
| GET | `/dashboard/activity` | `?member&date` — samples, hourly averages, weekly team heatmap |
| GET | `/reports/summary` | `?from&to&groupBy=project|client|member|task|tag&member&team&project&billable=true` |
| GET | `/reports/detailed` | same filters + `page`, `limit` |
| GET | `/reports/export.csv` | same filters, CSV download |

Everything is scoped to the caller's workspace and role: Users see only themselves,
Managers see their teams, Admins/Owner see everyone.
