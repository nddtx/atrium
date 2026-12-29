import { statfs } from 'node:fs/promises';
import os from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import type { SystemData } from '@atrium/shared';
import type { WidgetProvider } from './types.ts';

function cpuTimes() {
  let [idle, total] = [0, 0];
  for (const { times } of os.cpus()) {
    idle += times.idle;
    total += times.user + times.nice + times.sys + times.irq + times.idle;
  }
  return { idle, total };
}

async function measureCpu(): Promise<number> {
  const before = cpuTimes();
  await sleep(500);
  const after = cpuTimes();
  const total = after.total - before.total;
  return total > 0 ? 1 - (after.idle - before.idle) / total : 0;
}

/**
 * Inside a container, Linux reports the CPU, memory and uptime of the host.
 * The disk is the file system behind `diskPath`.
 */
export function createSystemProvider(dataDir: string): WidgetProvider<'system'> {
  return {
    cacheSeconds: () => 10,
    async load(config): Promise<SystemData> {
      const data: SystemData = {};
      if (config.showCpu) {
        data.cpu = { usage: await measureCpu(), cores: os.cpus().length };
      }
      if (config.showMemory) {
        const total = os.totalmem();
        data.memory = { used: total - os.freemem(), total };
      }
      if (config.showDisk) {
        const stats = await statfs(config.diskPath || dataDir).catch(() => {
          throw new Error(`Cannot read the disk path ${config.diskPath || dataDir}`);
        });
        const total = stats.blocks * stats.bsize;
        data.disk = { used: total - stats.bavail * stats.bsize, total };
      }
      if (config.showUptime) data.uptimeSeconds = Math.floor(os.uptime());
      return data;
    },
  };
}
