# Configuration

There are three ways to configure Atrium, and you can combine them:

- **In the browser.** Everything can be set there.
- **With `config.yaml`.** For setups that you keep in files or in version control.
- **With environment variables.** Only for what is needed to start: ports, folders and security. They are explained in [`.env.example`](../.env.example).

## How `config.yaml` works

Put the file at `config/config.yaml`. An example is in [`config/config.example.yaml`](../config/config.example.yaml).

- Atrium loads it at the start, and again within a few seconds after a change.
- Its pages, services and other items appear next to those from the UI. They have a lock, and can only be changed in the file.
- A setting in the file wins over the same setting in the UI. Remove it from the file, and the value from the UI returns.
- An item that you remove from the file is deleted, together with its history. Users are the exception: they become normal users.
- If the file has a mistake, nothing changes. **Settings, Backup** and the log show the line and the reason.
- If the whole file disappears, nothing is deleted. To continue in the UI, choose **Unlock the items** under **Settings, Backup**.

An `id` connects an item with its history and with other items. It has lowercase letters, digits and `-`. If you change it, Atrium sees a new item.

### Help in your editor

Editors that understand JSON Schema complete the keys and mark mistakes. The first line of the example file turns this on in VS Code with the YAML extension:

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/nddtx/atrium/main/docs/schema/config.schema.json
version: 1
```

The schema is in [`docs/schema/config.schema.json`](schema/config.schema.json), and a running Atrium serves its own version to admins at `/api/config/schema`.

### Secrets

Do not write passwords into the file. Put them in `.env`, which is passed to the container, and refer to them:

```yaml
channels:
  - id: phone
    name: Phone
    type: ntfy
    config:
      topic: my-home-alerts
      token: ${NTFY_TOKEN}
```

`${NAME:-text}` uses `text` if the variable is not set. Without that, a missing variable is an error. Write `$${` for a literal `${`. After a change of `.env`, run `docker compose up -d`.

You can also leave a secret out of the file and enter it in the UI. Atrium keeps it, and does the same with an import.

## Top level

| Key | Contents |
| --- | --- |
| `version` | Always `1` |
| `settings` | [Settings](#settings) |
| `services` | [Services](#services) with their checks |
| `bookmarks` | [Bookmark groups](#bookmarks) |
| `pages` | [Pages](#pages) with their [cards](#cards) |
| `channels` | [Notification channels](#channels) |
| `alertRules` | [Alert rules](#alert-rules) |
| `maintenance` | [Maintenance windows](#maintenance) |
| `users` | [Users](#users), without passwords |

All of them are optional. Unknown keys are an error, so that a typing mistake does not go unnoticed.

## Settings

```yaml
settings:
  general:
    siteTitle: Home
    homePage: start
  appearance:
    theme: dark
    accent: "#0f7c8a"
  backup:
    time: "04:00"
```

### `general`

| Key | Default | Meaning |
| --- | --- | --- |
| `siteTitle` | `Atrium` | Name at the top and in the browser tab |
| `homePage` | empty | Id of the page that opens first. Empty opens the first page that the visitor can see. |
| `timeZone` | empty | Time zone for backups and maintenance windows, for example `Europe/Amsterdam`. Empty uses `TZ`. |
| `hourCycle` | `24h` | `24h` or `12h` |
| `weekStart` | `monday` | `monday` or `sunday` |
| `openLinksInNewTab` | `true` | For services, bookmarks and feeds |
| `rawHistoryDays` | `7` | Days to keep every check result, 1 to 90 |
| `hourlyHistoryDays` | `90` | Days to keep hourly totals, 30 to 1095 |

### `appearance`

| Key | Default | Meaning |
| --- | --- | --- |
| `theme` | `system` | `system`, `light` or `dark`. Visitors can choose their own. |
| `accent` | `#2b66d9` | Color of buttons and links |
| `font` | `hanken` | `hanken`, `inter`, `serif`, `mono` or `system` |
| `density` | `comfortable` | `comfortable` or `compact` |
| `backgroundType` | `default` | `default`, `solid`, `gradient` or `image` |
| `backgroundColor` | `#e8edf2` | For `solid` |
| `gradientFrom`, `gradientTo` | `#dfe9f5`, `#f3ede4` | For `gradient` |
| `gradientAngle` | `160` | Degrees, 0 to 360 |
| `backgroundImage` | empty | Address of an image, for `image` |
| `backgroundDim` | `30` | Percent of darkening over the image (lightening in the light theme), 0 to 90 |
| `cardOpacity` | `100` | Percent, 20 to 100 |
| `cardBlur` | `0` | Blur behind see-through cards in pixels, 0 to 40 |
| `customCss` | empty | Your own CSS. `@import` and HTML are removed. |

### `backup`

| Key | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | Make scheduled backups |
| `frequency` | `daily` | `daily` or `weekly` |
| `time` | `03:30` | Time of day |
| `keep` | `14` | Number of scheduled backups to keep |

## Services

```yaml
services:
  - id: jellyfin
    name: Jellyfin
    url: http://192.168.1.10:8096
    icon: di:jellyfin
    group: Media
    tags: [video]
    check:
      type: http
      url: http://192.168.1.10:8096/health
      interval: 60
```

| Key | Default | Meaning |
| --- | --- | --- |
| `id`, `name` | required | |
| `url` | empty | Opens on a click |
| `icon` | empty | See [Icons](#icons). Empty shows the first letter. |
| `description` | empty | |
| `group` | empty | Services with the same text belong together |
| `tags` | none | For the quick search |
| `kind` | `internal` | `internal` for something you host, `external` for a third-party site |
| `check` | none | See below |

### Checks

Every check has a `type`, and these keys:

| Key | Default | Meaning |
| --- | --- | --- |
| `interval` | `60` | Seconds between checks, at least 10 |
| `timeout` | `10` | Seconds before an attempt fails |
| `retries` | `1` | Extra attempts before the check counts as failed |

`type: http`

| Key | Default | Meaning |
| --- | --- | --- |
| `url` | the `url` of the service | Address to check |
| `method` | `GET` | `GET`, `HEAD` or `POST` |
| `expectedStatus` | `200-299` | Codes and ranges, for example `200-299,401` |
| `keyword` | empty | Text to look for in the answer |
| `keywordMode` | `present` | `present`, or `absent` to fail when the text appears |
| `followRedirects` | `true` | |
| `ignoreTlsErrors` | `false` | For self-signed certificates |

`type: tcp` needs `host` and `port`. It succeeds if a connection is accepted.

`type: ping` needs `host`.

`type: dns`

| Key | Default | Meaning |
| --- | --- | --- |
| `hostname` | required | Name to look up |
| `recordType` | `A` | `A`, `AAAA`, `CNAME`, `MX`, `NS`, `TXT`, `SRV` or `PTR` |
| `resolver` | empty | DNS server to ask. Empty uses the one of the system. |
| `expectedValue` | empty | Fail unless a record contains this text |

`type: none` turns the check off.

## Icons

| Form | Source |
| --- | --- |
| `di:jellyfin` | [Dashboard Icons](https://dashboardicons.com), in color. Atrium downloads each icon once. |
| `si:github` | [Simple Icons](https://simpleicons.org), in the text color |
| `lucide:house` | [Lucide](https://lucide.dev/icons), in the text color |
| `https://example.com/icon.png` | Any image |
| `upload:<file>` | An icon that you uploaded in the UI |
| `NAS` or an emoji | Up to three characters |

## Bookmarks

```yaml
bookmarks:
  - id: reading
    name: Reading
    links:
      - name: Hacker News
        url: https://news.ycombinator.com
        icon: si:ycombinator
        favorite: true
```

A link has a `name` and a `url`, and optionally `icon`, `description` and `favorite`. Favorites from all groups can be shown together on one card. Besides web addresses, links can start with `mailto:`, `tel:`, `ssh:`, `sftp:`, `ftp:`, `smb:`, `rdp:`, `vnc:` or `steam:`.

## Pages

```yaml
pages:
  - id: start
    name: Start
    icon: lucide:house
    visibility: private
    allowedUsers: [sam]
    widgets:
      - id: start-clock
        type: clock
        x: 0
        y: 0
        w: 3
        h: 2
```

| Key | Default | Meaning |
| --- | --- | --- |
| `id`, `name` | required | The id is part of the address: `/p/start` |
| `icon` | `lucide:layout-dashboard` | |
| `visibility` | `members` | `public`, `members` or `private`, see [Users and permissions](users-and-permissions.md) |
| `allowedUsers` | none | Viewers who can open a private page |
| `widgets` | none | The cards |

## Cards

Every card has these keys:

| Key | Default | Meaning |
| --- | --- | --- |
| `id` | required | Unique across all pages |
| `type` | required | See below |
| `title` | empty | Heading of the card |
| `x`, `w` | required | Position and width in columns. The grid has 12. |
| `y`, `h` | required | Position and height in rows |
| `config` | depends | The options of the type |

On narrow screens the cards are stacked from top to bottom and left to right.

| Type | Options in `config` (with default) |
| --- | --- |
| `service` | `serviceId` (required), `showUptime` (`true`), `showHistory` (`true`) |
| `service-group` | `group` (empty shows all services), `layout` (`list` or `tiles`), `showDescription` (`true`) |
| `system` | `showCpu`, `showMemory`, `showDisk`, `showUptime` (all `true`), `diskPath` (the data folder) |
| `bookmarks` | `groupId` (empty shows the favorites), `layout` (`list` or `icons`) |
| `search` | `engines` (a list of `name` and `url`, with `%s` for the text), `autofocus` (`false`) |
| `clock` | `timeZone` (that of the visitor), `showSeconds` (`false`), `showDate` (`true`) |
| `weather` | `location` or `latitude` and `longitude`, `provider` (`open-meteo` or `openweathermap`), `apiKey` (secret, for OpenWeatherMap), `units` (`metric` or `imperial`), `days` (`4`) |
| `note` | `text`, in Markdown |
| `rss` | `url`, `limit` (`10`), `showDate` (`true`) |
| `calendar` | `feeds` (a list of `name` and `url` of iCal addresses), `showAgenda` (`true`) |
| `iframe` | `url`, `allowSameOrigin` (`false`, needed by sites that you sign in to) |
| `custom-api` | see below |

### Values from an API

The type `custom-api` requests JSON and shows values from it.

```yaml
pages:
  - id: garden
    name: Garden
    widgets:
      - id: greenhouse
        type: custom-api
        title: Greenhouse
        x: 0
        y: 0
        w: 3
        h: 3
        config:
          url: http://192.168.1.20/api/sensors
          headers: "Authorization: Bearer ${GREENHOUSE_TOKEN}"
          refreshSeconds: 60
          rows:
            - label: Temperature
              template: "{{ sensors[0].temperature | round:1 }} °C"
            - label: Water
              template: "{{ tank.level | percent }}"
```

| Option | Default | Meaning |
| --- | --- | --- |
| `url` | required | |
| `method`, `body` | `GET` | `GET` or `POST`, with an optional body |
| `headers` | empty | One per line. Stored encrypted. |
| `rows` | `{{ value }}` | A list of `label` and `template` |
| `refreshSeconds` | `60` | At least 10 |
| `link` | empty | Opens on a click |

A template puts a value between double braces. The path uses dots and `[number]`. Filters change the value and can follow each other:

| Filter | Example | Result |
| --- | --- | --- |
| `round:digits` | `{{ 21.456 \| round:1 }}` | `21.5` |
| `multiply:n`, `divide:n` | `{{ seconds \| divide:60 \| round }}` | |
| `number` | `1234567` | `1,234,567` |
| `bytes` | `1536` | `1.5 KB` |
| `percent:digits` | `0.42` | `42%` |
| `upper`, `lower` | | |
| `truncate:length` | | Cuts off long text, 50 characters by default |
| `default:"text"` | `{{ name \| default:"unknown" }}` | For missing or empty values |
| `join:", "` | | Makes text from a list |
| `length` | | Number of entries or characters |
| `json` | | The value as JSON, for webhooks |

## Channels

```yaml
channels:
  - id: team
    name: Team chat
    type: discord
    config:
      webhookUrl: ${DISCORD_WEBHOOK}
```

`type` is `email`, `discord`, `ntfy`, `telegram` or `webhook`. `enabled: false` turns a channel off. The options of each type are in the [notification guide](notifications.md).

## Alert rules

```yaml
alertRules:
  - id: critical
    name: Critical services
    services: [router, jellyfin]
    channels: [phone]
    failureThreshold: 2
    cooldownMinutes: 60
```

| Key | Default | Meaning |
| --- | --- | --- |
| `id`, `name` | required | |
| `enabled` | `true` | |
| `services` | all | Ids of services |
| `channels` | required | Ids of channels |
| `failureThreshold` | `3` | Failed checks in a row before an alert |
| `notifyRecovery` | `true` | Also send a message when the service is back |
| `cooldownMinutes` | `30` | Minimum time between two alerts for the same service |

## Maintenance

```yaml
maintenance:
  - id: updates
    name: Weekly updates
    services: [jellyfin]
    schedule:
      type: weekly
      days: [sun]
      startTime: "03:00"
      durationMinutes: 60
  - id: move
    name: Moving the server
    schedule:
      type: once
      start: "2027-03-01T09:00:00+01:00"
      end: "2027-03-01T17:00:00+01:00"
```

Without `services`, a window applies to all of them. Weekly windows use the time zone from the settings.

## Users

```yaml
users:
  - username: sam
    displayName: Sam
    role: viewer
```

`role` is `admin`, `editor` or `viewer`. `disabled: true` locks an account. The file cannot contain a password: an admin sets one under **Settings, Users**, and until then the user cannot sign in.

## Import and export

**Settings, Backup** can export everything as YAML, in the same format as `config.yaml`. Secrets are left out unless you ask for them. Password hashes are never included.

**Import YAML** first shows what would change. **Add and update** keeps everything that is not in the file. **Replace everything** deletes it, except users and items from `config.yaml`.

An import creates normal items that you can edit in the UI. To manage them as a file instead, save the export as `config/config.yaml`. Atrium then takes over the items with the same ids, and their history stays.
