import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 1500 },
  server: { port: 5173, host: true },
  test: { include: ['test/**/*.test.ts'], testTimeout: 60000 },
} as never);
