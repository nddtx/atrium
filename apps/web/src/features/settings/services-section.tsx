import { checkTypeLabels, type ServiceView } from '@atrium/shared';
import { Container, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useServices } from '../../lib/queries.ts';
import { AppIcon } from '../../ui/app-icon.tsx';
import { Button, IconButton } from '../../ui/button.tsx';
import { Badge, FileBadge } from '../../ui/feedback.tsx';
import { DeleteDialog } from '../forms/delete-dialog.tsx';
import { DockerDialog } from '../services/docker-dialog.tsx';
import { ServiceDialog } from '../services/service-dialog.tsx';
import { ServiceFormDialog } from '../services/service-form-dialog.tsx';
import { Status } from '../services/status.tsx';
import { ItemList, ItemRow, OrderButtons, Section } from './section.tsx';

type OpenDialog =
  { type: 'new' | 'docker' } | { type: 'edit' | 'delete' | 'details'; service: ServiceView };

export function ServicesSection() {
  const services = useServices();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);
  // The details keep up with live updates.
  const current =
    dialog && 'service' in dialog
      ? services.data?.find((service) => service.id === dialog.service.id)
      : undefined;

  return (
    <Section
      title="Services"
      description="Everything you want to open or watch. Add a service to a page with a card."
      actions={
        <>
          <Button icon={Container} onClick={() => setDialog({ type: 'docker' })}>
            Add from Docker
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => setDialog({ type: 'new' })}>
            New service
          </Button>
        </>
      }
    >
      <ItemList query={services} empty="There are no services yet.">
        {(service, index, items) => (
          <ItemRow
            key={service.id}
            icon={<AppIcon icon={service.icon} name={service.name} className="size-7" />}
            title={
              <button
                type="button"
                className="text-left hover:underline"
                onClick={() => setDialog({ type: 'details', service })}
              >
                {service.name}
              </button>
            }
            badges={
              <>
                {service.status.state !== 'none' && <Status state={service.status.state} />}
                {service.source === 'file' && <FileBadge />}
              </>
            }
            detail={
              <span className="flex flex-wrap items-center gap-1.5">
                {[service.group, checkTypeLabels[service.check?.type ?? 'none'], service.url]
                  .filter(Boolean)
                  .join(', ')}
                {service.tags.map((tag) => (
                  <Badge key={tag}>{tag}</Badge>
                ))}
              </span>
            }
            actions={
              <>
                <OrderButtons
                  items={items}
                  index={index}
                  name={service.name}
                  path="/services/order"
                  areas={['services']}
                />
                <IconButton
                  icon={Pencil}
                  label={`Edit ${service.name}`}
                  disabled={service.source === 'file'}
                  onClick={() => setDialog({ type: 'edit', service })}
                />
                <IconButton
                  icon={Trash2}
                  label={`Delete ${service.name}`}
                  disabled={service.source === 'file'}
                  onClick={() => setDialog({ type: 'delete', service })}
                />
              </>
            }
          />
        )}
      </ItemList>
      {dialog?.type === 'new' && <ServiceFormDialog onClose={close} />}
      {dialog?.type === 'docker' && <DockerDialog onClose={close} />}
      {dialog?.type === 'details' && current && <ServiceDialog service={current} onClose={close} />}
      {dialog?.type === 'edit' && <ServiceFormDialog service={dialog.service} onClose={close} />}
      {dialog?.type === 'delete' && (
        <DeleteDialog
          what="service"
          name={dialog.service.name}
          path={`/services/${dialog.service.id}`}
          areas={['services']}
          consequence="Its uptime history is deleted too. Cards that show it stay on their page, but will be empty."
          onClose={close}
        />
      )}
    </Section>
  );
}
