import { z } from 'zod';
import { type FieldDescriptor, withOptionalSecrets } from './fields.ts';
import { idSchema } from './ids.ts';
import { httpUrlSchema } from './links.ts';
import { nameSchema } from './services.ts';

export interface ChannelDefinition<
  Type extends string = string,
  Config extends z.ZodObject = z.ZodObject,
> {
  type: Type;
  name: string;
  /** Lucide icon name. */
  icon: string;
  config: Config;
  fields: readonly FieldDescriptor[];
}

function defineChannel<const Type extends string, Config extends z.ZodObject>(
  definition: ChannelDefinition<Type, Config>,
): ChannelDefinition<Type, Config> {
  return definition;
}

const secretSchema = z.string().max(4000);

export const defaultWebhookTemplate = `{
  "event": {{ event | json }},
  "service": {{ service.name | json }},
  "title": {{ title | json }},
  "message": {{ message | json }},
  "time": {{ time | json }}
}`;

export const channelDefinitions = [
  defineChannel({
    type: 'email',
    name: 'Email',
    icon: 'mail',
    config: z.strictObject({
      host: z.string().trim().min(1, 'Enter the mail server').max(253),
      port: z.number().int().min(1).max(65_535).default(587),
      security: z.enum(['starttls', 'tls', 'none']).default('starttls'),
      allowInvalidCertificate: z.boolean().default(false),
      username: z.string().max(320).default(''),
      password: secretSchema.default(''),
      from: z.string().trim().min(3, 'Enter a sender address').max(320),
      to: z.string().trim().min(3, 'Enter at least one recipient').max(2000),
    }),
    fields: [
      {
        key: 'host',
        label: 'Mail server',
        type: 'text',
        required: true,
        placeholder: 'smtp.example.com',
      },
      { key: 'port', label: 'Port', type: 'number', min: 1, max: 65_535 },
      {
        key: 'security',
        label: 'Encryption',
        type: 'select',
        options: [
          { value: 'starttls', label: 'STARTTLS (usually port 587)' },
          { value: 'tls', label: 'TLS (usually port 465)' },
          { value: 'none', label: 'None (trusted networks only)' },
        ],
      },
      {
        key: 'allowInvalidCertificate',
        label: 'Accept invalid certificates',
        type: 'switch',
        help: 'Only for a mail server with a self-signed certificate.',
      },
      { key: 'username', label: 'Username', type: 'text' },
      { key: 'password', label: 'Password', type: 'password', secret: true },
      {
        key: 'from',
        label: 'From',
        type: 'text',
        required: true,
        placeholder: 'Atrium <atrium@example.com>',
      },
      {
        key: 'to',
        label: 'To',
        type: 'text',
        required: true,
        help: 'Separate several addresses with commas.',
      },
    ],
  }),
  defineChannel({
    type: 'discord',
    name: 'Discord',
    icon: 'message-circle',
    config: z.strictObject({
      webhookUrl: httpUrlSchema,
      username: z.string().trim().max(80).default('Atrium'),
      mention: z.string().trim().max(100).default(''),
    }),
    fields: [
      {
        key: 'webhookUrl',
        label: 'Webhook address',
        type: 'password',
        secret: true,
        required: true,
      },
      { key: 'username', label: 'Sender name', type: 'text' },
      {
        key: 'mention',
        label: 'Mention',
        type: 'text',
        placeholder: '@here or <@&role id>',
        help: 'Added to outage messages only.',
      },
    ],
  }),
  defineChannel({
    type: 'ntfy',
    name: 'ntfy',
    icon: 'bell-ring',
    config: z.strictObject({
      serverUrl: httpUrlSchema.default('https://ntfy.sh'),
      topic: z
        .string()
        .trim()
        .regex(/^[A-Za-z0-9_-]{1,64}$/, 'Use letters, digits, "-" and "_"'),
      token: secretSchema.default(''),
      priority: z.enum(['1', '2', '3', '4', '5']).default('4'),
    }),
    fields: [
      { key: 'serverUrl', label: 'Server', type: 'url', required: true },
      { key: 'topic', label: 'Topic', type: 'text', required: true },
      {
        key: 'token',
        label: 'Access token',
        type: 'password',
        secret: true,
        help: 'Only for protected topics.',
      },
      {
        key: 'priority',
        label: 'Priority for outages',
        type: 'select',
        options: [
          { value: '1', label: '1 (lowest)' },
          { value: '2', label: '2 (low)' },
          { value: '3', label: '3 (normal)' },
          { value: '4', label: '4 (high)' },
          { value: '5', label: '5 (urgent)' },
        ],
      },
    ],
  }),
  defineChannel({
    type: 'telegram',
    name: 'Telegram',
    icon: 'send',
    config: z.strictObject({
      botToken: secretSchema.min(1, 'Enter the bot token'),
      chatId: z
        .string()
        .trim()
        .regex(/^(-?\d+|@[A-Za-z0-9_]+)$/, 'Use a numeric chat ID or @channelname'),
      silent: z.boolean().default(false),
    }),
    fields: [
      { key: 'botToken', label: 'Bot token', type: 'password', secret: true, required: true },
      {
        key: 'chatId',
        label: 'Chat ID',
        type: 'text',
        required: true,
        placeholder: '-1001234567890',
      },
      { key: 'silent', label: 'Deliver without sound', type: 'switch' },
    ],
  }),
  defineChannel({
    type: 'webhook',
    name: 'Webhook',
    icon: 'webhook',
    config: z.strictObject({
      url: httpUrlSchema,
      method: z.enum(['POST', 'PUT']).default('POST'),
      headers: z.string().max(5000).default(''),
      template: z.string().min(1).max(20_000).default(defaultWebhookTemplate),
    }),
    fields: [
      { key: 'url', label: 'Address', type: 'url', required: true },
      {
        key: 'method',
        label: 'Method',
        type: 'select',
        options: [
          { value: 'POST', label: 'POST' },
          { value: 'PUT', label: 'PUT' },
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
        key: 'template',
        label: 'JSON body',
        type: 'code',
        help: 'Values: event, title, message, time, service.name, service.url, service.group. End each with "| json".',
      },
    ],
  }),
] as const;

type Definition = (typeof channelDefinitions)[number];
export type ChannelType = Definition['type'];
export type ChannelConfig<T extends ChannelType> = z.output<
  Extract<Definition, { type: T }>['config']
>;

export function getChannelDefinition(type: string): ChannelDefinition | undefined {
  return channelDefinitions.find((definition) => definition.type === type) as
    | ChannelDefinition
    | undefined;
}

export const channelInputSchema = z.strictObject({
  name: nameSchema,
  type: z.enum(
    channelDefinitions.map((definition) => definition.type) as [ChannelType, ...ChannelType[]],
  ),
  enabled: z.boolean().default(true),
  config: z.record(z.string(), z.unknown()).default({}),
});
export type ChannelInput = z.infer<typeof channelInputSchema>;

export interface ChannelConfigEntry {
  id: string;
  name: string;
  type: ChannelType;
  enabled: boolean;
  config: Record<string, unknown>;
}

/** One channel in config.yaml. The `config` keys depend on `type`. */
export const channelConfigSchema = z.discriminatedUnion(
  'type',
  (channelDefinitions as readonly unknown[] as readonly ChannelDefinition[]).map((definition) =>
    z
      .strictObject({
        id: idSchema,
        name: nameSchema,
        type: z.literal(definition.type),
        enabled: z.boolean().default(true),
        config: withOptionalSecrets(definition),
      })
      .meta({ title: definition.name }),
  ) as unknown as [z.ZodObject, ...z.ZodObject[]],
) as unknown as z.ZodType<ChannelConfigEntry>;
