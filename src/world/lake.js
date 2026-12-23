// The lake surface. One flat sheet, shaded so you look through it: travelling sine waves tilt the surface, each pixel's line
// of sight is bent by that tilt and followed down to a lake bed whose depth comes from a formula, the bed is lit by a moving
// net of focused sunlight and tinted by how much water the light crossed, and the sky and sun's glitter are mirrored on top.
import * as THREE from 'three';
import { LAMPS, N_LAMPS } from '../core/lamplight.js';

const TOD = [
  { sky: 0x2f6fc4, hor: 0xbcd6ee, sun: [1.0, 0.96, 0.88], amb: 0.42 },
  { sky: 0x4a6fae, hor: 0xf2b684, sun: [1.0, 0.66, 0.4], amb: 0.3 },
  { sky: 0x04060e, hor: 0x0e1630, sun: [0.035, 0.045, 0.08], amb: 0.035 },
];

// shared by every water surface, so one clock and one time of day drive them all
const SH = { uFw: { value: new THREE.Vector3(0, -999, 0) }, uFwC: { value: new THREE.Vector3() }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }, uSunCol: { value: new THREE.Vector3(1, 0.96, 0.88) }, uSky: { value: new THREE.Color(TOD[0].sky) }, uHor: { value: new THREE.Color(TOD[0].hor) }, uAmb: { value: 0.42 }, uDim: { value: 1 } };
export const WATER = { setFirework(p, c, k) { SH.uFw.value.copy(p); SH.uFwC.value.set(c.r * k, c.g * k, c.b * k); }, tick(dt) { SH.uTime.value += dt; }, setDim(v) { SH.uDim.value = v; },
  setTod(i, sun) { const T = TOD[i]; SH.uSky.value.set(T.sky); SH.uHor.value.set(T.hor); SH.uSunCol.value.set(...T.sun); SH.uAmb.value = T.amb; SH.uSun.value.copy(i === 2 ? new THREE.Vector3(0.3, 0.8, -0.5) : sun).normalize(); } };
// flat > 0: a channel or pool of that depth everywhere, with flow streaks running along the strip at `flow`
export function waterMaterial({ flat = 0, flow = 0, center = [0, 0], r = 1 } = {}) {
  const U = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...SH, uCenter: { value: new THREE.Vector2(center[0], center[1]) }, uR: { value: r }, uFlat: { value: flat }, uFlow: { value: flow }, uProbe: { value: null }, uPc: { value: new THREE.Vector4(0, 0, 0, 0) }, lpPos: LAMPS.pos, lpOn: LAMPS.on };
  return new THREE.ShaderMaterial({ uniforms: U, fog: true, side: flat > 0 ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: `
      varying vec3 vW; varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 lpPos[${N_LAMPS}]; uniform float lpOn; uniform vec3 uFw, uFwC; uniform float uTime, uAmb, uR, uDim, uFlat, uFlow; uniform vec3 uSun, uSunCol, uSky, uHor; uniform vec2 uCenter; uniform samplerCube uProbe; uniform vec4 uPc; varying vec3 vW; varying vec2 vUv;
      #include <common>
      #include <fog_pars_fragment>
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      // slope of a sum of travelling sine waves; each moves at the speed deep-water waves of that length move
      vec2 slope(vec2 p, float t) { vec2 g = vec2(0.0);
        for (int i = 0; i < 8; i++) { float fi = float(i); float ang = fi * 2.4 + 0.6; vec2 d = vec2(cos(ang), sin(ang)); float len = 9.0 / (1.0 + fi * 0.75); float k = 6.2832 / len; float w = sqrt(9.81 * k) * 0.55; float a = 0.011 * len;
          g += d * (a * k * cos(dot(d, p) * k - w * t + fi * 1.7)); }
        return g; }
      float bedDepth(vec2 p) { if (uFlat > 0.0) return uFlat; vec2 q = p - uCenter; float a = atan(q.y, q.x); float R = uR * (1.0 + 0.18 * sin(a * 3.0 + 1.0) + 0.1 * sin(a * 5.0 + 2.0)) + 2.0; return clamp((R - length(q)) * 0.11, 0.03, 4.2); }
      float caustic(vec2 p, float t) { vec2 s1 = slope(p * 1.3, t * 1.1), s2 = slope(p * 2.1 + 7.0, t * 0.9 + 3.0); float c = 1.0 - smoothstep(0.0, 0.5, length(s1 * 2.2 + s2 * 1.8)); return c * c; }
      void main() {
        vec2 p = vW.xz; vec3 V = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW);
        vec2 g = slope(p, uTime) * (uFlat > 0.0 ? 0.30 : 1.0) * (1.0 - smoothstep(60.0, 420.0, dist) * 0.8);
        g += (vec2(vnoise(p * 3.0 + uTime * 0.7), vnoise(p * 3.0 - uTime * 0.6 + 9.0)) - 0.5) * 0.12 * (1.0 - smoothstep(10.0, 90.0, dist));
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        // through the surface to the bed
        vec3 R = refract(-V, N, 0.75); float d0 = bedDepth(p); float tHit = d0 / max(-R.y, 0.22); vec2 bp = p + R.xz * tHit; float dd = bedDepth(bp);
        float grain = vnoise(bp * 0.9) * 0.6 + vnoise(bp * 4.0) * 0.4; float stones = smoothstep(0.62, 0.8, vnoise(bp * 0.45 + 3.0));
        vec3 bed = mix(vec3(0.62, 0.56, 0.42), vec3(0.42, 0.4, 0.33), grain); bed = mix(bed, vec3(0.2, 0.22, 0.2), stones * 0.7); bed = mix(bed, vec3(0.16, 0.28, 0.16), smoothstep(1.2, 3.5, dd) * vnoise(bp * 0.25 + 20.0));
        float ca = caustic(bp, uTime); float sunUp = clamp(uSun.y * 3.0, 0.0, 1.0);
        vec3 light = vec3(uAmb) + uSunCol * sunUp * uDim * (0.55 + (uFlat > 1.5 ? 0.12 : uFlat > 0.0 ? 0.75 : 1.5) * ca) * exp(-dd * 0.18);
        // pools are clear and turquoise; the park lake is a natural one: algae-green and murky, so the bed fades within a metre or two
        bool lakeW = uFlat <= 0.0;
        vec3 absorb = lakeW ? exp(-vec3(0.95, 0.42, 0.5) * (dd + tHit) * 0.9) : exp(-(uFlat > 1.5 ? vec3(0.62, 0.23, 0.27) : vec3(0.5, 0.11, 0.075)) * (dd + tHit) * 0.75);
        vec3 body = (lakeW ? vec3(0.025, 0.075, 0.06) : (uFlat > 1.5 ? vec3(0.022, 0.095, 0.078) : vec3(0.035, 0.17, 0.18))) * (uAmb + sunUp * uDim * 0.7 * uSunCol.g);
        vec3 under = (uFlat > 1.5 ? 0.14 : 0.85) * bed * light * absorb + body * (1.0 - absorb.g);
        // what the surface mirrors
        vec3 Rf = reflect(-V, N); Rf.y = abs(Rf.y); vec3 skyc = mix(uHor, uSky, pow(Rf.y, 0.45)) * mix(1.0, 0.55, 1.0 - uDim);
        /* the shore itself, seen from the middle of the lake and shifted to where this ray would meet it */
        if (uPc.w > 0.0) { vec3 o = vW - uPc.xyz, rd = normalize(vec3(Rf.x, max(Rf.y, 0.012), Rf.z)); float b = dot(o, rd), t = -b + sqrt(max(0.0, b * b - dot(o, o) + uPc.w * uPc.w)); skyc = min(textureCube(uProbe, o + rd * t).rgb, vec3(2.2)); }
        else if (uFlat > 0.0) { float bank = 0.17 + 0.07 * vnoise(Rf.xz * 9.0 + p * 0.02) + 0.05 * vnoise(Rf.xz * 31.0); skyc = mix(vec3(0.055, 0.085, 0.045) * (uAmb + sunUp * uDim * 0.9), skyc, smoothstep(bank - 0.13, bank + 0.22, Rf.y)); }
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        float glit = pow(max(dot(Rf, uSun), 0.0), 380.0) * 6.0 + pow(max(dot(Rf, uSun), 0.0), 40.0) * 0.25;
        vec3 col = mix(under, skyc, fres) + uSunCol * glit * uDim * step(0.0, uSun.y + 0.2);
        // at night the lamps along the shore are mirrored: the waves stretch each into a long, broken, shimmering streak
        if (lpOn > 0.0) { vec3 lr = vec3(0.0);
          for (int i = 0; i < ${N_LAMPS}; i++) { vec3 dl = lpPos[i] - vW; float dist = length(dl); float c = max(dot(Rf, dl / dist), 0.0);
            lr += pow(c, 2500.0) / (1.0 + dist * dist * 0.0008); }
          col += vec3(1.0, 0.72, 0.4) * min(lr, 1.5) * lpOn * 3.0; }
        // a firework burst overhead: its colour washes the mirrored sky and its reflection shimmers as a broken streak
        if (uFwC.x + uFwC.y + uFwC.z > 0.001) { vec3 df = normalize(uFw - vW); float cf = max(dot(Rf, df), 0.0); col += uFwC * (pow(cf, 600.0) * 1.2 + pow(cf, 12.0) * 0.03) * fres * 4.0; }
        // a thin line of foam where the water meets the stone rim
        float foam = (1.0 - smoothstep(0.05, 0.3, d0 + (vnoise(p * 1.5 + uTime * 0.4) - 0.5) * 0.18)) * 0.55; col = mix(col, vec3(0.9, 0.95, 0.95) * (uAmb + sunUp * 0.8), foam);
        if (uFlow > 0.0) { float st = vnoise(vec2(vUv.x * 7.0, vUv.y * 2.2 - uTime * uFlow)) * vnoise(vec2(vUv.x * 19.0 + 4.0, vUv.y * 5.0 - uTime * uFlow * 1.6)); col = mix(col, vec3(0.92, 0.97, 0.97) * (uAmb + sunUp * 0.8), smoothstep(0.34, 0.6, st) * 0.5 + (1.0 - smoothstep(0.0, 0.09, min(vUv.x, 1.0 - vUv.x))) * 0.35); }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

export function makeLake(geo, LAKE, sunDir) {
  WATER.setTod(0, sunDir); const mat = waterMaterial({ center: LAKE.c, r: LAKE.r });
  const mesh = new THREE.Mesh(geo, mat); mesh.rotation.x = -Math.PI / 2; mesh.position.y = -0.4; mesh.userData.keep = true; mesh.userData.noCull = true;
  return { mesh, tick: WATER.tick, setTod: WATER.setTod, setDim: WATER.setDim };
}
