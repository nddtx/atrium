import { useBootstrap } from './queries.ts';

export function useOpenInNewTab(): boolean {
  return useBootstrap().general.openLinksInNewTab;
}

/** Attributes for links to other sites, following the setting for new tabs. */
export function useExternalLinkProps() {
  return useOpenInNewTab() ? { target: '_blank', rel: 'noreferrer' } : { rel: 'noreferrer' };
}

export function openLink(url: string, newTab: boolean): void {
  window.open(url, newTab ? '_blank' : '_self', 'noreferrer');
}
