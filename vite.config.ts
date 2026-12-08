import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

// https://vite.dev/config/
export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [react()],
  // Classic (IIFE) worker: MediaPipe tasks-vision loads its wasm with importScripts().
  worker: { format: 'iife' },
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/motion')) {
            return 'vendor-motion';
          }
          if (id.includes('node_modules/@dnd-kit')) {
            return 'vendor-dnd';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('node_modules/canvas-confetti')) {
            return 'vendor-fx';
          }
          if (id.includes('src/lib/vfx-engine') || id.includes('src/lib/rank-vfx')) {
            return 'engine-vfx';
          }
          if (id.includes('src/lib/ambient') || id.includes('src/lib/voice')) {
            return 'engine-audio';
          }
          if (id.includes('src/lib/i18n')) {
            return 'engine-i18n';
          }
          if (id.includes('src/lib/collection') || id.includes('src/lib/leisure') || id.includes('src/lib/rank')) {
            return 'engine-gamification';
          }
          if (id.includes('src/lib/focus-guard') || id.includes('src/lib/gestures') || id.includes('src/lib/drowsiness') || id.includes('src/lib/posture')) {
            return 'engine-vision';
          }
          if (id.includes('src/lib/backup') || id.includes('src/lib/learning') || id.includes('src/lib/weekly-report') || id.includes('src/domain/')) {
            return 'engine-data';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
