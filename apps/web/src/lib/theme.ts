import type { Bootstrap } from '@atrium/shared';
import { useSyncExternalStore } from 'react';
import { inkFor, readableOn } from './color.ts';

export type ThemeChoice = 'system' | 'light' | 'dark';
type Appearance = Bootstrap['appearance'];

/** The visitor's own choice. public/theme.js reads both keys before the app starts. */
const OWN_KEY = 'atrium-theme';
const SITE_KEY = 'atrium-site-theme';

/** Backgrounds that accent-colored text appears on. Keep in step with styles.css. */
const textBackgrounds = {
  light: ['#ffffff', '#f4f6f9', '#eef1f5'],
  dark: ['#19212a', '#222c37', '#10151b'],
};

const fontStacks: Record<Appearance['font'], string> = {
  hanken: '"Hanken Grotesk Variable", system-ui, sans-serif',
  inter: '"Inter Variable", system-ui, sans-serif',
  serif: '"Source Serif 4 Variable", Georgia, serif',
  mono: '"JetBrains Mono Variable", ui-monospace, monospace',
  system: 'system-ui, sans-serif',
};

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

function readStorage(key: string): ThemeChoice | null {
  try {
    const value = localStorage.getItem(key);
    return value === 'light' || value === 'dark' || value === 'system' ? value : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Without storage, the choice lasts until the page is closed.
  }
}

let ownChoice = readStorage(OWN_KEY);
let appearance: Appearance | undefined;

function isDark(): boolean {
  const choice = ownChoice ?? appearance?.theme ?? readStorage(SITE_KEY) ?? 'system';
  return choice === 'dark' || (choice === 'system' && darkQuery.matches);
}

function pageBackground(settings: Appearance, dark: boolean): string | null {
  switch (settings.backgroundType) {
    case 'solid':
      return settings.backgroundColor;
    case 'gradient':
      return `linear-gradient(${settings.gradientAngle}deg, ${settings.gradientFrom}, ${settings.gradientTo})`;
    case 'image': {
      if (!settings.backgroundImage) return null;
      // The veil keeps cards and headings apart from a busy picture.
      const veil = `rgb(${dark ? '10 14 19' : '255 255 255'} / ${settings.backgroundDim}%)`;
      const url = JSON.stringify(settings.backgroundImage);
      return `linear-gradient(${veil}, ${veil}), url(${url}) center / cover`;
    }
    default:
      return null;
  }
}

function apply(): void {
  const root = document.documentElement;
  const dark = isDark();
  root.dataset.theme = dark ? 'dark' : 'light';
  if (appearance) {
    const { accent } = appearance;
    root.dataset.density = appearance.density;
    const variables: Record<string, string | null> = {
      '--accent': accent,
      '--accent-ink': inkFor(accent),
      '--accent-text': readableOn(accent, textBackgrounds[dark ? 'dark' : 'light']),
      '--font-body': fontStacks[appearance.font],
      '--card-opacity': `${appearance.cardOpacity}%`,
      '--card-blur': `${appearance.cardBlur}px`,
      '--page-background': pageBackground(appearance, dark),
    };
    for (const [name, value] of Object.entries(variables)) {
      if (value === null) root.style.removeProperty(name);
      else root.style.setProperty(name, value);
    }
  }
  for (const listener of listeners) listener();
}

darkQuery.addEventListener('change', apply);

/** Applies the site settings, or unsaved ones as a preview. */
export function applyAppearance(settings: Appearance): void {
  appearance = settings;
  apply();
}

export function rememberSiteTheme(theme: ThemeChoice): void {
  writeStorage(SITE_KEY, theme);
}

/** Stores the visitor's own theme. Null follows the site setting again. */
export function chooseTheme(choice: ThemeChoice | null): void {
  ownChoice = choice;
  writeStorage(OWN_KEY, choice);
  apply();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The visitor's own choice, or null while they follow the site setting. */
export function useThemeChoice(): ThemeChoice | null {
  return useSyncExternalStore(subscribe, () => ownChoice);
}
