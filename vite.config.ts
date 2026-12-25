import { defineConfig } from 'vitest/config';
import { offline } from './scripts/offline.ts';

export default defineConfig({
  // Relative URLs, so the build works from any folder.
  base: './',
  plugins: [offline()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1000 },
  // Some tests play whole missions many times. On a busy computer that takes a while.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120_000 },
});
