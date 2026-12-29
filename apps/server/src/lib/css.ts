/**
 * Removes the parts of custom CSS that can load or run code from elsewhere. The result is served
 * as a stylesheet, never inserted into HTML, so it cannot break out into markup either way.
 */
export function sanitizeCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<\/?[a-z!][^>]*>?/gi, '')
    .replace(/@import[^;]*(;|$)/gi, '')
    .replace(/(javascript|vbscript)\s*:/gi, '')
    .replace(/expression\s*\(/gi, '(')
    .replace(/(-moz-binding|behavior)\s*:[^;}]*/gi, '');
}
