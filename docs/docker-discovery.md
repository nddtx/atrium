# Docker discovery

Atrium can list the containers on its host, so that you can add them as services with two clicks. It is off by default.

> [!CAUTION]
> Whoever controls the Docker socket controls the host. A program with access to it can start a container that reads and changes every file, as root. Mounting the socket with `:ro` does not prevent this: it protects the socket file, not what is sent through it. If someone finds a weakness in Atrium, this access turns it into control of your server.

Atrium itself only sends one kind of request, "list the containers", and never starts, stops or changes anything. The safer setup below makes sure that nothing else is possible.

## Recommended: with a socket proxy

A socket proxy sits in between and only lets chosen requests through, so a weakness in Atrium cannot be used to control the host. This example uses [docker-socket-proxy](https://github.com/Tecnativa/docker-socket-proxy).

Create `docker-compose.override.yml` next to `docker-compose.yml`. Compose combines the two files on its own.

```yaml
services:
  atrium:
    environment:
      ATRIUM_DOCKER_DISCOVERY: "true"
      ATRIUM_DOCKER_SOCKET: tcp://socket-proxy:2375
    networks: [default, socket-proxy]

  socket-proxy:
    image: tecnativa/docker-socket-proxy:3.4
    restart: unless-stopped
    environment:
      # Allows reading the container list, and nothing else.
      CONTAINERS: 1
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
    networks: [socket-proxy]

networks:
  # Only Atrium and the proxy are in this network, and it has no way out.
  socket-proxy:
    internal: true
```

Then run `docker compose up -d`.

## Direct access

Only if you accept the risk above.

1. Find the id of the group that owns the socket: `stat -c %g /var/run/docker.sock`
2. Set in `.env`:

   ```sh
   ATRIUM_DOCKER_DISCOVERY=true
   DOCKER_GID=999
   ```

3. Uncomment the two marked parts of `docker-compose.yml`: the volume and `group_add`.
4. Run `docker compose up -d`.

## Use it

Open **Settings, Services, Add from Docker**. Editors and admins see the list. Atrium suggests a name, an address and an icon, and you can change them before you save. Nothing is added on its own.

The address is made from the published port and the name in your browser's address bar. Containers without a published port need an address by hand or a label.

Labels on a container improve the suggestion:

```yaml
services:
  jellyfin:
    image: jellyfin/jellyfin
    labels:
      atrium.name: Jellyfin
      atrium.url: https://films.example.com
      atrium.icon: di:jellyfin
      atrium.group: Media
      atrium.description: Films and series
```

`atrium.ignore: "true"` hides a container from the list.
