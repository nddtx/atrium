# Developing cards

A card type consists of up to three parts:

| Part | Where | Needed |
| --- | --- | --- |
| Definition: name, options, size | `packages/shared/src/widgets` | always |
| Component: what you see | `apps/web/src/widgets` | always |
| Provider: loads data on the server | `apps/server/src/widgets` | only for external data |

Everything else follows from the definition: the entry in the gallery, the settings form, validation in the API, support in `config.yaml`, and the JSON Schema. If you forget a component, TypeScript reports it.

The code calls a card "widget", as in the configuration file.

## Example: a countdown

A card that counts the days until a date. It needs no data from outside.

### 1. The definition

Add this to `packages/shared/src/widgets/information.ts`:

```ts
export const countdownWidget = defineWidget({
  type: 'countdown',
  name: 'Countdown',
  description: 'Days until a date.',
  icon: 'hourglass',
  category: 'Information',
  defaultSize: { w: 3, h: 2 },
  minSize: { w: 2, h: 2 },
  config: z.strictObject({
    label: z.string().trim().max(60).default(''),
    date: z.union([z.literal(''), z.iso.date()]).default(''),
  }),
  fields: [
    { key: 'label', label: 'Event', type: 'text' },
    { key: 'date', label: 'Date', type: 'text', required: true, placeholder: '2027-07-01' },
  ],
});
```

Then add `countdownWidget` to the list in `packages/shared/src/widgets/index.ts`.

- `type` ends up in the database and in configuration files, so never change it after a release.
- `icon` is the name of a [Lucide](https://lucide.dev/icons) icon.
- **Every option needs a default**, because a new card starts from `config.parse({})`. Allow an empty value where a user has to fill something in.
- `fields` describes the form. `FieldDescriptor` in `packages/shared/src/fields.ts` lists the types: `text`, `number`, `switch`, `select`, `list`, `password`, `service` and more. `visibleWhen` shows a field only for certain values of another.

### 2. The component

Create `apps/web/src/widgets/countdown-card.tsx`:

```tsx
import { CardMessage } from './card-message.tsx';
import type { WidgetProps } from './registry.ts';

const DAY = 24 * 60 * 60 * 1000;

export function CountdownCard({ config }: WidgetProps<'countdown'>) {
  if (!config.date) return <CardMessage>Choose a date in the card settings.</CardMessage>;
  const days = Math.ceil((Date.parse(`${config.date}T00:00`) - Date.now()) / DAY);
  return (
    <div className="flex h-full flex-col justify-center">
      <p className="font-semibold text-3xl tabular-nums">{Math.max(0, days)}</p>
      <p className="text-muted text-sm">days until {config.label || config.date}</p>
    </div>
  );
}
```

Add it to `widgetViews` in `apps/web/src/widgets/registry.ts`:

```ts
countdown: { component: CountdownCard },
```

The frame with title, border and scrolling is already there. `flush: true` removes the padding, for example for an embedded page.

### 3. Finish

```sh
npm run schema:generate
npm run check
npm run dev
```

Choose **Edit page, Add card** to try it. Then add the type to the table in `docs/configuration.md`.

## Cards with data from outside

The browser never requests other sites itself. A provider on the server does, which keeps tokens secret, avoids problems with cross-origin rules, and shares one result between all visitors.

1. Set `hasData: true` in the definition, and add the type of the result to `packages/shared/src/widgets/data.ts`.
2. Write the provider:

   ```ts
   import type { JokeData } from '@atrium/shared';
   import { fetchJson } from './fetch-json.ts';
   import type { WidgetProvider } from './types.ts';

   export const jokeProvider: WidgetProvider<'joke'> = {
     cacheSeconds: () => 3600,
     async load(config): Promise<JokeData> {
       if (!config.url) throw new Error('Set an address in the card settings');
       const joke = (await fetchJson(config.url)) as { text?: unknown };
       return { text: String(joke.text ?? '') };
     },
   };
   ```

3. Register it in `apps/server/src/widgets/widget-data.ts`.
4. Use `CardData` in the component. It loads the data, repeats that, and shows waiting and errors:

   ```tsx
   <CardData<JokeData> widgetId={id} refreshSeconds={3600}>
     {({ text }) => <p>{text}</p>}
   </CardData>
   ```

Rules for providers:

- Use `fetchJson` or `outboundRequest`. They limit time and size, and block addresses that no card should reach.
- Never trust the answer. Convert values as above, and send only what the card shows.
- Throw an `Error` with a sentence that helps the user. Editors see it on the card. Others see a general message, because yours may contain an address.

## Options that need care

- **Secrets.** Mark the field with `secret: true`. The value is stored encrypted, and neither the browser nor an export receives it. The provider gets it in `config`.
- **Options that visitors should not see.** By default, everyone who can open the page receives the options of its cards, except secrets. If an option could give something away, such as an internal address, list the harmless ones in `publicKeys`.
- **Services and bookmarks.** A card that shows them needs `references`. The server uses it to decide what a visitor may read. Without it, the card stays empty for viewers.

## Tests

- A provider with its own parsing: test the parser as a pure function, like `parseFeed` in `apps/server/test/unit/parts.test.ts`.
- Options with rules: add a case to `packages/shared/test`.
