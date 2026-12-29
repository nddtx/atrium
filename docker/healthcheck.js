/** Used by HEALTHCHECK in the Dockerfile. Exits with 0 if the server answers. */
const port = process.env.ATRIUM_PORT || 3000;

fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(4000) }).then(
  (response) => process.exit(response.ok ? 0 : 1),
  () => process.exit(1),
);
