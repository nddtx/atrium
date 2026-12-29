import { z } from 'zod';
import { defineWidget } from './define.ts';

export const serviceWidget = defineWidget({
  type: 'service',
  name: 'Service status',
  description: 'One service with its current status, response time and recent checks.',
  icon: 'activity',
  category: 'Monitoring',
  defaultSize: { w: 3, h: 2 },
  minSize: { w: 2, h: 2 },
  config: z.strictObject({
    serviceId: z.string().max(64).default(''),
    showUptime: z.boolean().default(true),
    showHistory: z.boolean().default(true),
  }),
  fields: [
    { key: 'serviceId', label: 'Service', type: 'service', required: true },
    { key: 'showUptime', label: 'Show uptime', type: 'switch' },
    { key: 'showHistory', label: 'Show recent checks', type: 'switch' },
  ],
  references: (config) => ({ serviceIds: config.serviceId ? [config.serviceId] : [] }),
});

export const serviceGroupWidget = defineWidget({
  type: 'service-group',
  name: 'Service group',
  description: 'Every service in a group, with live status.',
  icon: 'layers',
  category: 'Monitoring',
  defaultSize: { w: 4, h: 5 },
  minSize: { w: 2, h: 2 },
  config: z.strictObject({
    group: z.string().max(60).default(''),
    layout: z.enum(['list', 'tiles']).default('list'),
    showDescription: z.boolean().default(true),
  }),
  fields: [
    {
      key: 'group',
      label: 'Group',
      type: 'service-group',
      help: 'Choose "All services" to show everything.',
    },
    {
      key: 'layout',
      label: 'Layout',
      type: 'select',
      options: [
        { value: 'list', label: 'List' },
        { value: 'tiles', label: 'Tiles' },
      ],
    },
    { key: 'showDescription', label: 'Show descriptions', type: 'switch' },
  ],
  references: (config) =>
    config.group ? { serviceGroups: [config.group] } : { allServices: true },
});

export const systemWidget = defineWidget({
  type: 'system',
  name: 'System resources',
  description: 'CPU, memory, disk and uptime of the machine Atrium runs on.',
  icon: 'cpu',
  category: 'Monitoring',
  defaultSize: { w: 3, h: 4 },
  minSize: { w: 2, h: 2 },
  hasData: true,
  publicKeys: [],
  config: z.strictObject({
    showCpu: z.boolean().default(true),
    showMemory: z.boolean().default(true),
    showDisk: z.boolean().default(true),
    showUptime: z.boolean().default(true),
    diskPath: z.string().trim().max(500).default(''),
  }),
  fields: [
    { key: 'showCpu', label: 'CPU', type: 'switch' },
    { key: 'showMemory', label: 'Memory', type: 'switch' },
    { key: 'showDisk', label: 'Disk', type: 'switch' },
    { key: 'showUptime', label: 'Uptime', type: 'switch' },
    {
      key: 'diskPath',
      label: 'Disk path',
      type: 'text',
      placeholder: '/data',
      help: 'A path inside the container. Leave empty to measure the disk that holds the data folder.',
      visibleWhen: { key: 'showDisk', in: [true] },
    },
  ],
});
