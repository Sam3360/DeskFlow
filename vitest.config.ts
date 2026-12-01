import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'client/src'),
      '@shared': path.resolve(__dirname, 'shared'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    environmentMatchGlobs: [
      ['client/**', 'jsdom'],
    ],
    setupFiles: ['./client/src/test/setup.ts'],
    include: [
      'shared/**/*.test.ts',
      'server/**/*.test.ts',
      'client/**/*.test.{ts,tsx}',
    ],
    fileParallelism: false,
    // A single forked process avoids intermittent worker crashes when Prisma
    // opens SQLite connections repeatedly during the API suite.
    pool: 'forks',
    poolOptions: {
      forks: { singleFork: true },
    },
  },
});
