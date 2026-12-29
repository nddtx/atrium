import { z } from 'zod';
import { httpUrlSchema } from '../links.ts';
import { defineWidget } from './define.ts';

export const clockWidget = defineWidget({
  type: 'clock',
  name: 'Clock and date',
  description: 'The time and date, in any time zone.',
  icon: 'clock',
  category: 'Information',
  defaultSize: { w: 3, h: 2 },
  minSize: { w: 2, h: 1 },
  config: z.strictObject({
    timeZone: z.string().max(64).default(''),
    showSeconds: z.boolean().default(false),
    showDate: z.boolean().default(true),
  }),
  fields: [
    {
      key: 'timeZone',
      label: 'Time zone',
      type: 'time-zone',
      help: "Empty uses the visitor's time zone.",
    },
    { key: 'showSeconds', label: 'Show seconds', type: 'switch' },
    { key: 'showDate', label: 'Show the date', type: 'switch' },
  ],
});

export const weatherWidget = defineWidget({
  type: 'weather',
  name: 'Weather',
  description: 'Current conditions and a forecast for one place.',
  icon: 'cloud-sun',
  category: 'Information',
  defaultSize: { w: 3, h: 4 },
  minSize: { w: 2, h: 2 },
  hasData: true,
  publicKeys: [],
  config: z.strictObject({
    provider: z.enum(['open-meteo', 'openweathermap']).default('open-meteo'),
    apiKey: z.string().max(200).default(''),
    location: z.string().trim().max(200).default(''),
    latitude: z.number().min(-90).max(90).nullable().default(null),
    longitude: z.number().min(-180).max(180).nullable().default(null),
    units: z.enum(['metric', 'imperial']).default('metric'),
    days: z.number().int().min(0).max(5).default(4),
  }),
  fields: [
    {
      key: 'provider',
      label: 'Provider',
      type: 'select',
      options: [
        { value: 'open-meteo', label: 'Open-Meteo (no key needed)' },
        { value: 'openweathermap', label: 'OpenWeatherMap' },
      ],
    },
    {
      key: 'apiKey',
      label: 'API key',
      type: 'password',
      secret: true,
      visibleWhen: { key: 'provider', in: ['openweathermap'] },
    },
    { key: 'location', label: 'Place', type: 'text', placeholder: 'Rotterdam', required: true },
    {
      key: 'latitude',
      label: 'Latitude',
      type: 'number',
      step: 0.0001,
      help: 'Optional. With both coordinates set, the place is only used as a label.',
    },
    { key: 'longitude', label: 'Longitude', type: 'number', step: 0.0001 },
    {
      key: 'units',
      label: 'Units',
      type: 'select',
      options: [
        { value: 'metric', label: 'Celsius, km/h' },
        { value: 'imperial', label: 'Fahrenheit, mph' },
      ],
    },
    { key: 'days', label: 'Forecast days', type: 'number', min: 0, max: 5 },
  ],
});

export const noteWidget = defineWidget({
  type: 'note',
  name: 'Note',
  description: 'Text with Markdown formatting.',
  icon: 'sticky-note',
  category: 'Information',
  defaultSize: { w: 4, h: 4 },
  minSize: { w: 2, h: 1 },
  config: z.strictObject({ text: z.string().max(50_000).default('') }),
  fields: [{ key: 'text', label: 'Text', type: 'textarea', help: 'Markdown is supported.' }],
});

export const rssWidget = defineWidget({
  type: 'rss',
  name: 'RSS feed',
  description: 'Latest entries from an RSS or Atom feed.',
  icon: 'rss',
  category: 'Information',
  defaultSize: { w: 4, h: 6 },
  minSize: { w: 2, h: 2 },
  hasData: true,
  publicKeys: ['showDate'],
  config: z.strictObject({
    url: z.union([z.literal(''), httpUrlSchema]).default(''),
    limit: z.number().int().min(1).max(50).default(10),
    showDate: z.boolean().default(true),
  }),
  fields: [
    { key: 'url', label: 'Feed address', type: 'url', required: true },
    { key: 'limit', label: 'Number of entries', type: 'number', min: 1, max: 50 },
    { key: 'showDate', label: 'Show dates', type: 'switch' },
  ],
});

export const calendarWidget = defineWidget({
  type: 'calendar',
  name: 'Calendar',
  description: 'A month view with events from iCal feeds.',
  icon: 'calendar',
  category: 'Information',
  defaultSize: { w: 4, h: 7 },
  minSize: { w: 3, h: 4 },
  hasData: true,
  publicKeys: ['showAgenda'],
  config: z.strictObject({
    feeds: z
      .array(z.strictObject({ name: z.string().trim().min(1).max(60), url: httpUrlSchema }))
      .max(10)
      .default([]),
    showAgenda: z.boolean().default(true),
  }),
  fields: [
    {
      key: 'feeds',
      label: 'iCal feeds',
      type: 'list',
      help: 'Optional. Editors of this page can read these addresses, so avoid private feed links on shared instances.',
      fields: [
        { key: 'name', label: 'Name', type: 'text', required: true },
        { key: 'url', label: 'Address', type: 'url', required: true },
      ],
    },
    { key: 'showAgenda', label: 'List upcoming events', type: 'switch' },
  ],
});
