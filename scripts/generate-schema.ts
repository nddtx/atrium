/** Writes the JSON Schema for config.yaml to docs/schema. Run `npm run schema:generate`. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { configJsonSchema } from '../packages/shared/src/index.ts';

const target = new URL('../docs/schema/config.schema.json', import.meta.url);
mkdirSync(new URL('.', target), { recursive: true });
writeFileSync(target, `${JSON.stringify(configJsonSchema(), null, 2)}\n`);
console.log(`Wrote ${target.pathname}`);
