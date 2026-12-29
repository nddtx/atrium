# Atrium: project plan

Atrium is a self-hosted homepage and status dashboard. It combines a customizable start page (pages, cards, bookmarks, widgets) with uptime monitoring (checks, history, alerts). It runs as one container with one SQLite file.

This document describes the architecture that the code follows. The reasons behind individual choices are in [DECISIONS.md](DECISIONS.md).

## Assumptions

- One instance serves one household or small team: tens of users, up to a few hundred services.
- One process owns the database. There is no clustering.
- Editors are trusted to make the server request arbitrary URLs. That is what a monitoring tool does, and it is documented in the permissions guide.
- The container has outbound internet access for weather, RSS and Dashboard Icons, but everything else works without it.

## Architecture

```
 Browser (React SPA)
   │  JSON over /api, live updates over /api/events (SSE)
   ▼
 Fastify server ──────────────────────────────────────────────┐
   routes/          HTTP only: parse, authorize, call, reply   │
   auth/            passwords, sessions, CSRF, permissions     │
   monitor/         scheduler, recorder, retention             │
   checks/          http, tcp, ping, dns                       │
   alerts/          state machine, maintenance, outbox         │
   notifications/   email, discord, ntfy, telegram, webhook    │
   widgets/         server-side data providers                 │
   config-file/     YAML parse, apply, export, watch           │
   backup/          archive, schedule, restore                 │
   db/stores/       the only code that contains SQL            │
   └────────────────────────────────────────────────────────── ┘
          │
     SQLite file in /data       optional /config/config.yaml
```

The code is one npm workspace with three packages:

| Package           | Purpose                                                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared` | Zod schemas, types, widget and channel definitions, the template engine. Used by both sides, so the API contract is written once. |
| `apps/server`     | Fastify API, scheduler, and static file hosting for the built web app.                                                            |
| `apps/web`        | React single-page app built with Vite.                                                                                            |

## Folder structure

```
apps/server/src         server code, laid out as in the diagram above
apps/server/drizzle     SQL migrations, generated and committed
apps/server/test        unit and integration tests
apps/web/src/ui         design system: buttons, fields, dialogs, menus
apps/web/src/features   one folder per area: pages, services, settings, ...
apps/web/src/widgets    one component per widget type
packages/shared/src     shared schemas and definitions
e2e                     Playwright tests
docker                  Caddy entrypoint
docs                    user and developer documentation
```

## Data model

| Table                          | Contents                                                           |
| ------------------------------ | ------------------------------------------------------------------ |
| `users`                        | username, display name, role, argon2id hash, disabled flag, source |
| `sessions`                     | SHA-256 of the session token, CSRF token, expiry                   |
| `audit_log`                    | who did what, when, from which address                             |
| `settings`                     | one row per key **and source** (`ui` or `file`); file rows win     |
| `pages`                        | name, icon, position, visibility, allowed users, source            |
| `widgets`                      | page, type, title, grid position, config JSON, encrypted secrets   |
| `services`                     | name, url, icon, group, tags, check JSON, position, source         |
| `service_state`                | current status, since when, last latency and message               |
| `check_results`                | raw results, kept for a few days                                   |
| `check_hourly`                 | hourly totals used for uptime percentages, kept for months         |
| `service_events`               | up/down transitions                                                |
| `bookmark_groups`, `bookmarks` | groups of links, favorites                                         |
| `channels`                     | notification channel, config JSON, encrypted secrets               |
| `alert_rules`                  | services, threshold, cooldown, recovery, channels                  |
| `alert_state`                  | persisted state machine per rule and service                       |
| `maintenance_windows`          | one-off or weekly silences                                         |
| `notifications`                | outbox and delivery log                                            |

`source` is `ui` or `file`. Rows from the YAML file cannot be changed through the API.

## API surface

Everything lives under `/api`. State-changing requests need the `X-CSRF-Token` header.

| Area          | Routes                                                                                                           | Minimum role                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Session       | `GET /bootstrap`, `POST /auth/setup`, `/auth/login`, `/auth/logout`, `/auth/password`                            | none / signed in                     |
| Pages         | `GET /pages/:id`, `POST /pages`, `PATCH`/`DELETE /pages/:id`, `PUT /pages/order`, `PUT /pages/:id/layout`        | read: page visibility, write: editor |
| Widgets       | `POST /pages/:id/widgets`, `PATCH`/`DELETE /widgets/:id`, `POST /widgets/:id/duplicate`, `GET /widgets/:id/data` | read: page visibility, write: editor |
| Services      | CRUD on `/services`, `POST /services/:id/check`, `POST /services/test`, `GET /services/:id/history`              | read: visibility, write: editor      |
| Bookmarks     | CRUD on `/bookmark-groups`                                                                                       | read: visibility, write: editor      |
| Icons         | `GET /icons/...`, `GET /icons/search`, `POST /icons/upload`                                                      | read: none, write: editor            |
| Docker        | `GET /docker/containers`                                                                                         | editor                               |
| Alerts        | CRUD on `/alert-rules`, `/maintenance`, `GET /notifications`                                                     | admin                                |
| Channels      | CRUD on `/channels`, `POST /channels/test`                                                                       | admin                                |
| Users         | CRUD on `/users`, `POST /users/:id/password`                                                                     | admin                                |
| Settings      | `GET`/`PATCH /settings`                                                                                          | admin                                |
| Configuration | `GET /config/export`, `POST /config/import`, `GET /config/status`, `POST /config/reload`, `POST /config/detach`, `GET /config/schema` | admin |
| Backups       | list, create, download, upload, delete, restore                                                                  | admin                                |
| Audit         | `GET /audit`                                                                                                     | admin                                |
| Live updates  | `GET /events`                                                                                                    | filtered per visitor                 |
| Health        | `GET /health`                                                                                                    | none                                 |

## Key flows

**Check to alert.** The scheduler picks due services every second. A check runs with retries and returns one result. The recorder stores the result, updates `service_state` and the hourly totals, then passes it to the alert evaluator. The evaluator runs a pure state machine and, in the same transaction, saves the new state and queues notifications. A dispatcher sends queued notifications.

**Restarts.** The next run of each service is computed from the stored time of the last check, and alert state lives in the database, so a restart does not forget an ongoing outage and does not announce it twice.

**Configuration.** The database is what the app reads at runtime. `config.yaml` is applied on top of it at startup and whenever the file changes. See [configuration.md](configuration.md).

## Build phases

1. Repository scaffold, Docker setup, CI skeleton
2. Backend core: database, migrations, auth, roles
3. Services, check engine, scheduler
4. Frontend shell, pages, grid layout, drag-and-drop editing
5. Widgets and bookmarks
6. Alerts and notification channels
7. Settings UI, YAML import and export, backup and restore
8. Theming and dark mode polish
9. Caddy profile, documentation, release workflow

Each phase ends with passing checks and a commit.
