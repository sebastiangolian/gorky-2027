import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative URLs, so the build works from any folder.
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  // Some tests play whole missions many times. On a busy computer that takes a while.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120_000 },
});
