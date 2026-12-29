#!/bin/sh
# Writes a Caddyfile from environment variables and starts Caddy.
#
#   ATRIUM_DOMAIN     Address of the site. Several addresses are separated by commas.
#   ATRIUM_TLS        "auto" gets a public certificate, "internal" uses Caddy's own CA.
#   ATRIUM_ACME_EMAIL Contact address for the certificate authority. Optional.
#   ATRIUM_UPSTREAM   Where Atrium listens. Only needed for a custom setup.
set -eu

domain=$(printf '%s' "${ATRIUM_DOMAIN:-localhost}" | tr -d ' ')
tls=${ATRIUM_TLS:-auto}
email=${ATRIUM_ACME_EMAIL:-}
upstream=${ATRIUM_UPSTREAM:-atrium:3000}
caddyfile=${CADDYFILE:-/tmp/Caddyfile}

fail() {
  echo "caddy-entrypoint: $1" >&2
  exit 1
}

# Anything else could add its own directives to the Caddyfile.
case "$domain" in *[!A-Za-z0-9.,:*_-]*) fail "ATRIUM_DOMAIN contains characters that are not allowed" ;; esac
case "$email" in *[!A-Za-z0-9.@+_-]*) fail "ATRIUM_ACME_EMAIL contains characters that are not allowed" ;; esac

{
  echo "{"
  [ -z "$email" ] || echo "	email $email"
  # Clients that connect by IP address do not send a name, so tell Caddy which certificate to use.
  [ "$tls" != internal ] || echo "	default_sni ${domain%%,*}"
  echo "}"
  echo
  echo "$(printf '%s' "$domain" | sed 's/,/, /g') {"
  case "$tls" in
    internal) echo "	tls internal" ;;
    auto) echo "	header Strict-Transport-Security \"max-age=31536000\"" ;;
    *) fail "ATRIUM_TLS must be \"auto\" or \"internal\"" ;;
  esac
  cat <<CADDY
	# Compression would hold back the live event stream.
	@compress not path /api/events
	encode @compress zstd gzip
	reverse_proxy $upstream
}
CADDY
} >"$caddyfile"

# Lets you look at the result without starting Caddy.
if [ "${1:-}" = "--print" ]; then
  cat "$caddyfile"
  exit 0
fi
exec caddy run --config "$caddyfile" --adapter caddyfile
