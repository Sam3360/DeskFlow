import { createApp } from './app.js';
import { ensureInitialized, prisma } from './db.js';

const PORT = Number(process.env.PORT ?? 3001);

async function start() {
  await ensureInitialized(prisma);
  const app = createApp(prisma);

  const server = app.listen(PORT, () => {
    console.log(`Deskflow API listening on http://localhost:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down Deskflow...`);
    const forceExit = setTimeout(() => {
      console.error('Shutdown timed out, forcing exit');
      process.exit(1);
    }, 5000);
    forceExit.unref();

    server.close(() => {
      void prisma.$disconnect().finally(() => {
        clearTimeout(forceExit);
        process.exit(0);
      });
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  return server;
}

start().catch((err) => {
  console.error('Failed to start Deskflow server:', err);
  process.exit(1);
});
