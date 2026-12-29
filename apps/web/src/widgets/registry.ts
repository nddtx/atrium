import type { WidgetConfig, WidgetType } from '@atrium/shared';
import type { ComponentType } from 'react';
import { BookmarksCard } from './bookmarks-card.tsx';
import { CalendarCard } from './calendar-card.tsx';
import { ClockCard } from './clock-card.tsx';
import { CustomApiCard } from './custom-api-card.tsx';
import { IframeCard } from './iframe-card.tsx';
import { NoteCard } from './note-card.tsx';
import { RssCard } from './rss-card.tsx';
import { SearchCard } from './search-card.tsx';
import { ServiceCard } from './service-card.tsx';
import { ServiceGroupCard } from './service-group-card.tsx';
import { SystemCard } from './system-card.tsx';
import { WeatherCard } from './weather-card.tsx';

/** What the component of a card receives. */
export interface WidgetProps<T extends WidgetType> {
  id: string;
  config: WidgetConfig<T>;
}

interface WidgetViewEntry<T extends WidgetType> {
  component: ComponentType<WidgetProps<T>>;
  /** Removes the padding around the content. */
  flush?: boolean;
}

/** One entry per widget definition in packages/shared. TypeScript reports a missing one. */
const widgetViews: { [T in WidgetType]: WidgetViewEntry<T> } = {
  service: { component: ServiceCard },
  'service-group': { component: ServiceGroupCard },
  system: { component: SystemCard },
  bookmarks: { component: BookmarksCard },
  search: { component: SearchCard, flush: true },
  clock: { component: ClockCard },
  weather: { component: WeatherCard },
  note: { component: NoteCard },
  rss: { component: RssCard },
  calendar: { component: CalendarCard },
  iframe: { component: IframeCard, flush: true },
  'custom-api': { component: CustomApiCard },
};

interface AnyWidgetView {
  component: ComponentType<{ id: string; config: Record<string, unknown> }>;
  flush?: boolean;
}

export function getWidgetView(type: string): AnyWidgetView | undefined {
  return Object.hasOwn(widgetViews, type)
    ? (widgetViews[type as WidgetType] as unknown as AnyWidgetView)
    : undefined;
}
