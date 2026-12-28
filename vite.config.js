import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: ['es2017', 'safari12'],
    outDir: 'dist',
    assetsDir: 'assets',
  },
});
