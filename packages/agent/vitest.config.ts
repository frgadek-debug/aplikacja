import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The live evaluation calls a real model and costs money: run it on purpose with `pnpm eval`.
    exclude: [...configDefaults.exclude, 'eval/**'],
  },
});
