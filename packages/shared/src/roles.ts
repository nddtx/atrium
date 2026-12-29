import { z } from 'zod';

export const roles = ['admin', 'editor', 'viewer'] as const;
export const roleSchema = z.enum(roles);
export type Role = z.infer<typeof roleSchema>;

export const permissions = [
  /** Change pages, cards, services, bookmarks and icons. */
  'content.edit',
  'alerts.manage',
  'users.manage',
  'settings.manage',
  'backups.manage',
  'audit.view',
] as const;
export type Permission = (typeof permissions)[number];

const rolePermissions: Record<Role, ReadonlySet<Permission>> = {
  admin: new Set(permissions),
  editor: new Set(['content.edit']),
  viewer: new Set(),
};

/** `role` is null for visitors who are not signed in. */
export function hasPermission(role: Role | null, permission: Permission): boolean {
  return role !== null && rolePermissions[role].has(permission);
}

export const roleDescriptions: Record<Role, string> = {
  admin: 'Full access, including users, alerts, settings and backups.',
  editor: 'Can edit pages, cards, services and bookmarks.',
  viewer: 'Can view pages they have access to.',
};
