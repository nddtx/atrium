import type { ChannelConfig, ChannelType } from '@atrium/shared';

export interface NotificationMessage {
  event: 'down' | 'recovery' | 'test';
  title: string;
  message: string;
  /** ISO 8601. */
  time: string;
  service: { id: string; name: string; url: string; group: string };
}

/** Delivers a message, or throws an error whose text helps the user fix the channel. */
export type Sender<T extends ChannelType> = (
  config: ChannelConfig<T>,
  message: NotificationMessage,
) => Promise<void>;
