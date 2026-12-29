import { type ChannelType, getChannelDefinition } from '@atrium/shared';
import { sendDiscord } from './discord.ts';
import { sendEmail } from './email.ts';
import { sendNtfy } from './ntfy.ts';
import { sendTelegram } from './telegram.ts';
import type { NotificationMessage, Sender } from './types.ts';
import { sendWebhook } from './webhook.ts';

/** Every channel type needs a definition in packages/shared/src/channels.ts and a sender here. */
const senders: { [T in ChannelType]: Sender<T> } = {
  email: sendEmail,
  discord: sendDiscord,
  ntfy: sendNtfy,
  telegram: sendTelegram,
  webhook: sendWebhook,
};

/** Validates the complete config, including secrets, and sends the message. */
export async function sendNotification(
  type: string,
  config: Record<string, unknown>,
  message: NotificationMessage,
): Promise<void> {
  const definition = getChannelDefinition(type);
  if (!definition) throw new Error(`Unknown channel type "${type}"`);
  const parsed = definition.config.safeParse(config);
  if (!parsed.success) {
    const key = String(parsed.error.issues[0]?.path[0] ?? '');
    const label = definition.fields.find((field) => field.key === key)?.label ?? key;
    throw new Error(`"${label}" is missing or not valid. Open the channel and enter it again.`);
  }
  // The definition above has just checked that the config fits the sender.
  const send = senders[type as ChannelType] as (
    config: never,
    message: NotificationMessage,
  ) => Promise<void>;
  await send(parsed.data as never, message);
}
