import { z } from 'zod';
import { httpUrlSchema, optionalLinkSchema } from '../links.ts';
import { defineWidget } from './define.ts';

export const iframeWidget = defineWidget({
  type: 'iframe',
  name: 'Embedded page',
  description: 'Another website inside a card.',
  icon: 'app-window',
  category: 'Tools',
  defaultSize: { w: 6, h: 8 },
  minSize: { w: 2, h: 2 },
  config: z.strictObject({
    url: z.union([z.literal(''), httpUrlSchema]).default(''),
    allowSameOrigin: z.boolean().default(false),
  }),
  fields: [
    {
      key: 'url',
      label: 'Address',
      type: 'url',
      required: true,
      help: 'Some sites refuse to be embedded.',
    },
    {
      key: 'allowSameOrigin',
      label: 'Let the site keep its sign-in',
      type: 'switch',
      help: 'Needed by sites that use cookies or local storage. Only turn this on for sites you trust.',
    },
  ],
});

export const customApiWidget = defineWidget({
  type: 'custom-api',
  name: 'Custom API',
  description: 'Values from any JSON API, formatted with templates.',
  icon: 'braces',
  category: 'Tools',
  defaultSize: { w: 3, h: 3 },
  minSize: { w: 2, h: 1 },
  hasData: true,
  publicKeys: ['link'],
  config: z.strictObject({
    url: z.union([z.literal(''), httpUrlSchema]).default(''),
    method: z.enum(['GET', 'POST']).default('GET'),
    headers: z.string().max(5000).default(''),
    body: z.string().max(10_000).default(''),
    rows: z
      .array(
        z.strictObject({
          label: z.string().trim().max(60).default(''),
          template: z.string().min(1).max(1000),
        }),
      )
      .min(1, 'Add at least one row')
      .max(20)
      .default([{ label: '', template: '{{ value }}' }]),
    refreshSeconds: z.number().int().min(10).max(86_400).default(60),
    link: optionalLinkSchema.default(''),
  }),
  fields: [
    { key: 'url', label: 'Address', type: 'url', required: true },
    {
      key: 'method',
      label: 'Method',
      type: 'select',
      options: [
        { value: 'GET', label: 'GET' },
        { value: 'POST', label: 'POST' },
      ],
    },
    {
      key: 'headers',
      label: 'Request headers',
      type: 'textarea',
      secret: true,
      placeholder: 'Authorization: Bearer abc123',
      help: 'One per line. Stored encrypted.',
    },
    {
      key: 'body',
      label: 'Request body',
      type: 'code',
      visibleWhen: { key: 'method', in: ['POST'] },
    },
    {
      key: 'rows',
      label: 'Rows',
      type: 'list',
      help: 'Example: {{ sensors[0].temperature | round:1 }} °C',
      fields: [
        { key: 'label', label: 'Label', type: 'text' },
        { key: 'template', label: 'Template', type: 'text', required: true },
      ],
    },
    {
      key: 'refreshSeconds',
      label: 'Refresh every (seconds)',
      type: 'number',
      min: 10,
      max: 86_400,
    },
    { key: 'link', label: 'Open when clicked', type: 'url' },
  ],
});
