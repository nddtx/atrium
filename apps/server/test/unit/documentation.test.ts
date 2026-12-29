import { readFileSync } from 'node:fs';
import { widgetDefinitions } from '@atrium/shared';
import { describe, expect, it } from 'vitest';
import { parseConfig } from '../../src/config-file/parse.ts';

const read = (file: string) =>
  readFileSync(new URL(`../../../../${file}`, import.meta.url), 'utf8');

/** Gives every variable a value, because the examples use some. */
const env = new Proxy({}, { get: () => 'https://example.com' }) as NodeJS.ProcessEnv;
const errorsOf = (yaml: string) => {
  const result = parseConfig(yaml, env);
  return 'errors' in result ? result.errors : [];
};

describe('documentation', () => {
  it('has a valid example file, also with the optional part', () => {
    const example = read('config/config.example.yaml');
    expect(errorsOf(example)).toEqual([]);
    const [before = '', optional = ''] = example.split(/^#\n(?=# channels:)/m);
    expect(optional).not.toBe('');
    expect(errorsOf(before + optional.replace(/^# ?/gm, ''))).toEqual([]);
  });

  it('has valid examples in the configuration reference', () => {
    const blocks = [...read('docs/configuration.md').matchAll(/```yaml\n(.*?)```/gs)];
    expect(blocks.length).toBeGreaterThan(8);
    for (const [, yaml = ''] of blocks) expect(errorsOf(yaml)).toEqual([]);
  });

  it('describes every card type and all of its options', () => {
    const reference = read('docs/configuration.md');
    for (const { type, config } of widgetDefinitions) {
      expect(reference).toContain(`\`${type}\``);
      for (const key of Object.keys(config.shape)) expect(reference).toContain(`\`${key}\``);
    }
  });

  it('lists every environment variable of the server in .env.example', () => {
    const source = read('apps/server/src/env.ts');
    const names = new Set([...source.matchAll(/^ {2}(ATRIUM_[A-Z_]+):/gm)].map(([, name]) => name));
    // The container sets these itself.
    const internal = ['HOST', 'PORT', 'DATA_DIR', 'CONFIG_FILE', 'WEB_DIR'];
    for (const name of internal) names.delete(`ATRIUM_${name}`);
    expect(names.size).toBeGreaterThan(4);
    for (const name of names) expect(read('.env.example')).toContain(`${name}=`);
  });
});
