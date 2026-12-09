// The phone-controller page ("?pad" or "?pad=1234"): no 3D world, just a stick, a look pad and buttons.
// It pairs with a game running on another screen (laptop on a projector/TV) through the park server.
import { SERVER } from './config.js';

const KEYS = [['E', 'KeyE', 'Ride'], ['⤒', 'Space', 'Jump', true], ['✕', 'Escape', 'Leave'], ['🎥', 'KeyC', 'Camera'], ['🕊', 'KeyV', 'Fly'], ['⤓', 'ControlLeft', 'Down', true], ['🎢', 'KeyG', 'Guide'], ['☀', 'KeyT', 'Time'], ['🌤', 'KeyX', 'Weather']];

export function runPadPage(code0) {
  document.body.innerHTML = ''; document.title = 'Park controller';
  const css = document.createElement('style'); css.textContent = `
    html,body{margin:0;height:100%;background:#101624;color:#fff;font-family:system-ui,sans-serif;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}
    #pair{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:20px;text-align:center}
    #pair input{font-size:38px;width:5.2em;text-align:center;letter-spacing:.25em;padding:10px;border-radius:14px;border:2px solid #ffd23f;background:#0b0f1a;color:#fff}
    #pair button{font-size:20px;padding:12px 28px;border-radius:999px;border:0;background:#ffd23f;font-weight:700}
    #pad{position:fixed;inset:0;display:none}
    #stickZone{position:absolute;left:0;top:0;bottom:0;width:38%} #look{position:absolute;left:38%;right:0;top:0;bottom:46%;border-left:1px solid #26304a;border-bottom:1px solid #26304a;display:flex;align-items:center;justify-content:center;color:#5b6a8c;font-size:15px}
    #base{position:absolute;width:150px;height:150px;border-radius:50%;border:2px solid #3a4770;left:50%;top:50%;transform:translate(-50%,-50%)} #knob{position:absolute;width:70px;height:70px;border-radius:50%;background:#ffd23f;left:40px;top:40px}
    #btns{position:absolute;left:38%;right:0;bottom:0;height:46%;display:grid;grid-template-columns:repeat(5,1fr);grid-auto-rows:1fr;gap:8px;padding:10px calc(10px + env(safe-area-inset-right,0px)) calc(10px + env(safe-area-inset-bottom,0px)) 10px;box-sizing:border-box}
    #btns button{border-radius:14px;border:1px solid #3a4770;background:#1a2238;color:#fff;font-size:13px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px} #btns button b{font-size:22px} #btns button.on{background:#ffd23f;color:#111}
    #st{position:absolute;left:10px;top:8px;font-size:12px;color:#9be29b}
    @media (orientation:portrait){#stickZone{width:100%;top:50%} #look{left:0;top:0;bottom:74%;border-left:0} #btns{left:0;top:26%;bottom:50%;height:auto}}`;
  document.head.appendChild(css);
  document.body.insertAdjacentHTML('beforeend', `<div id="pair"><div style="font:600 24px Georgia,serif;color:#ffd23f">Park controller</div><div>Type the code shown on the big screen<br><span style="opacity:.6;font-size:13px">(in the game: press K)</span></div><input id="code" inputmode="numeric" maxlength="4" placeholder="0000"><button id="go">Connect</button><div id="msg" style="min-height:1.4em;color:#ff9a8a"></div></div>
    <div id="pad"><div id="st"></div><div id="stickZone"><div id="base"><div id="knob"></div></div></div><div id="look">drag here to look around</div><div id="btns"></div></div>`);
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search).get('server');
  const url = q || SERVER || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
  let ws = null, ok = false, code = '', x = 0, y = 0, dx = 0, dy = 0, run = false, ev = [], lastSent = '';
  const send = () => { if (!ok) return; const m = JSON.stringify({ t: 'in', x: +x.toFixed(2), y: +y.toFixed(2), dx: Math.round(dx), dy: Math.round(dy), run, k: ev }); if (m === lastSent && !ev.length && !dx && !dy) return; lastSent = m; dx = dy = 0; ev = []; ws.send(m); };
  setInterval(send, 50);
  function connect() {
    code = $('code').value.replace(/\D/g, ''); if (code.length !== 4) { $('msg').textContent = 'The code has 4 digits.'; return; }
    $('msg').textContent = 'Connecting…';
    try { ws = new WebSocket(url); } catch { $('msg').textContent = 'No server reachable.'; return; }
    ws.onopen = () => ws.send(JSON.stringify({ t: 'pad', code }));
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'padok') { ok = true; $('pair').style.display = 'none'; $('pad').style.display = 'block'; $('st').textContent = `● connected to ${m.n}`; }
      else if (m.t === 'padno') { $('msg').textContent = 'No game with that code. Check the big screen.'; ws.close(); } };
    ws.onclose = () => { if (ok) { ok = false; $('pad').style.display = 'none'; $('pair').style.display = 'flex'; $('msg').textContent = 'Connection lost. Connect again.'; } };
    ws.onerror = () => { if (!ok) $('msg').textContent = 'No server reachable.'; };
  }
  $('go').onclick = connect; $('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') connect(); });
  if (code0 && /^\d{4}$/.test(code0)) { $('code').value = code0; connect(); }
  // walk stick
  { const z = $('stickZone'), knob = $('knob'), base = $('base'); let id = null;
    const mv = (e) => { const r = base.getBoundingClientRect(); let ax = (e.clientX - r.left - 75) / 55, ay = (e.clientY - r.top - 75) / 55; const l = Math.hypot(ax, ay); if (l > 1) { ax /= l; ay /= l; } x = ax; y = ay; knob.style.left = `${40 + ax * 45}px`; knob.style.top = `${40 + ay * 45}px`; };
    z.addEventListener('pointerdown', (e) => { id = e.pointerId; z.setPointerCapture(id); mv(e); });
    z.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e); });
    const up = (e) => { if (e.pointerId !== id) return; id = null; x = y = 0; knob.style.left = knob.style.top = '40px'; };
    z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up); }
  // look pad
  { const l = $('look'); const last = new Map();
    l.addEventListener('pointerdown', (e) => { last.set(e.pointerId, [e.clientX, e.clientY]); l.setPointerCapture(e.pointerId); });
    l.addEventListener('pointermove', (e) => { const p = last.get(e.pointerId); if (!p) return; dx += e.clientX - p[0]; dy += e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; });
    const up = (e) => last.delete(e.pointerId); l.addEventListener('pointerup', up); l.addEventListener('pointercancel', up); }
  // buttons
  { const b = $('btns');
    const mk = (icon, label) => { const el = document.createElement('button'); el.innerHTML = `<b>${icon}</b>${label}`; b.appendChild(el); return el; };
    const runB = mk('🏃', 'Run'); runB.addEventListener('pointerdown', () => { run = !run; runB.classList.toggle('on', run); });
    for (const [icon, kc, label, hold] of KEYS) { const el = mk(icon, label);
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.classList.add('on'); ev.push([kc, 1]); if (!hold) ev.push([kc, 0]); navigator.vibrate?.(12); });
      const up = () => { el.classList.remove('on'); if (hold) ev.push([kc, 0]); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up); } }
}
