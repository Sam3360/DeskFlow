import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import fs from 'fs';
import path from 'path';
import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from './db.js';
import { errorMiddleware } from './lib/errors.js';
import { createAnalyticsRouter } from './routes/analytics.js';
import { createBootstrapRouter } from './routes/bootstrap.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createDataRouter } from './routes/data.js';
import { createEventsRouter } from './routes/events.js';
import { createNotesRouter } from './routes/notes.js';
import { createNotificationsRouter } from './routes/notifications.js';
import { createProfileRouter } from './routes/profile.js';
import { createProjectsRouter } from './routes/projects.js';
import { createSearchRouter } from './routes/search.js';
import { createTasksRouter } from './routes/tasks.js';
import { createWorkspacesRouter } from './routes/workspaces.js';

export function createApp(client: PrismaClient = defaultPrisma) {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );
  // The Vite dev server is the only cross-origin consumer. In production the
  // built frontend is served by this same server, so no CORS is required.
  const allowedOrigins = (
    process.env.CORS_ORIGIN ?? 'http://localhost:5173,http://127.0.0.1:5173'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
    })
  );
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'deskflow' });
  });

  app.use('/api/bootstrap', createBootstrapRouter(client));
  app.use('/api/profile', createProfileRouter(client));
  app.use('/api/workspaces', createWorkspacesRouter(client));
  app.use('/api/dashboard', createDashboardRouter(client));
  app.use('/api/projects', createProjectsRouter(client));
  app.use('/api/tasks', createTasksRouter(client));
  app.use('/api/notes', createNotesRouter(client));
  app.use('/api/notifications', createNotificationsRouter(client));
  app.use('/api/events', createEventsRouter(client));
  app.use('/api/analytics', createAnalyticsRouter(client));
  app.use('/api/search', createSearchRouter(client));
  app.use('/api/data', createDataRouter(client));

  app.use('/api/*', (_req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'API endpoint not found' },
    });
  });

  // Serve built frontend in production when dist/ exists
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(errorMiddleware);

  return app;
}
