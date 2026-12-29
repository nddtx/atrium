# HTTPS and reverse proxies

`docker-compose.yml` contains [Caddy](https://caddyserver.com), a web server that manages certificates on its own. It only runs with the profile `https`:

```sh
docker compose --profile https up -d
```

You do not need to write a Caddyfile. The container makes one from your `.env` file at each start.

## A public domain

For a server that is reachable from the internet. Caddy gets a free certificate from Let's Encrypt and renews it.

1. Create a DNS record for your domain that points to the server.
2. Forward the ports 80 and 443 to it.
3. Set in `.env`:

   ```sh
   ATRIUM_DOMAIN=home.example.com
   ATRIUM_ACME_EMAIL=you@example.com
   ATRIUM_TRUST_PROXY=true
   ATRIUM_BIND=127.0.0.1
   ```

4. Run `docker compose --profile https up -d` and open `https://home.example.com`.

Create the admin account before you forward the ports, because the first visitor gets to do that.

`ATRIUM_BIND=127.0.0.1` closes port 3000 for other computers, so that nobody can go around the proxy. If the certificate does not arrive, `docker compose logs caddy` shows why. Usually the DNS record is not active yet, or port 80 is blocked.

If Caddy does not start and Docker reports `address already in use`, another program on the server uses port 80 or 443. On a NAS, that is often its own web interface. Move that program to another port, or [use your own reverse proxy](#your-own-reverse-proxy).

## An internal certificate

For a home network without a public domain. Caddy creates its own certificate authority (CA). Your devices show a warning until you tell them to trust it.

1. Choose a name, and make it known in your network, for example as a local DNS record in your router or Pi-hole. An IP address also works.
2. Set in `.env`:

   ```sh
   ATRIUM_DOMAIN=atrium.lan
   ATRIUM_TLS=internal
   ATRIUM_TRUST_PROXY=true
   ATRIUM_BIND=127.0.0.1
   ```

   Separate several addresses with commas: `ATRIUM_DOMAIN=atrium.lan,192.168.1.10`

3. Run `docker compose --profile https up -d`.
4. Copy the certificate of the CA out of the container:

   ```sh
   docker compose --profile https cp caddy:/data/caddy/pki/authorities/local/root.crt atrium-ca.crt
   ```

5. Install `atrium-ca.crt` on each device:

   | Device | Steps |
   | --- | --- |
   | Windows | Open the file, **Install Certificate**, **Local Machine**, then choose the store **Trusted Root Certification Authorities** |
   | macOS | Open the file in Keychain Access, then set it to **Always Trust** |
   | iOS | Send the file to the device, install the profile, then turn it on under **Settings, General, About, Certificate Trust Settings** |
   | Android | **Settings, Security, Encryption & credentials, Install a certificate, CA certificate** |
   | Debian, Ubuntu | Copy it to `/usr/local/share/ca-certificates/` and run `sudo update-ca-certificates` |
   | Firefox | Uses its own list: **Settings, Privacy & Security, View Certificates, Authorities, Import** |

The CA is stored in the volume `caddy-data`. It stays the same when you update. Treat that volume as private: whoever has the key of the CA can create certificates that your devices trust.

To try HTTPS on your own computer, run the profile without any settings and open `https://localhost`.

## Your own reverse proxy

Leave the profile off, and let your proxy forward to port 3000. Three things matter:

1. Pass on `X-Forwarded-For` and `X-Forwarded-Proto`, and set `ATRIUM_TRUST_PROXY=true`. Atrium then knows the address of the visitor, and marks the session cookie as `Secure`.
2. Do not buffer or compress `/api/events`. That is the stream for live updates.
3. Keep `Host` unchanged. Atrium compares it with the origin of a request to protect against forged requests.

Only set `ATRIUM_TRUST_PROXY=true` if browsers cannot reach port 3000 directly. Otherwise they could send a false address.

### Caddy

```
home.example.com {
	reverse_proxy 127.0.0.1:3000
}
```

### nginx

```nginx
server {
    listen 443 ssl;
    http2 on;
    server_name home.example.com;
    ssl_certificate     /etc/ssl/home.example.com.crt;
    ssl_certificate_key /etc/ssl/home.example.com.key;
    # For uploaded backups.
    client_max_body_size 2g;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        # The event stream stays open. It sends a sign of life every 25 seconds.
        proxy_read_timeout 1h;
    }
}
```

Atrium tells nginx itself not to buffer the event stream.

### Traefik

Add a file `docker-compose.override.yml` next to `docker-compose.yml`:

```yaml
services:
  atrium:
    networks: [default, traefik]
    labels:
      traefik.enable: "true"
      traefik.docker.network: traefik
      traefik.http.routers.atrium.rule: Host(`home.example.com`)
      traefik.http.routers.atrium.entrypoints: websecure
      traefik.http.routers.atrium.tls.certresolver: letsencrypt
      traefik.http.services.atrium.loadbalancer.server.port: "3000"

networks:
  traefik:
    external: true
```

### A path instead of a domain

Atrium needs its own domain, subdomain or port. An address such as `example.com/atrium` is not supported.
