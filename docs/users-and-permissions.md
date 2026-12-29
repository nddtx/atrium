# Users and permissions

The first visitor creates the admin account. After that, admins add users under **Settings, Users**. Nobody can register on their own.

## Roles

| | Not signed in | Viewer | Editor | Admin |
| --- | :---: | :---: | :---: | :---: |
| Open public pages | yes | yes | yes | yes |
| Open pages for members | | yes | yes | yes |
| Open private pages | | if listed | yes | yes |
| Change pages, cards, services, bookmarks and icons | | | yes | yes |
| Run checks, see why a check failed | | | yes | yes |
| Add services from Docker (if turned on) | | | yes | yes |
| Alert rules, maintenance, channels | | | | yes |
| Users, settings, appearance | | | | yes |
| Backups, import and export, audit log | | | | yes |

The server checks every request. The UI only hides what would be refused anyway.

> [!NOTE]
> Editors decide which addresses the server requests, for checks, feeds and API cards. They can reach whatever the server can reach. Only make people editors if you trust them with your network.

## Who sees a page

Each page has a visibility, under **Edit page, Page settings**:

| Visibility | Who can open it |
| --- | --- |
| Public | Everyone, without signing in |
| Members | Everyone with an account. The default. |
| Private | Editors, admins, and the viewers that you choose |

Visitors and viewers only receive services and bookmarks that are on a page they can open. Something that only appears on a private page is also missing from their search and live updates. A private page answers like one that does not exist.

Two things to remember for a public page:

- A service group card for **All services**, or a bookmark card for **Favorites**, makes all of them public.
- Visitors see names, addresses, status and uptime. The reason of a failure and the settings of cards that load data stay hidden.

If no page is public, visitors see the sign-in form.

## Manage users

- **Reset password** sets a new password and signs the user out everywhere. Tell the user to change it in the account menu.
- **Disable** ends all sessions at once and keeps the account.
- **Delete** cannot be undone. The user stays visible by name in the audit log.

The last admin who can sign in cannot be deleted, disabled or given another role. If nobody knows the password, use the [command for a forgotten password](installation.md#troubleshooting).

Users can also be listed in [`config.yaml`](configuration.md#users), without a password.

## Sign-in

A session ends 30 days after the last visit. `ATRIUM_SESSION_DAYS` changes that. Changing your password signs you out on all other devices.

After 5 failed attempts for one account, or 20 in total, an address has to wait up to 15 minutes. The account itself is never locked, because then anyone could lock you out.

## Audit log

**Settings, Audit log** lists sign-ins and administrative changes with time, user and address. It never contains passwords or tokens. Entries are kept for a year.
