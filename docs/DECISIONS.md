# Decisions

Each entry says what was chosen, why, and what was given up. Add a new entry when you change direction, and leave the old one in place with a note.

## Stack

### 1. TypeScript everywhere, in one npm workspace

The server, the web app and the shared schemas use one language. A request body, a form and a line in `config.yaml` are validated by the same Zod schema in `packages/shared`. npm workspaces are enough for three packages, so there is no extra monorepo tool.

### 2. Fastify for the HTTP server

Fastify is mature, has maintained plugins for cookies, uploads, security headers and static files, and can be tested without opening a port. Hono is smaller, but its strength is running on many platforms, which a Node-only server does not need.

### 3. SQLite with better-sqlite3 and Drizzle

- One file, no second container, easy backups.
- Drizzle generates plain SQL migrations from `schema.ts`. They are committed in `apps/server/drizzle` and run at startup.
- better-sqlite3 is synchronous. That makes "store the result, update the alert state, queue the notification" one simple transaction.
- All queries live in `apps/server/src/db/stores`. Another database would mean new stores with the same functions. An asynchronous driver would also make those functions asynchronous, which touches their callers.

### 4. React, Vite and Tailwind CSS with a small design system

React has the best-supported grid library for this purpose (react-grid-layout). The components in `apps/web/src/ui` are written for this project and use native elements such as `<dialog>` and `<select>`. They bring focus handling and keyboard support with them, and no component library has to be kept up to date.

### 5. Node.js 26 (LTS), without a compile step in development

Node runs TypeScript directly by removing the types. `npm run dev` and the scripts need no extra tools. This allows only TypeScript syntax that can be erased, so there are no enums or parameter properties, and `erasableSyntaxOnly` enforces it. For production, esbuild makes one bundle.

### 6. Biome for linting and formatting

One fast tool with one configuration file. ESLint's TypeScript plugin does not support TypeScript 7 yet.

## Configuration

### 7. The database is the source of truth, and the file is applied on top

`config.yaml` is optional. When it exists, its items are written to the database and marked with `source = 'file'`. The API refuses to change them, and the UI shows a lock. Items made in the UI stay next to them.

Settings are stored per key and per source. When a key leaves the file, the value from the UI returns.

### 8. Readable ids

Pages, services and cards have ids such as `jellyfin` instead of random ones, because people read and write them in YAML. The id is made from the first name and never changes, so history and references survive a rename.

### 9. The file is polled

The server looks at the time and size of `config.yaml` every three seconds. File events often do not arrive on bind mounts and network shares.

### 10. A missing or broken file changes nothing

If the file has an error, or disappears, the last good configuration stays active. Otherwise, a typing mistake or a volume that is not mounted would delete services together with their history. To hand the items back to the UI, remove the file and choose "Unlock the items".

### 11. Users that leave the file are kept

They become normal users instead of being deleted. Removing an account should be a deliberate act.

### 12. Exports leave out secrets

An export contains no secrets unless an admin asks for them, and never password hashes. An import keeps the stored secret if the file does not mention it, and lists the channels that still need one.

## Monitoring and alerts

### 13. One in-process scheduler

A loop looks once a second for checks that are due. A job queue would need another service without adding anything for a single process. The next run is calculated from the stored time of the last check, so restarts do not cause a burst of checks.

### 14. Alerts are at most once

The new alert state and the queued notifications are written in one transaction, so nothing is lost or repeated by a crash. If the server stops in the middle of sending, that one notification is marked as failed and not repeated, because it may have arrived. Failed deliveries are retried three times.

### 15. Maintenance freezes the state

During a maintenance window, checks still run and their results are stored, but failures do not count against the uptime and alert states do not move. An outage that lasts longer than the window is counted from the end of the window.

### 16. Hourly totals

Raw results are kept for 7 days and hourly totals for 90 days by default. Percentages over 30 days are calculated from at most 720 rows per service.

### 17. Ping uses the system program

Node has no ICMP support. `ping` works without root and without capabilities through unprivileged ICMP sockets, which `docker-compose.yml` allows with one sysctl. The host name is validated and passed as one argument, never through a shell.

## Security

### 18. Sessions in the database

The cookie holds a random token and the database holds its SHA-256 hash. Sessions can be ended at once, which signed tokens cannot offer without extra bookkeeping.

### 19. CSRF protection in two layers

Requests that change something must come from the same site (`Sec-Fetch-Site` or `Origin`) and must carry the token of the session in a header. The cookie is also `SameSite=Lax`.

### 20. Server-side requests may reach private addresses

Monitoring the local network is the purpose of the app, so private addresses are allowed for editors and admins. Link-local addresses are blocked, because cloud providers serve credentials there. Custom headers never follow a redirect to another site, and a stored secret is dropped when the address of a card changes.

### 21. Viewers only receive what their pages show

A service or bookmark that only appears on a private page is left out of lists, search and live updates. Error messages of checks go to editors only, because they can contain internal addresses.

### 22. The proxy header is not trusted by default

`X-Forwarded-For` is ignored unless `ATRIUM_TRUST_PROXY` is set, because a direct visitor could fake it. The cookie is marked `Secure` whenever a proxy reports HTTPS, since nobody gains anything by faking that.

### 23. Backups do not contain the encryption key

Someone who finds a backup cannot read the stored secrets. The price is that `secret.key` has to be saved separately when you move to another machine. This is explained in the backup guide.

### 24. Restores copy rows instead of swapping the file

The backup is brought up to the current schema first, and then all tables are replaced in one transaction. There is no moment with half a database and no restart. A backup of the current state is made automatically before that.

## Interface

### 25. Two icon styles

Lucide and Simple Icons come with the app and are drawn in the text color, so they are readable in both themes. Dashboard Icons keep their colors. They are downloaded once by the server and then served from the data folder, so browsers never contact a third party for them.

### 26. Live updates through Server-Sent Events

Updates only flow from the server to the browser. SSE needs no protocol upgrade, works through every proxy, and browsers reconnect on their own. Each stream starts with a revision number. If it differs from the one of the loaded data, the browser loads the data again, so changes during a connection break are not missed.

### 27. Stacked cards on small screens

Below 640 pixels, cards become one column in reading order: top to bottom, then left to right. Below 860 pixels they take half or the full width. A separate mobile layout would double the work of arranging a page.

### 28. Our own rules for moving cards with the keyboard

react-grid-layout handles the mouse and touch. Its keyboard support is missing, so `arrange.ts` moves and resizes cards with small pure functions that follow the same rules (no overlap, no gaps above a card).

### 29. Dialogs at the end of the document

A dialog can open another one, for example "New service" from the settings of a card. If both are forms, the browser sees a form inside a form and reloads the page on submit. Every dialog is therefore placed at the end of `<body>`.

### 30. The settings load on demand

Most visits never open the settings, so their code is a separate file. The rest is one bundle, because the pages of the app share nearly all of it.

## Repository

### 31. Repository address

Links and the image name use `github.com/nddtx/atrium` and `ghcr.io/nddtx/atrium`. If the repository moves, search for `nddtx/atrium`.

### 32. Rootless container with a read-only file system

The image runs as user 1000 without capabilities. Only `/data` and `/tmp` are writable.

### 33. A command for a forgotten password

There is no "forgot password" link, because a home server often has no way to send mail. Whoever can run a command in the container controls the data anyway, so `reset-password.js` adds no risk.
