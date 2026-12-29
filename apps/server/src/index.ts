import { createApp } from './app.ts';
import { readEnv } from './env.ts';

const env = readEnv(process.env);
const { app, context } = await createApp(env);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    app.log.info(`Received ${signal}, stopping`);
    app.close().then(
      () => process.exit(0),
      (error) => {
        app.log.error(error);
        process.exit(1);
      },
    );
  });
}

await context.start();
await app.listen({ host: env.host, port: env.port });
if (context.stores.users.countActiveAdmins() === 0) {
  app.log.info('Open the web page to create the admin account');
}
