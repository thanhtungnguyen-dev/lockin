import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react()],
  // Classic (IIFE) worker: MediaPipe tasks-vision loads its wasm with importScripts().
  worker: { format: 'iife' },
  server: {
    port: 5173,
    strictPort: true,
  },
});
