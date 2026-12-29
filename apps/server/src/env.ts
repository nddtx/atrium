import path from 'node:path';
import { z } from 'zod';

const booleanText = z
  .enum(['true', 'false', '1', '0', ''])
  .default('')
  .transform((value) => value === 'true' || value === '1');

/** Every environment variable the server reads. Keep .env.example in step with this list. */
const envSchema = z.object({
  ATRIUM_HOST: z.string().default('0.0.0.0'),
  ATRIUM_PORT: z.coerce.number().int().min(0).max(65_535).default(3000),
  ATRIUM_DATA_DIR: z.string().min(1).default('/data'),
  ATRIUM_CONFIG_FILE: z.string().min(1).default('/config/config.yaml'),
  ATRIUM_TRUST_PROXY: booleanText,
  ATRIUM_SECRET_KEY: z.string().default(''),
  ATRIUM_SESSION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  ATRIUM_DOCKER_DISCOVERY: booleanText,
  ATRIUM_DOCKER_SOCKET: z.string().default('/var/run/docker.sock'),
  ATRIUM_LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  ATRIUM_WEB_DIR: z.string().default(''),
});

export interface Env {
  host: string;
  port: number;
  dataDir: string;
  configFile: string;
  trustProxy: boolean;
  /** Overrides the key file in the data folder. Empty uses the file. */
  secretKey: string;
  sessionDays: number;
  dockerDiscovery: boolean;
  dockerSocket: string;
  logLevel: string;
  /** Folder with the built web app. */
  webDir: string;
}

export function readEnv(source: NodeJS.ProcessEnv): Env {
  // Docker Compose passes unset variables as empty strings, which should mean "use the default".
  const given = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
  const result = envSchema.safeParse(given);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Invalid environment variables:\n  ${problems.join('\n  ')}`);
  }
  const env = result.data;
  return {
    host: env.ATRIUM_HOST,
    port: env.ATRIUM_PORT,
    dataDir: path.resolve(env.ATRIUM_DATA_DIR),
    configFile: path.resolve(env.ATRIUM_CONFIG_FILE),
    trustProxy: env.ATRIUM_TRUST_PROXY,
    secretKey: env.ATRIUM_SECRET_KEY,
    sessionDays: env.ATRIUM_SESSION_DAYS,
    dockerDiscovery: env.ATRIUM_DOCKER_DISCOVERY,
    dockerSocket: env.ATRIUM_DOCKER_SOCKET,
    logLevel: env.ATRIUM_LOG_LEVEL,
    webDir: path.resolve(env.ATRIUM_WEB_DIR || path.join(import.meta.dirname, '../../web/dist')),
  };
}
