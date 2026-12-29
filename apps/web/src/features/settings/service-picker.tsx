import { useServices } from '../../lib/queries.ts';
import { CheckboxList } from '../../ui/checkbox-list.tsx';
import { Segmented } from '../../ui/segmented.tsx';

interface ServicePickerProps {
  /** Service ids. An empty list stands for every service. */
  value: string[];
  chooseSome: boolean;
  onChange: (value: string[]) => void;
  onChooseSome: (chooseSome: boolean) => void;
}

/** Chooses all services, or some of them. */
export function ServicePicker({ value, chooseSome, onChange, onChooseSome }: ServicePickerProps) {
  const services = useServices().data ?? [];
  return (
    <div className="flex flex-col items-start gap-3">
      <Segmented
        label="Applies to"
        value={chooseSome ? 'some' : 'all'}
        onChange={(choice) => onChooseSome(choice === 'some')}
        options={[
          { value: 'all', label: 'Every service' },
          { value: 'some', label: 'Chosen services' },
        ]}
      />
      {chooseSome && (
        <CheckboxList
          legend="Services"
          empty="There are no services yet."
          options={services.map((service) => ({ value: service.id, label: service.name }))}
          value={value}
          onChange={onChange}
        />
      )}
    </div>
  );
}

/** An empty list means "every service", so choosing none by accident must not be saved. */
export function chosenServices(chooseSome: boolean, services: string[]): string[] {
  if (!chooseSome) return [];
  if (services.length === 0) throw new Error('Choose at least one service, or every service');
  return services;
}
