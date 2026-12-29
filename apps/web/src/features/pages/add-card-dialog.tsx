import { type WidgetDefinition, widgetDefinitions } from '@atrium/shared';
import { AppIcon } from '../../ui/app-icon.tsx';
import { Dialog } from '../../ui/dialog.tsx';

const definitions = widgetDefinitions as readonly unknown[] as readonly WidgetDefinition[];
const byCategory = Map.groupBy(definitions, (definition) => definition.category);

interface AddCardDialogProps {
  onSelect: (definition: WidgetDefinition) => void;
  onClose: () => void;
}

/** Lists every card type. The next step asks for its settings. */
export function AddCardDialog({ onSelect, onClose }: AddCardDialogProps) {
  return (
    <Dialog title="Add a card" size="large" onClose={onClose}>
      {[...byCategory].map(([category, entries]) => (
        <section key={category} aria-label={category}>
          <h3 className="mb-2 font-semibold text-sm">{category}</h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {entries.map((definition) => (
              <li key={definition.type}>
                <button
                  type="button"
                  onClick={() => onSelect(definition)}
                  className="flex h-full w-full items-start gap-3 rounded-control border border-line p-3 text-left transition-colors hover:border-line-strong hover:bg-raised"
                >
                  <AppIcon
                    icon={`lucide:${definition.icon}`}
                    name={definition.name}
                    className="mt-0.5 size-5 text-accent-text"
                  />
                  <span className="min-w-0">
                    <span className="block font-medium">{definition.name}</span>
                    <span className="block text-muted text-sm">{definition.description}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Dialog>
  );
}
