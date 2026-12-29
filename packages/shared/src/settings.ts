import { z } from 'zod';
import { timeOfDaySchema } from './alerts.ts';
import { optionalHttpUrlSchema } from './links.ts';

export const colorSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^#[0-9a-f]{6}$/, 'Use a color such as #2b66d9');

export const fonts = ['hanken', 'inter', 'serif', 'mono', 'system'] as const;

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The schemas have no defaults, so that a partial update never resets other keys. */
export const settingsSchemas = {
  general: z.strictObject({
    siteTitle: z.string().trim().min(1, 'Enter a title').max(60),
    homePage: z
      .string()
      .max(64)
      .meta({ description: 'Id of the page to open first. Empty opens the first page.' }),
    timeZone: z
      .string()
      .refine((value) => value === '' || isTimeZone(value), 'Unknown time zone')
      .meta({
        description: 'IANA time zone for schedules. Empty uses the TZ variable of the server.',
      }),
    hourCycle: z.enum(['24h', '12h']),
    weekStart: z.enum(['monday', 'sunday']),
    openLinksInNewTab: z.boolean(),
    rawHistoryDays: z
      .number()
      .int()
      .min(1)
      .max(90)
      .meta({ description: 'Days to keep every single check result.' }),
    hourlyHistoryDays: z
      .number()
      .int()
      .min(30)
      .max(1095)
      .meta({ description: 'Days to keep hourly totals.' }),
  }),
  appearance: z.strictObject({
    theme: z.enum(['system', 'light', 'dark']),
    accent: colorSchema,
    font: z.enum(fonts),
    density: z.enum(['comfortable', 'compact']),
    backgroundType: z.enum(['default', 'solid', 'gradient', 'image']),
    backgroundColor: colorSchema,
    gradientFrom: colorSchema,
    gradientTo: colorSchema,
    gradientAngle: z.number().int().min(0).max(360),
    backgroundImage: optionalHttpUrlSchema,
    backgroundDim: z.number().int().min(0).max(90).meta({
      description:
        'Percent of darkening (or lightening in the light theme) over a background image.',
    }),
    cardOpacity: z.number().int().min(20).max(100),
    cardBlur: z.number().int().min(0).max(40),
    customCss: z.string().max(50_000),
  }),
  backup: z.strictObject({
    enabled: z.boolean(),
    frequency: z.enum(['daily', 'weekly']),
    time: timeOfDaySchema,
    keep: z.number().int().min(1).max(365).meta({ description: 'Scheduled backups to keep.' }),
  }),
};

export type SettingsSection = keyof typeof settingsSchemas;
export type Settings = { [S in SettingsSection]: z.infer<(typeof settingsSchemas)[S]> };

export const defaultSettings: Settings = {
  general: {
    siteTitle: 'Atrium',
    homePage: '',
    timeZone: '',
    hourCycle: '24h',
    weekStart: 'monday',
    openLinksInNewTab: true,
    rawHistoryDays: 7,
    hourlyHistoryDays: 90,
  },
  appearance: {
    theme: 'system',
    accent: '#2b66d9',
    font: 'hanken',
    density: 'comfortable',
    backgroundType: 'default',
    backgroundColor: '#e8edf2',
    gradientFrom: '#dfe9f5',
    gradientTo: '#f3ede4',
    gradientAngle: 160,
    backgroundImage: '',
    backgroundDim: 30,
    cardOpacity: 100,
    cardBlur: 0,
    customCss: '',
  },
  backup: { enabled: true, frequency: 'daily', time: '03:30', keep: 14 },
};

export const settingsPatchSchema = z.strictObject({
  general: settingsSchemas.general.partial().optional(),
  appearance: settingsSchemas.appearance.partial().optional(),
  backup: settingsSchemas.backup.partial().optional(),
});
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;
