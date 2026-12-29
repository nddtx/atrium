import { readFileSync } from 'node:fs';
import { configJsonSchema } from '@atrium/shared';
import { describe, expect, it } from 'vitest';
import { escapeReferences, interpolate } from '../../src/config-file/interpolate.ts';
import { parseConfig } from '../../src/config-file/parse.ts';

const parse = (text: string, env: Record<string, string> = {}) => parseConfig(text, env);
const errorsOf = (text: string, env = {}) => {
  const result = parse(text, env);
  return 'errors' in result ? result.errors : [];
};

describe('parseConfig', () => {
  it('fills in defaults', () => {
    const result = parse(`
services:
  - id: router
    name: Router
    check: { type: ping, host: 192.168.1.1 }
pages:
  - id: home
    name: Home
    widgets:
      - { id: clock, type: clock, x: 0, y: 0, w: 3, h: 2 }
`);
    if ('errors' in result) throw new Error(result.errors.join());
    expect(result.document.services[0]).toMatchObject({
      kind: 'internal',
      check: { type: 'ping', interval: 60, retries: 1 },
    });
    expect(result.document.pages[0]).toMatchObject({
      visibility: 'members',
      widgets: [{ title: '', config: { showDate: true } }],
    });
  });

  it('accepts an empty file', () => {
    expect(parse('')).toMatchObject({ document: { version: 1, services: [] } });
  });

  it('names the line of a problem', () => {
    expect(errorsOf('services:\n  - id: a\n    name: A\n    url: nope\n')[0]).toMatch(
      /^Line 4: services\.0\.url: Enter a full address/,
    );
    expect(errorsOf('services:\n  - id: a\n   name: b')[0]).toMatch(/^Line \d: /);
    expect(errorsOf('unknown: 1')[0]).toContain('unknown');
  });

  it('rejects duplicate ids, also between pages', () => {
    expect(errorsOf('services:\n  - {id: a, name: A}\n  - {id: a, name: B}')[0]).toContain(
      'Duplicate id "a"',
    );
    const card = '{id: c, type: clock, x: 0, y: 0, w: 3, h: 2}';
    const pages = `pages:\n  - {id: a, name: A, widgets: [${card}]}\n  - {id: b, name: B, widgets: [${card}]}`;
    expect(errorsOf(pages)[0]).toContain('Duplicate card id "c"');
  });

  it('validates the settings of each card type', () => {
    const card = '{id: r, type: rss, x: 0, y: 0, w: 3, h: 2, config: {limit: 999}}';
    expect(errorsOf(`pages: [{id: a, name: A, widgets: [${card}]}]`)[0]).toContain('limit');
  });
});

describe('environment variables', () => {
  it('replaces references, with fallbacks', () => {
    const errors: string[] = [];
    const input = { a: 'x ${NAME} y', b: ['${NONE:-fallback}'], c: 5, d: '$${NAME}' };
    expect(interpolate(input, { NAME: 'value' }, errors)).toEqual({
      a: 'x value y',
      b: ['fallback'],
      c: 5,
      d: '${NAME}',
    });
    expect(errors).toEqual([]);
  });
  it('reports variables that are not set', () => {
    expect(errorsOf('services: [{id: a, name: "${NOPE}"}]')).toEqual([
      'Environment variable NOPE is not set',
    ]);
  });
  it('escapes text so that it survives a round trip', () => {
    const text = 'costs ${PRICE} and $5';
    const errors: string[] = [];
    expect(escapeReferences(text)).toBe('costs $${PRICE} and $5');
    expect(interpolate(escapeReferences(text), {}, errors)).toBe(text);
    expect(errors).toEqual([]);
  });
});

describe('JSON Schema', () => {
  it('matches the committed file (run "npm run schema:generate")', () => {
    const file = new URL('../../../../docs/schema/config.schema.json', import.meta.url);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(
      JSON.parse(JSON.stringify(configJsonSchema())),
    );
  });
});
