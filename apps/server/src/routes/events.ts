import type { ChangeArea, LiveEvent, Viewer } from '@atrium/shared';
import { hasPermission } from '@atrium/shared';
import type { FastifyInstance } from 'fastify';
import { viewerOf } from '../auth/guards.ts';
import type { AppContext } from '../context.ts';
import { SECOND } from '../lib/time.ts';

const HEARTBEAT = 25 * SECOND;

/** Changes that only matter in the settings of admins. */
const adminAreas = new Set<ChangeArea>([
  'alerts',
  'channels',
  'users',
  'settings',
  'backups',
  'notifications',
]);

/** The live event stream (Server-Sent Events). Each visitor only gets events about visible content. */
export function registerEventRoutes(app: FastifyInstance, context: AppContext): void {
  const { access, events, sessions } = context;
  const openStreams = new Set<() => void>();

  app.get('/events', (request, reply) => {
    reply.hijack();
    const { raw } = reply;
    raw.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      // Tells nginx not to collect events before passing them on.
      'x-accel-buffering': 'no',
    });
    raw.write('retry: 3000\n\n');

    const signedIn = request.session !== null;
    let viewer: Viewer | null = viewerOf(request);
    let visibleServices: Set<string> | undefined;

    const send = (event: LiveEvent) => raw.write(`data: ${JSON.stringify(event)}\n\n`);

    const unsubscribe = events.subscribe((event) => {
      const role = viewer?.role ?? null;
      if (event.type === 'hello') return;
      if (event.type === 'changed') {
        visibleServices = undefined;
        if (event.areas.includes('users') && !refreshViewer()) return;
        const areas = event.areas.filter(
          (area) => !adminAreas.has(area) || hasPermission(role, 'settings.manage'),
        );
        if (areas.length > 0) send({ type: 'changed', areas });
        return;
      }
      visibleServices ??= new Set(access.services(viewer).map((service) => service.id));
      if (!visibleServices.has(event.id)) return;
      const canEdit = hasPermission(role, 'content.edit');
      send(canEdit ? event : { ...event, status: { ...event.status, message: null } });
    });

    send({ type: 'hello', revision: events.revision });

    /** Picks up role changes. Ends the stream if the session is no longer valid. */
    function refreshViewer(): boolean {
      if (!signedIn) return true;
      const session = sessions.resolve(request);
      if (!session) {
        close();
        return false;
      }
      viewer = { username: session.user.username, role: session.user.role };
      return true;
    }

    const heartbeat = setInterval(() => {
      if (refreshViewer()) raw.write(': keep-alive\n\n');
    }, HEARTBEAT);

    function close(): void {
      clearInterval(heartbeat);
      unsubscribe();
      openStreams.delete(close);
      raw.end();
    }
    openStreams.add(close);
    raw.on('close', close);
  });

  // Open streams would otherwise keep the server from shutting down.
  app.addHook('preClose', async () => {
    for (const close of [...openStreams]) close();
  });
}
