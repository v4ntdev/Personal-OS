import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// VITE_BASE_PATH permite publicar em usuario.github.io/repo/ sem alterar código.
// Default matches the v4ntdev/Personal-OS GitHub Pages repo name (case-sensitive).
const base = process.env.VITE_BASE_PATH || '/Personal-OS/';

export default defineConfig({
  base,
  plugins: [react()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
});
