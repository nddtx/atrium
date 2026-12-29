import { z } from 'zod';
import { idSchema } from './ids.ts';
import { nameSchema } from './services.ts';

const idListSchema = z.array(idSchema).max(1000);

export const alertRuleInputSchema = z.strictObject({
  name: nameSchema,
  enabled: z.boolean().default(true),
  services: idListSchema
    .default([])
    .meta({ description: 'Service ids. Empty means every service.' }),
  channels: idListSchema
    .min(1, 'Choose at least one channel')
    .meta({ description: 'Channel ids.' }),
  failureThreshold: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(3)
    .meta({ description: 'Failed checks in a row before an alert is sent.' }),
  notifyRecovery: z.boolean().default(true),
  cooldownMinutes: z
    .number()
    .int()
    .min(0)
    .max(10_080)
    .default(30)
    .meta({ description: 'Minimum minutes between two outage alerts for the same service.' }),
});
export type AlertRuleInput = z.infer<typeof alertRuleInputSchema>;
export const alertRuleConfigSchema = z.strictObject({
  id: idSchema,
  ...alertRuleInputSchema.shape,
});
export type AlertRuleConfig = z.infer<typeof alertRuleConfigSchema>;

export const timeOfDaySchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM, for example 03:30');

export const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof weekdays)[number];

export const maintenanceScheduleSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('once'),
    start: z.iso.datetime({ offset: true }),
    end: z.iso.datetime({ offset: true }),
  }),
  z.strictObject({
    type: z.literal('weekly'),
    days: z.array(z.enum(weekdays)).min(1, 'Choose at least one day').max(7),
    startTime: timeOfDaySchema,
    durationMinutes: z.number().int().min(1).max(10_080),
  }),
]);
export type MaintenanceSchedule = z.infer<typeof maintenanceScheduleSchema>;

const maintenanceShape = {
  name: nameSchema,
  enabled: z.boolean().default(true),
  services: idListSchema
    .default([])
    .meta({ description: 'Service ids. Empty means every service.' }),
  schedule: maintenanceScheduleSchema,
};

function endsAfterStart(window: { schedule: MaintenanceSchedule }): boolean {
  const { schedule } = window;
  return schedule.type !== 'once' || Date.parse(schedule.end) > Date.parse(schedule.start);
}
const endsAfterStartError = {
  message: 'The end must be after the start',
  path: ['schedule', 'end'],
};

export const maintenanceInputSchema = z
  .strictObject(maintenanceShape)
  .refine(endsAfterStart, endsAfterStartError);
export type MaintenanceInput = z.infer<typeof maintenanceInputSchema>;
export const maintenanceConfigSchema = z
  .strictObject({ id: idSchema, ...maintenanceShape })
  .refine(endsAfterStart, endsAfterStartError);
export type MaintenanceConfig = z.infer<typeof maintenanceConfigSchema>;
