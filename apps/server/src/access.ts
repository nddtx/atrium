import { canViewPage, hasPermission, type Viewer, widgetReferences } from '@atrium/shared';
import type { Stores } from './db/stores/index.ts';
import { notFound } from './lib/errors.ts';

type PageRow = ReturnType<Stores['pages']['list']>[number];
type ServiceRow = ReturnType<Stores['services']['list']>[number];
type BookmarkGroupRow = ReturnType<Stores['bookmarkGroups']['list']>[number];

/**
 * Decides which content a visitor may read.
 *
 * Editors and admins see everything. Others see the pages that are open to them, and only the
 * services and bookmarks that appear on those pages. Something that only exists on a private page
 * stays invisible in lists, in search and in live updates.
 */
export class Access {
  readonly #stores: Stores;

  constructor(stores: Stores) {
    this.#stores = stores;
  }

  pages(viewer: Viewer | null): PageRow[] {
    return this.#stores.pages.list().filter((page) => canViewPage(viewer, page));
  }

  /** Reports a hidden page as missing, so its existence stays private. */
  page(viewer: Viewer | null, id: string): PageRow {
    const page = this.#stores.pages.get(id);
    if (!page || !canViewPage(viewer, page)) throw notFound('Page');
    return page;
  }

  services(viewer: Viewer | null): ServiceRow[] {
    const services = this.#stores.services.list();
    if (this.#canEdit(viewer)) return services;
    const references = this.#references(viewer);
    if (references.some((reference) => reference.allServices)) return services;
    const ids = new Set(references.flatMap((reference) => reference.serviceIds ?? []));
    const groups = new Set(references.flatMap((reference) => reference.serviceGroups ?? []));
    return services.filter((service) => ids.has(service.id) || groups.has(service.group));
  }

  service(viewer: Viewer | null, id: string): ServiceRow {
    const service = this.services(viewer).find((entry) => entry.id === id);
    if (!service) throw notFound('Service');
    return service;
  }

  bookmarkGroups(viewer: Viewer | null): BookmarkGroupRow[] {
    const groups = this.#stores.bookmarkGroups.list();
    if (this.#canEdit(viewer)) return groups;
    const references = this.#references(viewer);
    const ids = new Set(references.flatMap((reference) => reference.bookmarkGroupIds ?? []));
    const favorites = references.some((reference) => reference.favoriteBookmarks);
    return groups
      .map((group) =>
        ids.has(group.id)
          ? group
          : { ...group, links: favorites ? group.links.filter((link) => link.favorite) : [] },
      )
      .filter((group) => ids.has(group.id) || group.links.length > 0);
  }

  #canEdit(viewer: Viewer | null): boolean {
    return hasPermission(viewer?.role ?? null, 'content.edit');
  }

  /** What the cards on all visible pages show. */
  #references(viewer: Viewer | null) {
    const pageIds = new Set(this.pages(viewer).map((page) => page.id));
    return this.#stores.widgets
      .list()
      .filter((widget) => pageIds.has(widget.pageId))
      .map((widget) => widgetReferences(widget.type, widget.config));
  }
}
