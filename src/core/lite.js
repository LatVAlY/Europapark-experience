// Phone mode. A phone closes a page that uses too much memory, which looks like the game restarting by itself, so phones get
// smaller pictures, shorter detail distances, fewer skeletons and no screen effects. 0 = full, 1 = phone, 2 = weak phone (or one that ran out of memory before).
const Q = new URLSearchParams(location.search), touch = matchMedia('(pointer: coarse)').matches, KEY = 'ep-alive';
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private window */ } };
/* the page leaves a mark while it runs and takes it away when it is left properly: a fresh mark at start-up means the phone killed it */
const crashed = touch && Date.now() - (+read(KEY) || 0) < 25000; export const weaken = () => write('ep-weak', Date.now()); if (crashed) weaken();   /* remembered for three days */
export const LITE = Q.has('lite') ? +Q.get('lite') || 0 : Q.has('q') || Q.has('film') || !touch ? 0 : Date.now() - (+read('ep-weak') || 0) < 2592e5 || (navigator.deviceMemory ?? 8) <= 3 ? 2 : 1;
export const by = (full, phone, weak = phone) => (LITE === 2 ? weak : LITE ? phone : full);
export function heartbeat() {
  if (!touch) return; const beat = () => { if (!document.hidden) write(KEY, Date.now()); }, rest = () => write(KEY, null); beat(); setInterval(beat, 5000);
  addEventListener('pagehide', rest); document.addEventListener('visibilitychange', () => (document.hidden ? rest() : beat()));
}
/* a picture no larger than max on its longer side; the big original can then be forgotten */
export function fit(img, max) {
  const w = img?.naturalWidth || img?.width, h = img?.naturalHeight || img?.height; if (!w || !h || !img || img.data || Math.max(w, h) <= max) return img; const k = max / Math.max(w, h), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); img.close?.(); if (img.getContext) img.width = img.height = 0; return c;
}
/* every picture used below root, once, before anything is drawn */
export function fitAll(root, max) {
  const seen = new Set(); root.traverse((o) => { for (const m of [].concat(o.material || [], o.customDepthMaterial || [])) for (const t of Object.values(m)) { if (!t?.isTexture || seen.has(t.source) || t.isDataTexture || t.isRenderTargetTexture || t.isCubeTexture) continue; seen.add(t.source); const s = fit(t.image, t.userData.max ? Math.min(t.userData.max, max * 2) : /normal|rough/i.test(t.name) ? max / 2 : max); if (s !== t.image) { t.source.data = s; t.source.needsUpdate = true; } t.anisotropy = Math.min(t.anisotropy, 2); t.needsUpdate = true; } });
}
/* the page's own copy of a shape is not needed once the graphics chip has it */
export function release(root, keep = new Set()) {
  const drop = function () { this.array = new this.array.constructor(0); }; root.traverse((o) => { if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || keep.has(o.geometry)) return; for (const g of [o.geometry, o.userData.lo]) if (g) { if (!g.boundingSphere) g.computeBoundingSphere(); for (const a of [...Object.values(g.attributes), g.index]) if (a && !a.isInterleavedBufferAttribute && a.usage !== 35048) a.onUpload(drop); } });
}
