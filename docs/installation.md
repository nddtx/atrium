# Installation

## Requirements

- A computer with Linux, or Docker Desktop on Windows or macOS. The image runs on amd64 and arm64, for example a Raspberry Pi 4 with a 64-bit system.
- Docker with Docker Compose 2.24 or newer. Check with `docker compose version`.
- About 200 MB of memory, and disk space for the history. A service that is checked every minute adds roughly 1 MB.

## Install

```sh
git clone https://github.com/nddtx/atrium.git
cd atrium
cp .env.example .env
docker compose up -d
```

The copy of `.env.example` is optional. It is the place for the port, the time zone and other basics, and each line explains itself.

Compose downloads the image. If it cannot be downloaded, Compose builds it from the source, which takes a few minutes.

Open `http://localhost:3000` (or the address of your server) and create the admin account. The first page comes with a few cards. Choose **Edit page** to change it.

## Files and volumes

| Place | Contents |
| --- | --- |
| Volume `atrium-data`, mounted at `/data` | Database, uploaded icons, backups, encryption key |
| Folder `config`, mounted at `/config` | Your optional `config.yaml`, read-only for Atrium |
| `.env` | Settings for Compose and the container |

Inside the data volume:

| File | Contents |
| --- | --- |
| `atrium.db` | Everything you configure, and the history |
| `secret.key` | The key for stored passwords and tokens. Keep a copy in a safe place. |
| `uploads/` | Uploaded icons |
| `icon-cache/` | Downloaded Dashboard Icons. Can be deleted. |
| `backups/` | Backups, see [Backup and restore](backup-and-restore.md) |

## Update

```sh
git pull
docker compose pull
docker compose up -d
```

The database is upgraded at the start. Make a backup first (**Settings, Backup, Back up now**), because an older version cannot open an upgraded database.

For predictable updates, pin a version in `.env`:

```sh
ATRIUM_IMAGE=ghcr.io/nddtx/atrium:0.1.0
```

## Build the image yourself

```sh
docker compose up -d --build
```

## Without Docker

This needs Node.js 26 or newer, and the `ping` program for ping checks.

```sh
npm ci --ignore-scripts
npm run build
ATRIUM_DATA_DIR="$PWD/data" ATRIUM_CONFIG_FILE="$PWD/config/config.yaml" npm start
```

Use absolute paths, because the server runs in its own folder. The other variables are listed in `.env.example`.

## Remove

`docker compose down` stops Atrium and keeps the data. `docker compose down --volumes` also **deletes all data**, including the backups in the volume.

## Troubleshooting

**Start with the log:** `docker compose logs atrium`. For more detail, set `ATRIUM_LOG_LEVEL=debug`.

**I forgot the admin password.** Set a new one from the server. The command prints a random password.

```sh
docker compose exec atrium node apps/server/dist/reset-password.js admin
```

**The page does not open.** Look at `docker compose ps`. If the port is already in use, set another `ATRIUM_HTTP_PORT` in `.env`.

**A check fails, but the service works in my browser.** Atrium checks from inside its container. There, `localhost` is the container itself. Use the address of the server, or the name of the container if both are in the same Docker network. Your browser may also use a DNS server that the container does not know. **Test check** in the service form shows the reason.

**A check fails with a certificate error.** The service uses a self-signed certificate. Turn on **Ignore certificate errors** for that check.

**Ping checks fail with "permission denied".** The container needs the setting `net.ipv4.ping_group_range`, which `docker-compose.yml` contains. If you start the container in another way, add `--sysctl net.ipv4.ping_group_range="0 2147483647"`.

**An embedded page stays empty.** Many sites forbid to be shown inside another page. That cannot be changed from the outside. A page with plain `http://` also stays empty when Atrium itself uses HTTPS.

**The status does not update live behind my proxy.** The proxy probably holds back the event stream. See [HTTPS and reverse proxies](https.md).

**"Too many failed attempts" for everyone.** Atrium sees every visitor with the address of the proxy. Set `ATRIUM_TRUST_PROXY=true`.
