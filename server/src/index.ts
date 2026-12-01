import { createApp } from './app.js';
import { ensureInitialized, prisma } from './db.js';

const PORT = Number(process.env.PORT ?? 3001);

async function start() {
  await ensureInitialized(prisma);
  const app = createApp(prisma);

  app.listen(PORT, () => {
    console.log(`Deskflow API listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start Deskflow server:', err);
  process.exit(1);
});
