import {
  type ChannelDefinition,
  type ChannelView,
  channelDefinitions,
  getChannelDefinition,
  type NotificationView,
} from '@atrium/shared';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { formatDateTime } from '../../lib/format.ts';
import { useChannels, useNotifications } from '../../lib/queries.ts';
import { AppIcon } from '../../ui/app-icon.tsx';
import { IconButton } from '../../ui/button.tsx';
import { Badge, FileBadge } from '../../ui/feedback.tsx';
import { DeleteDialog } from '../forms/delete-dialog.tsx';
import { ChannelDialog } from './channel-dialog.tsx';
import { ItemList, ItemRow, Section } from './section.tsx';

const definitions = channelDefinitions as readonly unknown[] as readonly ChannelDefinition[];

export function NotificationsSection() {
  return (
    <>
      <Channels />
      <NotificationLog />
    </>
  );
}

type OpenDialog =
  | { type: 'form'; definition: ChannelDefinition; channel?: ChannelView }
  | { type: 'delete'; channel: ChannelView };

function Channels() {
  const channels = useChannels();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);

  function edit(channel: ChannelView): void {
    const definition = getChannelDefinition(channel.type);
    if (definition) setDialog({ type: 'form', definition, channel });
  }

  return (
    <Section
      title="Channels"
      description="Where alerts go. Alert rules choose the channels they use."
    >
      <ItemList query={channels} empty="There are no channels yet. Add one below.">
        {(channel) => (
          <ItemRow
            key={channel.id}
            icon={
              <AppIcon
                icon={`lucide:${getChannelDefinition(channel.type)?.icon ?? 'send'}`}
                name={channel.name}
                className="size-5 text-muted"
              />
            }
            title={channel.name}
            detail={getChannelDefinition(channel.type)?.name}
            badges={
              <>
                {!channel.enabled && <Badge>Off</Badge>}
                {channel.source === 'file' && <FileBadge />}
              </>
            }
            actions={
              <>
                <IconButton
                  icon={Pencil}
                  label={`Edit ${channel.name}`}
                  disabled={channel.source === 'file'}
                  onClick={() => edit(channel)}
                />
                <IconButton
                  icon={Trash2}
                  label={`Delete ${channel.name}`}
                  disabled={channel.source === 'file'}
                  onClick={() => setDialog({ type: 'delete', channel })}
                />
              </>
            }
          />
        )}
      </ItemList>
      <h3 className="mt-4 mb-2 font-medium text-sm">Add a channel</h3>
      <ul className="flex flex-wrap gap-2">
        {definitions.map((definition) => (
          <li key={definition.type}>
            <button
              type="button"
              onClick={() => setDialog({ type: 'form', definition })}
              className="flex items-center gap-2 rounded-control border border-line-strong px-3 py-1.5 font-medium text-sm hover:bg-raised"
            >
              <AppIcon
                icon={`lucide:${definition.icon}`}
                name={definition.name}
                className="size-4 text-accent-text"
              />
              {definition.name}
            </button>
          </li>
        ))}
      </ul>
      {dialog?.type === 'form' && (
        <ChannelDialog definition={dialog.definition} channel={dialog.channel} onClose={close} />
      )}
      {dialog?.type === 'delete' && (
        <DeleteDialog
          what="channel"
          name={dialog.channel.name}
          path={`/channels/${dialog.channel.id}`}
          areas={['channels', 'alerts']}
          consequence="Alert rules that use this channel stop sending to it."
          onClose={close}
        />
      )}
    </Section>
  );
}

const statusLabels: Record<NotificationView['status'], string> = {
  pending: 'Waiting',
  sending: 'Sending',
  sent: 'Sent',
  failed: 'Failed',
};

function NotificationLog() {
  const notifications = useNotifications();
  return (
    <Section title="Recent messages" description="The last 100 alerts, newest first.">
      <ItemList query={notifications} empty="No alerts have been sent yet.">
        {(entry) => (
          <ItemRow
            key={entry.id}
            title={entry.title}
            badges={
              <Badge className={entry.status === 'failed' ? 'text-down' : ''}>
                {statusLabels[entry.status]}
              </Badge>
            }
            detail={
              <>
                {formatDateTime(entry.createdAt)} to {entry.channelName}
                {entry.error && <span className="block text-down">{entry.error}</span>}
              </>
            }
          />
        )}
      </ItemList>
    </Section>
  );
}
