import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [{
    name: 'test-script-hashbang',
    enforce: 'pre',
    // Vite can prepend SSR imports before a script's hashbang on Windows. Strip it before wrapping.
    transform(code, id) {
      if (/\.mjs(?:\?|$)/.test(id) && code.startsWith('#!')) return code.replace(/^#![^\n]*(?:\n|$)/, '');
    },
  }],
  test: { include: ['tests/**/*.test.ts'], testTimeout: 20000 },
});
