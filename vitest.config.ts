import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { scriptletGlobals: '({})' },
  test: {
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // The logic lives here; entrypoints are thin and covered by the browser test.
      include: ['lib/**/*.ts', 'scripts/lib/**/*.mjs', 'tools/lib/**/*.ts', 'common/**/*.ts'],
      reporter: ['text-summary', 'text'],
      // A floor that only moves up: raise it when coverage grows.
      thresholds: { lines: 85, functions: 80, branches: 80, statements: 85 },
    },
  },
});
