// Offline film camera: renders one output frame from many sub-samples spread across the shutter interval
// (motion blur), across a lens aperture (depth of field) and across a pixel (anti-aliasing), averaged in
// linear light. Driven from a headless browser that steps the world at a fixed frame rate (tools/film.cjs).
export function createFilm({ THREE, renderer, camera, step, time }) {
  let acc = null, grab = null;
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadGeo = new THREE.PlaneGeometry(2, 2);
  const addMat = new THREE.ShaderMaterial({
    uniforms: { tSrc: { value: null }, uW: { value: 1 } }, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D tSrc; uniform float uW; varying vec2 vUv; void main() { vec3 c = texture2D(tSrc, vUv).rgb; gl_FragColor = vec4(pow(c, vec3(2.2)) * uW, 1.0); }',
  });
  const outMat = new THREE.ShaderMaterial({
    uniforms: { tAcc: { value: null } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D tAcc; varying vec2 vUv; void main() { gl_FragColor = vec4(pow(max(texture2D(tAcc, vUv).rgb, 0.0), vec3(1.0 / 2.2)), 1.0); }',
  });
  const addQ = new THREE.Mesh(quadGeo, addMat), outQ = new THREE.Mesh(quadGeo, outMat), addS = new THREE.Scene(), outS = new THREE.Scene(); addS.add(addQ); outS.add(outQ);
  const size = new THREE.Vector2(), fwd = new THREE.Vector3(), rt = new THREE.Vector3(), up = new THREE.Vector3(), focusP = new THREE.Vector3(), tmp = new THREE.Vector3();
  function ensure() {
    renderer.getDrawingBufferSize(size); const w = size.x, h = size.y;
    if (acc && acc.width === w && acc.height === h) return;
    acc?.dispose(); grab?.dispose();
    acc = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    grab = new THREE.FramebufferTexture(w, h); addMat.uniforms.tSrc.value = grab; outMat.uniforms.tAcc.value = acc.texture;
  }
  /* place the camera for time tc: shot(tc) returns { p:[x,y,z], l:[x,y,z], fov, focus (m), fstop, mm (focal length, for the aperture) } */
  function place(shot, tc, k, n) {
    const s = shot(tc); api.eye = s.p; camera.position.set(...s.p); camera.up.set(...(s.up ?? [0, 1, 0])); camera.lookAt(...s.l);
    if (s.fov && camera.fov !== s.fov) { camera.fov = s.fov; camera.updateProjectionMatrix(); }
    camera.getWorldDirection(fwd); rt.crossVectors(fwd, camera.up).normalize(); up.crossVectors(rt, fwd);
    const focus = s.focus ?? tmp.set(...s.l).distanceTo(camera.position);
    focusP.copy(camera.position).addScaledVector(fwd, focus);
    /* entrance pupil radius = focal length / f-number / 2, on a golden-angle disc so few samples still cover it evenly */
    const r = n > 1 && s.fstop ? ((s.mm ?? 35) / 1000) / s.fstop / 2 * Math.sqrt((k + 0.5) / n) : 0, th = k * 2.39996;
    camera.position.addScaledVector(rt, Math.cos(th) * r).addScaledVector(up, Math.sin(th) * r); camera.lookAt(focusP);
    const jx = n > 1 ? ((k * 0.7548777) % 1) - 0.5 : 0, jy = n > 1 ? ((k * 0.5698403) % 1) - 0.5 : 0;
    renderer.getDrawingBufferSize(size); camera.setViewOffset(size.x, size.y, jx, jy, size.x, size.y);
  }
  const api = {
    time, eye: null,   /* where the lens stands, before aperture jitter: the crowd leaves it some room */
    /* advance the world without drawing (to settle crowds, rides and weather before rolling) */
    advance(sec, dt = 1 / 30, shot = null) { for (let x = 0; x < sec - 1e-6; x += dt) { const d = Math.min(dt, sec - x); if (shot) api.eye = shot(time() + d / 2).p; step(d, false); } },
    /* render one frame of duration 1/fps starting now, then leave the world at the start of the next frame */
    frame(shot, { fps = 24, samples = 16, shutter = 0.5 } = {}) {
      ensure(); const n = Math.max(1, samples), T = 1 / fps, open = T * shutter, sub = open / n, t0 = time();
      renderer.setRenderTarget(acc); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.setRenderTarget(null);
      addMat.uniforms.uW.value = 1 / n;
      for (let k = 0; k < n; k++) {
        place(shot, t0 + (k + 0.5) * sub, k, n); step(sub, true);
        renderer.copyFramebufferToTexture(grab);
        const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(acc); renderer.render(addS, quadCam); renderer.setRenderTarget(null); renderer.autoClear = ac;
      }
      camera.clearViewOffset();
      for (let x = T - open; x > 1e-6; x -= 1 / 30) step(Math.min(x, 1 / 30), false);   /* in slices: a tick never advances more than 1/20 s */
      renderer.setRenderTarget(null); renderer.render(outS, quadCam);
      return renderer.domElement.toDataURL('image/jpeg', 0.93);
    },
  };
  return api;
}
