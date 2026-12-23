import { createReadStream, cpSync, existsSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/* the town kit (models and materials) sits beside the page: served from kit/ while developing, copied next to the build */
const kit = {
  name: 'town-kit',
  configureServer(server) { server.middlewares.use('/kit', (req, res, next) => { const f = /^\/([\w-]+\.(json|bin|webp|jpe?g|glb|mp3))(\?|$)/.exec(req.url), p = f && new URL('./kit/' + f[1], import.meta.url); if (!p || !existsSync(p)) return next(); res.setHeader('content-type', { json: 'application/json', bin: 'application/octet-stream', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', glb: 'model/gltf-binary', mp3: 'audio/mpeg' }[f[2]]); createReadStream(p).pipe(res); }); },
  closeBundle() { cpSync(new URL('./kit', import.meta.url), new URL('./dist/kit', import.meta.url), { recursive: true }); },
};
export default defineConfig({
  root: 'src', base: './', plugins: [viteSingleFile({ useRecommendedBuildConfig: false }), kit], logLevel: 'warn',
  /* one page with all the code; pictures, people and music stay beside it in kit/, so a phone never holds them twice */
  experimental: { renderBuiltUrl: (f, { hostType }) => (hostType === 'js' ? { runtime: `new URL(${JSON.stringify(f)}, document.baseURI).href` } : { relative: true }) },
  build: { target: 'es2020', outDir: '../dist', emptyOutDir: true, assetsInlineLimit: (f) => !/\.(jpe?g|glb|mp3)$/.test(f), cssCodeSplit: false, chunkSizeWarningLimit: 9000, rollupOptions: { output: { inlineDynamicImports: true, assetFileNames: (a) => (/\.(jpe?g|glb|mp3)$/.test(a.names?.[0] ?? a.name ?? '') ? 'kit/a-[name][extname]' : 'assets/[name][extname]') } } },
});
