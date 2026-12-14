/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Loopback-only dev/preview server (AGENTS.md invariant 8): never bind publicly.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
  },
  preview: {
    host: '127.0.0.1',
  },
  build: {
    outDir: 'dist',
  },
  test: {
    // Domain tests are pure and run in the node environment. Renderer
    // components are not unit-tested in WO-01 (browser suite lands in WO-02+).
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
