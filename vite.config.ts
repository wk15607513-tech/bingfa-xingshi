import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  cacheDir: process.env.CI ? '.cache/vite' : 'D:/Antigravity/qin-han-bingfa/.cache/vite',
  server: {
    port: 5173,
    host: true,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 4096,
  },
});
