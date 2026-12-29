# Backup and restore

## What a backup contains

A backup is one `.tar.gz` file with:

- the database: pages, cards, services, history, alerts, users, settings and the audit log
- uploaded icons
- a copy of `config.yaml`, if you use one

It does **not** contain the encryption key `secret.key`. Without that key, nobody can read the stored passwords and tokens in a backup, so a backup that falls into the wrong hands does less harm. Password hashes and session hashes are in it, so still keep backups private.

> [!IMPORTANT]
> Save a copy of `secret.key` once, in a safe place such as a password manager:
>
> ```sh
> docker compose cp atrium:/data/secret.key .
> ```
>
> You need it to restore on another machine. If it is lost, everything else can be restored, but you have to enter the passwords and tokens of channels and cards again.
>
> With `ATRIUM_SECRET_KEY` in `.env`, there is no key file. Save that value instead.

## Make backups

**Settings, Backup** shows all backups. **Back up now** makes one at once. The schedule makes one every day at 03:30 by default, and deletes the oldest when there are more than you want to keep. Backups that you made by hand or uploaded are never deleted automatically.

The files are in `/data/backups`, in the same volume as the data. That helps after a mistake, but not after a broken disk. Copy them to another machine regularly:

```sh
docker compose cp atrium:/data/backups ./atrium-backups
```

## Restore

Choose the restore button next to a backup, or upload a file first. Then:

1. Atrium saves the current state as a new backup, so you can go back.
2. All data is replaced. Changes since the backup are lost, including history.
3. Everyone is signed out. The passwords from the backup are valid again.

`config.yaml` is not changed by a restore, and stays in charge of the items it defines. If you need the version from the backup, unpack the file and copy it yourself.

A backup can be restored in the same or a newer version of Atrium, not in an older one.

## Move to another machine

1. On the old machine, make a backup and download it. Copy `secret.key`, `.env` and the `config` folder.
2. On the new machine, start Atrium with the same `.env` and `config`.
3. Replace the new key with the old one, and restart:

   ```sh
   docker compose exec -T atrium sh -c 'cat > /data/secret.key' < secret.key
   docker compose restart atrium
   ```

4. Open Atrium, create a temporary admin account, and restore the backup under **Settings, Backup**. Sign in with your old account.

## Export instead of backup

**Export as YAML** saves the configuration as text: pages, cards, services, bookmarks, alerts, settings and users without passwords. It is meant for version control and for sharing a setup. It has no history and no uploaded icons, and secrets only if you ask for them. See [Configuration](configuration.md#import-and-export).
