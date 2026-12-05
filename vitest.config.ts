import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // tests/integration/*.test.ts = DB tests that skip without DATABASE_URL (Playwright owns *.spec.ts there).
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
  },
});
