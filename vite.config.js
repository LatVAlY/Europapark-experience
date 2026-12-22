import { createReadStream, cpSync, existsSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/* the town kit (models and materials) sits beside the page: served from kit/ while developing, copied next to the build */
const kit = {
  name: 'town-kit',
  configureServer(server) { server.middlewares.use('/kit', (req, res, next) => { const f = /^\/([\w-]+\.(json|bin|webp))(\?|$)/.exec(req.url), p = f && new URL('./kit/' + f[1], import.meta.url); if (!p || !existsSync(p)) return next(); res.setHeader('content-type', { json: 'application/json', bin: 'application/octet-stream', webp: 'image/webp' }[f[2]]); createReadStream(p).pipe(res); }); },
  closeBundle() { cpSync(new URL('./kit', import.meta.url), new URL('./dist/kit', import.meta.url), { recursive: true }); },
};
export default defineConfig({
  root: 'src', base: './', plugins: [viteSingleFile(), kit], logLevel: 'warn',
  build: { target: 'es2020', outDir: '../dist', emptyOutDir: true, assetsInlineLimit: 1e9, chunkSizeWarningLimit: 9000 },
});
