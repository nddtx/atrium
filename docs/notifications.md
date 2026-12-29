# Notifications

Two things work together:

- A **channel** is a place where messages go, for example a Discord server or your phone. **Settings, Notifications**
- An **alert rule** decides when a message is sent, about which services, and to which channels. **Settings, Alerts**

Both need the role admin.

## Set up a channel

Open **Settings, Notifications** and choose a type. Fill in the form, press **Send test**, and save when the message has arrived. Passwords and tokens are stored encrypted and never shown again. Leave such a field as it is to keep the stored value.

The same options work in `config.yaml`. The tables below use the names from the file.

### ntfy

[ntfy](https://ntfy.sh) sends messages to your phone or desktop.

1. Install the ntfy app and subscribe to a topic. On the public server, everyone who knows the name of a topic can read it, so choose one that is hard to guess.
2. Enter the same topic in Atrium.

| Option | Default | |
| --- | --- | --- |
| `serverUrl` | `https://ntfy.sh` | Your own server, if you have one |
| `topic` | required | |
| `token` | empty | Access token for a protected topic (secret) |
| `priority` | `"4"` | `"1"` to `"5"`, for outages. Other messages use 3. |

### Discord

1. In Discord, open **Server Settings, Integrations, Webhooks** and create a webhook for the channel.
2. Copy its address into Atrium.

| Option | Default | |
| --- | --- | --- |
| `webhookUrl` | required | (secret) |
| `username` | `Atrium` | Name of the sender |
| `mention` | empty | `@here`, `@everyone` or `<@&role id>`. Only used for outages. |

### Email

You need the details of a mail server (SMTP). Many providers require an app password instead of your normal one. For Gmail, use `smtp.gmail.com`, port 587, STARTTLS, and an app password from your Google account.

| Option | Default | |
| --- | --- | --- |
| `host` | required | |
| `port` | `587` | |
| `security` | `starttls` | `starttls` (usually port 587), `tls` (usually port 465) or `none` |
| `allowInvalidCertificate` | `false` | For a mail server with a self-signed certificate |
| `username`, `password` | empty | (the password is secret) |
| `from` | required | `Atrium <atrium@example.com>` |
| `to` | required | Several addresses separated by commas |

### Telegram

1. Write to [@BotFather](https://t.me/BotFather), send `/newbot`, and copy the token.
2. Write something to your new bot, or add it to a group and write there.
3. Open `https://api.telegram.org/bot<token>/getUpdates` in your browser. The number after `"chat":{"id":` is the chat ID. Groups have a negative number.

| Option | Default | |
| --- | --- | --- |
| `botToken` | required | (secret) |
| `chatId` | required | A number, or `@name` of a public channel |
| `silent` | `false` | Deliver without sound |

### Webhook

Sends JSON to any address, for example to Home Assistant, n8n or Gotify.

| Option | Default | |
| --- | --- | --- |
| `url` | required | |
| `method` | `POST` | `POST` or `PUT` |
| `headers` | empty | One per line, for example `Authorization: Bearer abc` (secret) |
| `template` | see below | The body |

The default body:

```
{
  "event": {{ event | json }},
  "service": {{ service.name | json }},
  "title": {{ title | json }},
  "message": {{ message | json }},
  "time": {{ time | json }}
}
```

| Value | Contents |
| --- | --- |
| `event` | `down`, `recovery` or `test` |
| `title` | For example `Jellyfin is down` |
| `message` | The reason and the duration |
| `time` | ISO 8601, in UTC |
| `service.name`, `service.url`, `service.group`, `service.id` | |

End every value with `| json`, which adds the quotation marks and escapes special characters. The other [template filters](configuration.md#values-from-an-api) also work. For Gotify, use the address `https://gotify.example.com/message?token=...` and this body:

```
{ "title": {{ title | json }}, "message": {{ message | json }}, "priority": 8 }
```

## Alert rules

A new rule applies to all services, waits for 3 failed checks in a row, reports the recovery, and has a cooldown of 30 minutes. That is a good start for most.

**Failed checks in a row.** With an interval of 60 seconds and a threshold of 3, you hear about an outage after two to three minutes. Short hiccups stay silent. A check has its own retries, which happen before it counts as failed.

**Recovery.** Only sent if the outage was reported.

**Cooldown.** After an alert, the next outage of the same service waits until the cooldown is over. If the service is still down then, you get the alert. This limits messages about a service that keeps going up and down.

Several rules can cover the same service, for example a quick one to your phone and a slow one to email.

## Maintenance windows

During a maintenance window no alerts are sent, and failures do not count against the uptime. Checks continue, so you can watch the service come back. If it is still down when the window ends, counting starts at that moment.

Windows can be planned once or every week, for some services or all. The time zone is in **Settings, General**.

## When a message does not arrive

**Settings, Notifications** lists recent messages with their result and the reason for a failure. Atrium tries again up to three times.

If Atrium is stopped while it sends a message, that message is marked as failed and not repeated, because it may have arrived. A restart never sends an alert twice.

One thing Atrium cannot do is report its own outage, or that of your internet connection. For that, let a service outside your home watch `/api/health`.
