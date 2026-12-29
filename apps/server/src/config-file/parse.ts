import { type ConfigDocument, configDocumentSchema } from '@atrium/shared';
import { isNode, LineCounter, parseDocument } from 'yaml';
import { interpolate } from './interpolate.ts';

export type ParseResult = { document: ConfigDocument } | { errors: string[] };

/** Parses and validates YAML. Errors name the line, so they are easy to find in an editor. */
export function parseConfig(text: string, env: NodeJS.ProcessEnv): ParseResult {
  const lines = new LineCounter();
  const yaml = parseDocument(text, { lineCounter: lines, prettyErrors: false });
  if (yaml.errors.length > 0) {
    return {
      errors: yaml.errors.map(
        (error) => `Line ${lines.linePos(error.pos[0]).line}: ${error.message}`,
      ),
    };
  }

  const errors: string[] = [];
  const data = interpolate(yaml.toJS() ?? {}, env, errors);
  if (errors.length > 0) return { errors };

  const result = configDocumentSchema.safeParse(data);
  if (result.success) return { document: result.data };
  return {
    errors: result.error.issues.map((issue) => {
      const place = issue.path.join('.');
      // A missing key has no node of its own, so look for the closest parent that exists.
      let line: number | undefined;
      for (let depth = issue.path.length; depth >= 0 && line === undefined; depth -= 1) {
        const node = yaml.getIn(issue.path.slice(0, depth), true);
        if (isNode(node) && node.range) line = lines.linePos(node.range[0]).line;
      }
      return `${line ? `Line ${line}: ` : ''}${place ? `${place}: ` : ''}${issue.message}`;
    }),
  };
}
