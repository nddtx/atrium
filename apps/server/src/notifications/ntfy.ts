import { post } from './post.ts';
import type { NotificationMessage, Sender } from './types.ts';

const tags: Record<NotificationMessage['event'], string> = {
  down: 'red_circle',
  recovery: 'green_circle',
  test: 'bell',
};

export const sendNtfy: Sender<'ntfy'> = async (config, message) => {
  // Publishing as JSON to the server root supports any characters in the title.
  const body = {
    topic: config.topic,
    title: message.title,
    message: message.message,
    tags: [tags[message.event]],
    priority: message.event === 'down' ? Number(config.priority) : 3,
    ...(message.service.url && { click: message.service.url }),
  };
  await post(config.serverUrl, {
    headers: {
      'content-type': 'application/json',
      ...(config.token && { authorization: `Bearer ${config.token}` }),
    },
    body: JSON.stringify(body),
  });
};
