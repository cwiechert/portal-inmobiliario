/// <reference types="vitest/config" />
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Environment values reach the app only through import.meta.env.VITE_*: never set envDir,
// never call loadEnv with an empty prefix and never add "define" entries here.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // Needed by the dev server. A production build resolves "@" from tsconfig on its own, so a
    // green build does not prove this alias works.
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Without this Vitest hands an empty string to a test that imports a stylesheet as text
    // (features/map/layers.test.ts reads the palette of index.css).
    css: true,
  },
});
