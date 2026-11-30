import { createApp } from './composition-root.js';

async function main(): Promise<void> {
  const { app, config, close } = await createApp();

  if (config.isDefaultJwtSecret && config.nodeEnv !== 'test') {
    console.warn(
      '[Warning] Using default development JWT_SECRET. Set JWT_SECRET in production environments.',
    );
  }

  const server = app.listen(config.port, () => {
    console.log(`Task Manager API + UI listening on http://localhost:${config.port}`);
  });

  let shuttingDown = false;
  const shutdown = (): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    server.close(() => {
      close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
