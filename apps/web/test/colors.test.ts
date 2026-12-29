import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrast, inkFor, readableOn } from '../src/lib/color.ts';

const css = readFileSync(path.join(import.meta.dirname, '../src/styles.css'), 'utf8');

/** Reads the color variables of one theme block. */
function readTheme(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries(
    [...block.matchAll(/--([a-z-]+): (#[0-9a-f]{6});/g)].map(([, name, value]) => [name, value]),
  );
}

const themes = { light: readTheme(':root'), dark: readTheme(':root[data-theme="dark"]') };

describe.each(Object.entries(themes))('the %s theme', (_name, colors) => {
  const color = (name: string) => {
    const value = colors[name];
    if (!value) throw new Error(`styles.css has no color --${name}`);
    return value;
  };
  const backgrounds = ['ground', 'surface', 'raised'];

  it.each(['ink', 'muted', 'accent-text', 'up', 'down', 'warn'])(
    'keeps %s text readable (WCAG AA, 4.5:1)',
    (name) => {
      for (const background of backgrounds) {
        expect(contrast(color(name), color(background))).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it('keeps borders of controls and status marks visible (WCAG AA, 3:1)', () => {
    for (const name of ['line-strong', 'up-fill', 'down-fill']) {
      expect(contrast(color(name), color('surface'))).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('a chosen accent color', () => {
  const accents = ['#2b66d9', '#ffee00', '#000000', '#ffffff', '#7a4fc4', '#00ff88', '#808080'];

  it.each(accents)('%s stays readable as text and on buttons', (accent) => {
    for (const background of ['#ffffff', '#19212a']) {
      expect(contrast(readableOn(accent, [background]), background)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(inkFor(accent), accent)).toBeGreaterThanOrEqual(4.5);
  });

  it('is not changed when it is readable already', () => {
    expect(readableOn('#2359c4', ['#ffffff'])).toBe('#2359c4');
  });
});
