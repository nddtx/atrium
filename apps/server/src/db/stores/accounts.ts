import { and, asc, count, desc, eq, isNotNull, lt, ne } from 'drizzle-orm';
import type { Database } from '../client.ts';
import { auditLog, sessions, users } from '../schema.ts';

export type UserRow = typeof users.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;

export function createUserStore(db: Database) {
  return {
    list(): UserRow[] {
      return db.select().from(users).orderBy(asc(users.username)).all();
    },
    get(id: string): UserRow | undefined {
      return db.select().from(users).where(eq(users.id, id)).get();
    },
    getByUsername(username: string): UserRow | undefined {
      return db.select().from(users).where(eq(users.username, username)).get();
    },
    insert(row: UserRow): void {
      db.insert(users).values(row).run();
    },
    update(id: string, patch: Partial<UserRow>): void {
      db.update(users).set(patch).where(eq(users.id, id)).run();
    },
    remove(id: string): void {
      db.delete(users).where(eq(users.id, id)).run();
    },
    /** Number of admins who can sign in, optionally leaving one user out. */
    countActiveAdmins(exceptId = ''): number {
      const row = db
        .select({ value: count() })
        .from(users)
        .where(
          and(
            eq(users.role, 'admin'),
            eq(users.disabled, false),
            isNotNull(users.passwordHash),
            ne(users.id, exceptId),
          ),
        )
        .get();
      return row?.value ?? 0;
    },
  };
}

export function createSessionStore(db: Database) {
  return {
    /** The session together with its user, or undefined if it does not exist. */
    find(id: string) {
      return db
        .select({ session: sessions, user: users })
        .from(sessions)
        .innerJoin(users, eq(sessions.userId, users.id))
        .where(eq(sessions.id, id))
        .get();
    },
    insert(row: SessionRow): void {
      db.insert(sessions).values(row).run();
    },
    extend(id: string, expiresAt: number): void {
      db.update(sessions).set({ expiresAt }).where(eq(sessions.id, id)).run();
    },
    remove(id: string): void {
      db.delete(sessions).where(eq(sessions.id, id)).run();
    },
    /** Signs a user out everywhere, optionally keeping the current session. */
    removeByUser(userId: string, exceptId = ''): void {
      db.delete(sessions)
        .where(and(eq(sessions.userId, userId), ne(sessions.id, exceptId)))
        .run();
    },
    removeExpired(now: number): void {
      db.delete(sessions).where(lt(sessions.expiresAt, now)).run();
    },
  };
}

export function createAuditStore(db: Database) {
  return {
    add(entry: Omit<typeof auditLog.$inferSelect, 'id'>): void {
      db.insert(auditLog).values(entry).run();
    },
    /** Newest first. Pass the id of the last entry as `before` to get the next page. */
    list(limit: number, before?: number) {
      return db
        .select()
        .from(auditLog)
        .where(before === undefined ? undefined : lt(auditLog.id, before))
        .orderBy(desc(auditLog.id))
        .limit(limit)
        .all();
    },
    removeOlderThan(at: number): void {
      db.delete(auditLog).where(lt(auditLog.at, at)).run();
    },
  };
}
