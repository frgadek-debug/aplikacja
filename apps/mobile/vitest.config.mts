import { defineConfig } from 'vitest/config';

// Unit tests for app logic that does not render React Native views.
export default defineConfig({
  test: { include: ['src/**/*.test.ts'] },
});
