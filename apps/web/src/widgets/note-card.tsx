import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { useLayoutEffect, useRef } from 'react';
import { useOpenInNewTab } from '../lib/links.ts';
import { CardMessage } from './card-message.tsx';
import type { WidgetProps } from './registry.ts';

/** Markdown may contain HTML, so the result is always cleaned before it reaches the page. */
function renderNote(text: string, newTab: boolean): Node {
  const html = marked.parse(text, { async: false, breaks: true, gfm: true });
  const fragment = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: ['style', 'form', 'button', 'select', 'textarea'],
    FORBID_ATTR: ['style', 'class', 'id', 'name'],
  });
  if (!fragment) return document.createTextNode(text);
  for (const link of fragment.querySelectorAll('a')) {
    link.rel = 'noreferrer';
    if (newTab) link.target = '_blank';
  }
  return fragment;
}

export function NoteCard({ config }: WidgetProps<'note'>) {
  const ref = useRef<HTMLDivElement>(null);
  const newTab = useOpenInNewTab();
  useLayoutEffect(() => {
    ref.current?.replaceChildren(renderNote(config.text, newTab));
  }, [config.text, newTab]);
  if (!config.text.trim()) return <CardMessage>This note is empty.</CardMessage>;
  return <div ref={ref} className="prose-note break-words" />;
}
