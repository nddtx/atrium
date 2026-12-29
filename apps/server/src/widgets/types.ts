import type { WidgetConfig, WidgetType } from '@atrium/shared';

/** Loads the data for one widget type. The result is sent to the browser as JSON. */
export interface WidgetProvider<T extends WidgetType> {
  /** How long a result is reused. All visitors share it. */
  cacheSeconds(config: WidgetConfig<T>): number;
  /** Throw an Error with a helpful message if the data cannot be loaded. */
  load(config: WidgetConfig<T>): Promise<unknown>;
}
