/** Bundles the server into dist. Packages from npm stay external and are installed next to it. */
import { build } from 'esbuild';

await build({
  entryPoints: ['src/index.ts', 'src/reset-password.ts'],
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node26',
  format: 'esm',
  sourcemap: true,
  packages: 'external',
  // The shared package only exists as source, so it has to be part of the bundle.
  alias: { '@atrium/shared': '../../packages/shared/src/index.ts' },
});
