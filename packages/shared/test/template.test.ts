import { describe, expect, it } from 'vitest';
import { renderTemplate, TemplateError } from '../src/index.ts';

const data = {
  name: 'Server',
  temp: 21.456,
  size: 3_221_225_472,
  sensors: [{ value: 7 }, { value: 9 }],
  tags: ['a', 'b'],
  empty: '',
  quote: 'say "hi"',
};

describe('renderTemplate', () => {
  it.each([
    ['{{ name }} is up', 'Server is up'],
    ['{{ sensors[1].value }}', '9'],
    ['{{ sensors.0.value }}', '7'],
    ['{{ temp | round:1 }} °C', '21.5 °C'],
    ['{{ temp | multiply:2 | round }}', '43'],
    ['{{ size | bytes }}', '3.0 GB'],
    ['{{ tags | join:" | " }}', 'a | b'],
    ['{{ missing }}', ''],
    ['{{ empty | default:"none" | upper }}', 'NONE'],
    ['{"a": {{ quote | json }}}', '{"a": "say \\"hi\\""}'],
    ['no placeholders', 'no placeholders'],
  ])('renders %s', (template, expected) => {
    expect(renderTemplate(template, data)).toBe(expected);
  });

  it('does not reach inherited properties', () => {
    expect(renderTemplate('{{ constructor }}{{ name.constructor }}', data)).toBe('');
    expect(() => renderTemplate('{{ name | toString }}', data)).toThrow(TemplateError);
  });

  it('explains mistakes', () => {
    expect(() => renderTemplate('{{ name | nope }}', data)).toThrow('Unknown filter "nope"');
    expect(() => renderTemplate('{{ name | round }}', data)).toThrow('is not a number');
    expect(() => renderTemplate('{{ name | default:"x }}', data)).toThrow('Missing closing quote');
  });
});
