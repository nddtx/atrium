# Security

## Supported versions

Only the latest release receives security fixes.

## Report a vulnerability

Please do not open a public issue. Use [private vulnerability reporting](https://github.com/nddtx/atrium/security/advisories/new) on GitHub and describe how to reproduce the problem.

## What Atrium protects

- **Accounts.** Passwords are hashed with argon2id. Sign-in is limited to 5 failed attempts per account and 20 per address in 15 minutes.
- **Sessions.** The cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` over HTTPS. Only a hash of the token is stored. A new password, a disabled account and a restore end sessions at once.
- **Requests.** Everything that changes something needs a token of the session and must come from the same site.
- **Permissions.** The server checks the role on every request, and leaves out content that a user may not see.
- **Secrets.** Passwords and tokens of channels and cards are encrypted with AES-256-GCM. The API never returns them.
- **The container.** It runs without root, without capabilities and with a read-only file system.

## What you should know

- **Editors are trusted.** They choose addresses that the server requests, including those in your private network. That is the purpose of a monitoring tool. Do not make someone an editor if they should not reach your network.
- **Whoever can read the data volume can read everything**, because the encryption key is stored there. The encryption protects backups and copies of the database. Set `ATRIUM_SECRET_KEY` to keep the key out of the volume.
- **Access to the Docker socket equals root on the host.** Discovery is off by default. Read [docs/docker-discovery.md](docs/docker-discovery.md) first.
- **Plain HTTP can be overheard.** Use HTTPS as soon as the network is not entirely yours. See [docs/https.md](docs/https.md).
- **The first visitor creates the admin account.** Finish the setup before you make the server reachable for others.
