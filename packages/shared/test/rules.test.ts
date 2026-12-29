import { describe, expect, it } from 'vitest';
import {
  canViewPage,
  hasPermission,
  hostSchema,
  iconSchema,
  isSafeLink,
  matchesStatus,
  permissions,
  slugify,
  uniqueId,
  type Viewer,
  widgetDefinitions,
} from '../src/index.ts';

describe('permissions', () => {
  it('gives admins everything', () => {
    expect(permissions.every((permission) => hasPermission('admin', permission))).toBe(true);
  });
  it('lets editors change content only', () => {
    const allowed = permissions.filter((permission) => hasPermission('editor', permission));
    expect(allowed).toEqual(['content.edit']);
  });
  it('gives viewers and visitors nothing', () => {
    for (const role of ['viewer', null] as const) {
      expect(permissions.some((permission) => hasPermission(role, permission))).toBe(false);
    }
  });
});

describe('canViewPage', () => {
  const viewer: Viewer = { username: 'vera', role: 'viewer' };
  const editor: Viewer = { username: 'eddy', role: 'editor' };
  const page = (visibility: 'public' | 'members' | 'private', allowedUsers: string[] = []) => ({
    visibility,
    allowedUsers,
  });

  it.each([
    ['public', null, true],
    ['public', viewer, true],
    ['members', null, false],
    ['members', viewer, true],
    ['private', null, false],
    ['private', viewer, false],
    ['private', editor, true],
  ] as const)('%s page for %o: %s', (visibility, who, expected) => {
    expect(canViewPage(who, page(visibility))).toBe(expected);
  });

  it('opens a private page to listed viewers', () => {
    expect(canViewPage(viewer, page('private', ['vera']))).toBe(true);
    expect(canViewPage(viewer, page('private', ['someone']))).toBe(false);
  });
});

describe('input rules', () => {
  it('matches status codes and ranges', () => {
    expect(matchesStatus('200-299,401', 204)).toBe(true);
    expect(matchesStatus('200-299, 401', 401)).toBe(true);
    expect(matchesStatus('200', 201)).toBe(false);
  });
  it('rejects links that can run code', () => {
    expect(isSafeLink('https://example.com')).toBe(true);
    expect(isSafeLink('ssh://server')).toBe(true);
    expect(isSafeLink('javascript:alert(1)')).toBe(false);
    expect(isSafeLink('data:text/html,x')).toBe(false);
    expect(isSafeLink('example.com')).toBe(false);
  });
  it('rejects hosts that look like command options', () => {
    expect(hostSchema.safeParse('192.168.1.1').success).toBe(true);
    expect(hostSchema.safeParse('fd00::1').success).toBe(true);
    expect(hostSchema.safeParse('-f').success).toBe(false);
    expect(hostSchema.safeParse('a b').success).toBe(false);
    expect(hostSchema.safeParse('$(id)').success).toBe(false);
  });
  it('accepts the documented icon forms', () => {
    for (const icon of [
      '',
      'lucide:house',
      'si:github',
      'di:jellyfin',
      '🚀',
      'https://x.org/i.png',
    ]) {
      expect(iconSchema.safeParse(icon).success, icon).toBe(true);
    }
    for (const icon of ['upload:../../etc/passwd', 'lucide:../x', 'something long']) {
      expect(iconSchema.safeParse(icon).success, icon).toBe(false);
    }
  });
  it('makes readable, unique ids', () => {
    expect(slugify('Café – Größe 2!')).toBe('cafe-gro-e-2');
    const taken = new Set(['home', 'home-2']);
    expect(uniqueId('Home', 'page', (id) => taken.has(id))).toBe('home-3');
    expect(uniqueId('日本', 'page', (id) => taken.has(id))).toBe('page');
  });
});

describe('widget definitions', () => {
  it.each(widgetDefinitions.map((definition) => [definition.type, definition] as const))(
    '%s has defaults, and a schema entry for every field',
    (_, definition) => {
      expect(definition.config.safeParse({}).success).toBe(true);
      for (const field of definition.fields) {
        expect(Object.keys(definition.config.shape)).toContain(field.key);
      }
      expect(definition.defaultSize.w).toBeGreaterThanOrEqual(definition.minSize.w);
      expect(definition.defaultSize.h).toBeGreaterThanOrEqual(definition.minSize.h);
    },
  );
});
