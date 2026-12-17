// Multiplayer client: connects to the park server, shows every other visitor as a jointed character with a
// name tag (walking, flying or sitting on a ride), and carries a small text chat.
import * as THREE from 'three';
import { createAvatar } from '../world/avatar.js';
import { SERVER } from './config.js';

const COLORS = [0xc8352b, 0x2e7dd1, 0x2f9e5b, 0xe0a021, 0x8e44ad, 0xe86a9a, 0x16a3a3, 0xe8622a, 0x5a6b7c, 0xf2f2f2];

function nameTag(name) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
  g.font = '600 46px system-ui, sans-serif'; const w = Math.min(492, g.measureText(name).width + 44);
  g.fillStyle = 'rgba(16,22,36,.78)'; g.beginPath(); g.roundRect(256 - w / 2, 14, w, 68, 34); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 256, 50, 470);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true })); s.scale.set(2.2, 0.41, 1); s.position.y = 2.15; s.renderOrder = 5; return s;
}

function bubble(text) { // speech bubble over a visitor's head for a few seconds
  const c = document.createElement('canvas'); c.width = 768; c.height = 128; const g = c.getContext('2d');
  g.font = '500 40px system-ui, sans-serif'; let t = text; while (g.measureText(t).width > 700 && t.length > 4) t = t.slice(0, -2); if (t !== text) t += '…';
  const w = g.measureText(t).width + 56; g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.roundRect(384 - w / 2, 10, w, 84, 30); g.fill();
  g.beginPath(); g.moveTo(366, 92); g.lineTo(384, 122); g.lineTo(402, 92); g.fill();
  g.fillStyle = '#141a28'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 384, 53);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true })); s.scale.set(3.6, 0.6, 1); s.position.y = 2.7; s.renderOrder = 6; return s;
}

export function createNet({ scene, people, onWelcome, onChat, onStatus, onCode, onKey }) {
  const pad = { x: 0, y: 0, dx: 0, dy: 0, run: false, t: -1e9, on: false }; // input from a paired phone controller
  const others = new Map(); // id -> { av, n, tgt, yaw, speed, mode, ride }
  let character = 0, timer;
  let ws = null, myId = 0, name = 'Guest', color = COLORS[0], sendT = 0, retry = 0, wanted = true, joinWanted = false, last = '', total = 0;
  const url = (() => {
    const q = new URLSearchParams(location.search).get('server'); if (q) return q;
    if (SERVER) return SERVER;
    if (import.meta.env.DEV) return `ws://${location.hostname}:8188`;
    if (location.protocol === 'http:' || location.protocol === 'https:') return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
    return location.protocol==='file:' ? 'ws://127.0.0.1:8188' : '';
  })();
  const status = () => onStatus?.({ online: !!myId, connected: !!ws && ws.readyState === 1, count: myId ? others.size + 1 : total, names: myId ? [name, ...[...others.values()].map((o) => o.n)] : [] });
  const drop = (id) => { const o = others.get(id); if (!o) return; scene.remove(o.av.root); o.tag.material.map.dispose(); o.tag.material.dispose(); others.delete(id); };
  const add = (id, n, c, p, ride, model=0) => {
    drop(id); const av = people?.player(model) ?? createAvatar(c); av.dye?.(c); const tag = nameTag(n); av.root.add(tag); av.root.userData.keep = true; scene.add(av.root);
    const o = { av, tag, n, tgt: new THREE.Vector3(p?.[0] ?? 0, p?.[1] ?? 0, p?.[2] ?? 150), yaw: p?.[3] ?? 0, speed: 0, mode: p?.[5] ?? 0, ride: ride || '' };
    av.root.position.copy(o.tgt); av.root.rotation.y = o.yaw; others.set(id, o);
  };
  function connect() {
    if (!url || !wanted || ws) return;
    clearTimeout(timer);
    try { ws = new WebSocket(url); } catch { return; }
    ws.onopen = () => { retry = 0; if (joinWanted) ws.send(JSON.stringify({ t: 'hi', n: name, c: color, model:character })); };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'w') { myId = m.id; onWelcome?.(m.ps.length); last=''; sendT=0; for (const p of m.ps) add(p.id, p.n, p.c, p.p, p.ride, p.model); status(); onChat?.('', others.size ? `You joined. ${others.size} other ${others.size === 1 ? 'visitor is' : 'visitors are'} in the park.` : 'You joined. You are the first one here: share the link to meet friends.'); }
      else if (m.t === 'j') { add(m.id, m.n, m.c, null, null, m.model); status(); onChat?.('', `${m.n} entered the park`); }
      else if (m.t === 'l') { const o = others.get(m.id); if (o) onChat?.('', `${o.n} left the park`); drop(m.id); status(); }
      else if (m.t === 's') { for (const a of m.ps) { const o = others.get(a[0]); if (!o) continue; o.tgt.set(a[1], a[2], a[3]); o.yaw = a[4]; o.speed = a[5]; o.mode = a[6]; o.ride = a[7]; } }
      else if (m.t === 'c') { onChat?.(m.n, m.m, m.id === myId); const o = others.get(m.id); if (o) { if (o.say) { o.av.root.remove(o.say); o.say.material.map.dispose(); o.say.material.dispose(); } o.say = bubble(m.m); o.sayT = 6; o.av.root.add(o.say); } }
      else if (m.t === 'n') { total = m.n; status(); }
      else if (m.t === 'code') onCode?.(m.code);
      else if (m.t === 'padon') { pad.on = true; onChat?.('', 'Phone controller connected'); onCode?.(null); }
      else if (m.t === 'in') { pad.x = m.x; pad.y = m.y; pad.dx += m.dx; pad.dy += m.dy; pad.run = m.run; pad.t = performance.now(); for (const [c, d] of m.k || []) onKey?.(c, d); }
      else if (m.t === 'full') { wanted = false; onChat?.('', 'The park server is full right now.'); }
    };
    ws.onclose = () => { const was = !!myId; myId = 0; for (const id of [...others.keys()]) drop(id); status(); ws = null; if (was) onChat?.('', 'Connection lost, reconnecting…'); if (wanted) timer = setTimeout(connect, Math.min(15000, 1000 * 2 ** Math.min(retry++,5))); };
    ws.onerror = () => {};
  }
  connect(); // connect straight away so the start screen can show how many people are in the park
  return {
    others, colors: COLORS, pad,
    host() { if (ws && myId) ws.send(JSON.stringify({ t: 'host' })); return !!(ws && myId); },
    get online() { return !!myId; },
    join(n, c, model=0) { character=model; name = n || 'Guest'; color = c ?? COLORS[Math.floor(Math.random() * COLORS.length)]; wanted = true; joinWanted = true; if (!ws) connect(); else if (ws.readyState === 1 && !myId) ws.send(JSON.stringify({ t: 'hi', n: name, c: color, model:character })); },
    chat(text) { if (ws?.readyState===1 && myId && text.trim()) ws.send(JSON.stringify({ t: 'c', m: text.slice(0, 120) })); return !!(ws && myId); },
    // me: { x, y, z, yaw, speed, mode (0 walk, 1 ride, 2 fly), ride }
    update(dt, t, me) {
      sendT -= dt;
      if (ws?.readyState === 1 && myId && sendT <= 0) {
        sendT = 0.1; const msg = JSON.stringify({ t: 'p', p: [me.x, me.y, me.z, me.yaw, me.speed, me.mode].map((v) => Math.round(v * 100) / 100), ride: me.ride });
        if (msg !== last) { last = msg; ws.send(msg); }
      }
      const k = Math.min(1, dt * 9);
      for (const o of others.values()) {
        const r = o.av.root; const far = r.position.distanceToSquared(o.tgt) > 60 * 60;
        if (far) r.position.copy(o.tgt); else r.position.lerp(o.tgt, k);
        let dA = o.yaw - r.rotation.y; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); r.rotation.y += dA * k;
        // on a ride the character sits in the car; walking uses the normal gait; flying hovers with legs tucked
        o.av.update(dt, t, o.mode === 0 ? o.speed : 0, o.mode !== 0, false);
        if (!o.av.dye) o.av.root.children[0].position.y = o.mode === 1 ? -0.55 : 0;
        r.visible = me.mode === 1 ? o.mode === 1 && me.ride === o.ride : o.mode !== 1;
        if (o.say && (o.sayT -= dt) <= 0) { r.remove(o.say); o.say.material.map.dispose(); o.say.material.dispose(); o.say = null; } else if (o.say) o.say.material.opacity = Math.min(1, o.sayT);
      }
    },
  };
}
