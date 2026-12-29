import { post } from './post.ts';
import type { NotificationMessage, Sender } from './types.ts';

const colors: Record<NotificationMessage['event'], number> = {
  down: 0xd64545,
  recovery: 0x2f9e63,
  test: 0x2b66d9,
};

export const sendDiscord: Sender<'discord'> = async (config, message) => {
  const mention = message.event === 'down' ? config.mention : '';
  const body = {
    ...(config.username && { username: config.username }),
    ...(mention && { content: mention }),
    embeds: [
      {
        title: message.title,
        description: message.message,
        color: colors[message.event],
        timestamp: message.time,
        ...(/^https?:/.test(message.service.url) && { url: message.service.url }),
      },
    ],
  };
  await post(config.webhookUrl, {
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
};
