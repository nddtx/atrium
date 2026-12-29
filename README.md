<div align="center">
  <img src="apps/web/public/logo.svg" width="72" alt="">
  <h1>Atrium</h1>
  <p>A self-hosted homepage for your services, with built-in uptime monitoring and alerts.</p>
</div>

Atrium is the page you open first: your services with their live status, your bookmarks, the weather, a calendar and more. It also keeps checking those services, remembers how they did, and tells you when one goes down. One container, one volume, no external database.

![A page with services, bookmarks and other cards in the dark theme](docs/screenshots/dashboard-dark.png)

| Light theme | Uptime history |
| --- | --- |
| ![The same page in the light theme](docs/screenshots/dashboard-light.png) | ![Response time and uptime of one service](docs/screenshots/service-history.png) |

The screenshots show demo data.

## Features

- **Pages you arrange yourself.** Drag, resize and duplicate cards on a grid. Make as many pages as you like, each public, for members, or private.
- **Twelve kinds of cards.** Service status, service groups, bookmarks, search, clock, weather, notes, RSS, calendar, system resources, embedded pages, and values from any JSON API.
- **Uptime monitoring.** HTTP(S), TCP, ping and DNS checks with response times, history, and uptime over 24 hours, 7 days and 30 days. Status changes appear without reloading.
- **Alerts.** Rules with a failure threshold, recovery messages, cooldown and maintenance windows. Sent by email, Discord, ntfy, Telegram or webhook.
- **UI or YAML.** Everything can be set in the browser. If you prefer files, describe your setup in `config.yaml` and Atrium applies every change within seconds. The two work side by side.
- **Users and roles.** Admins, editors and viewers, enforced by the server. An audit log shows who changed what.
- **Looks good in the dark, and in the light.** Accent color, backgrounds, fonts, density and custom CSS. Both themes follow WCAG AA contrast.
- **Backups.** On a schedule or by hand, with restore from the UI.
- **Careful by default.** Runs without root, without capabilities and with a read-only file system. Passwords use argon2id, and stored tokens are encrypted.

## Quick start

You need [Docker](https://docs.docker.com/engine/install/) with Docker Compose 2.24 or newer.

```sh
git clone https://github.com/nddtx/atrium.git
cd atrium
docker compose up -d
```

Open `http://localhost:3000`, or port 3000 of your server, and create the admin account. That is all.

> [!IMPORTANT]
> Whoever opens a new installation first creates the admin account. Do this before you make the server reachable from the internet.

To change the port, the time zone or other basics, copy `.env.example` to `.env`, edit it, and run `docker compose up -d` again.

### With HTTPS

The included Caddy proxy takes care of certificates. Set these in `.env`:

```sh
ATRIUM_DOMAIN=home.example.com
ATRIUM_TRUST_PROXY=true
```

```sh
docker compose --profile https up -d
```

For a home network without a public domain, use `ATRIUM_TLS=internal`. The [HTTPS guide](docs/https.md) explains both, and how to use your own reverse proxy.

### With a configuration file

```sh
cp config/config.example.yaml config/config.yaml
```

Atrium picks up the file within a few seconds. See the [configuration reference](docs/configuration.md).

## Documentation

| Guide | Contents |
| --- | --- |
| [Installation](docs/installation.md) | Requirements, updates, moving, troubleshooting |
| [Configuration](docs/configuration.md) | Every key of `config.yaml`, import and export |
| [HTTPS and reverse proxies](docs/https.md) | Caddy with a public or internal certificate, nginx, Traefik |
| [Notifications](docs/notifications.md) | Email, Discord, ntfy, Telegram, webhooks, alert rules |
| [Users and permissions](docs/users-and-permissions.md) | Roles, page visibility, what each role can do |
| [Backup and restore](docs/backup-and-restore.md) | What a backup holds, and moving to another machine |
| [Docker discovery](docs/docker-discovery.md) | Find containers automatically, and the risk of doing so |
| [Developing cards](docs/developing-widgets.md) | Add your own card type |
| [Authentication](docs/authentication.md) | How sign-in works, and where OIDC would fit |
| [Decisions](docs/DECISIONS.md) and [plan](docs/PLAN.md) | Architecture, and why it is this way |

## Development

You need Node.js 26 or newer.

```sh
npm ci --ignore-scripts
npm run dev
```

Open `http://localhost:5173`. [CONTRIBUTING.md](CONTRIBUTING.md) explains the structure of the code and the checks.

## License

Copyright Nicholas D. Licensed under the [Apache License 2.0](LICENSE).

Icons come from [Lucide](https://lucide.dev), [Simple Icons](https://simpleicons.org) and [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons). Weather data comes from [Open-Meteo](https://open-meteo.com) unless you choose another provider. Logos and names of other products belong to their owners.
