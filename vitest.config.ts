import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { scriptletGlobals: '({})' },
  test: { include: ['test/**/*.test.ts'] },
});
