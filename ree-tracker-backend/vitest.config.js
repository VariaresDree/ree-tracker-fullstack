import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        globals: true,
        environment: 'node',
        // Log lines go straight out. Passed through Vitest, one still on its way as a file closed failed the
        // whole run with every test green (2026-12-31).
        disableConsoleIntercept: true,
        include: ['src/**/*.test.js', 'tests/**/*.test.js']
    }
});
