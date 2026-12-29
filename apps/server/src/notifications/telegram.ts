import { errorMessage } from '../lib/errors.ts';
import { post } from './post.ts';
import type { Sender } from './types.ts';

export const sendTelegram: Sender<'telegram'> = async (config, message) => {
  const link = message.service.url ? `\n${message.service.url}` : '';
  try {
    await post(`https://api.telegram.org/bot${config.botToken}/sendMessage`, {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: config.chatId,
        text: `${message.title}\n\n${message.message}${link}`,
        disable_notification: config.silent,
        link_preview_options: { is_disabled: true },
      }),
    });
  } catch (error) {
    // The token is part of the address, so make sure that it never ends up in an error message.
    throw new Error(errorMessage(error).replaceAll(config.botToken, '<token>'));
  }
};
