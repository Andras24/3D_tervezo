import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// A build relatív útvonalakkal készül, így bármelyik aldomain/mappa gyökerébe feltölthető.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://localhost:8080' },
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
  // A régi buildek / átvitt mappák tesztjei nem futnak.
  test: { exclude: ['**/node_modules/**', '_regi_buildek/**', 'release/**', 'dist/**'] },
} as Parameters<typeof defineConfig>[0]);
