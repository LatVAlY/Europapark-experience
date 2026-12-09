import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
export default defineConfig({
  root: 'src', base: './', plugins: [viteSingleFile()], logLevel: 'warn',
  build: { target: 'es2020', outDir: '../dist', emptyOutDir: true, assetsInlineLimit: 1e9, chunkSizeWarningLimit: 9000 },
});
