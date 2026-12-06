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
});
