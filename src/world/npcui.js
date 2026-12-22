// Talking to guests and the visitor's journal: who they are, what they are doing and why, and the stories met so far.
import { regionAt } from './rustMap.js';
import { clockText } from './minds.js';

const NEEDS = [['hunger', 'Hungry'], ['wc', 'Needs the toilet'], ['tired', 'Tired'], ['bored', 'Wants a ride']];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function createNpcUi({ mapped, minds, stories, $, toast, mobile, show }) {
  let who = null, conv = null, answered = new Set(), tick = 0, offer = null;
  const box = $('talk'), hint = $('talkHint'), U = { open: false };
  const actions = () => (conv?.opts ?? []).filter((_, i) => !answered.has(i));
  function facts() { const g = who.g, f = box.querySelector('.npcf'); f.replaceChildren();
    const row = (k, v) => { const d = el('div', 'row2'); d.append(el('span', 'k', k), el('span', 'v', v)); f.append(d); };
    const act = g.talkAct ?? g.act; const here = mapped && regionAt(who.px, who.pz).en; row('Now', here && !g.story ? `out for a walk in ${here}` : minds.doing(g)); if (act?.why && !(mapped && !g.story)) row('Because', act.why); const plan = minds.plan(g); if (plan.length) row('Later', plan.map(([h, t]) => `${clockText(Math.round(h * 4) / 4)} ${t}`).join(' · ')); if (g.log.length) row('So far', g.log.slice(0, 2).map((l) => l[1]).join('; '));
    const n = el('div', 'needs'); for (const [k, t] of NEEDS) { const d = el('div'), b = el('i'); b.style.width = `${Math.round(g.need[k] * 100)}%`; const bar = el('span', 'bar'); bar.append(b); d.append(el('span', '', t), bar); n.append(d); } f.append(n); }
  function paint(line) { box.querySelector('.line').textContent = line; const o = box.querySelector('.opts'); o.replaceChildren(); actions().forEach((a, i) => { const b = el('button'); b.append(el('kbd', '', String(i + 1)), el('span', '', a[0])); b.onclick = () => U.choose(i); o.append(b); }); const bye = el('button', 'bye'); bye.append(el('kbd', '', 'Q'), el('span', '', 'Goodbye')); bye.onclick = () => U.close(); o.append(bye); facts(); }
  U.talk = (a, at) => {
    who = a; const g = a.g; g.talkAct = g.act; minds.talk(g, at); conv = stories.converse(a); answered = new Set(); U.open = true; hint.classList.add('hidden'); box.classList.remove('hidden'); document.body.classList.add('talking'); if (document.pointerLockElement) document.exitPointerLock();
    box.querySelector('.name').textContent = a.name; const rest = g.who.filter((b) => b !== a).map((b) => b.name); box.querySelector('.sub').textContent = `${a.age} · from ${g.town}${rest.length ? ` · here with ${rest.join(' and ')}` : ' · here alone'}`;
    box.querySelector('.story').textContent = conv.story ? `Story: ${conv.story.title}` : ''; paint(conv.line); if (conv.fresh) toast(`New story<br><span style="font-size:.6em">${conv.story.title}</span>`); };
  U.choose = (i) => { const a = actions()[i]; if (!a || !U.open) return; answered.add(conv.opts.indexOf(a)); const g = who.g, re = a[1](); if (!g.talk && g.act) { paint(re); conv.opts = []; paint(re); return; } paint(re); };
  U.close = () => { if (!U.open) return; U.open = false; if (who.g.talk) minds.hangUp(who.g); who.g.talkAct = null; box.classList.add('hidden'); document.body.classList.remove('talking'); who = conv = null; };
  U.key = () => { if (U.open) { U.close(); return true; } if (!offer) return false; if (offer.prop) { stories.pickUp(offer.prop); offer = null; hint.classList.add('hidden'); } else U.talk(offer.a, U.at); return true; };
  U.update = (dt, pos, can) => { U.at = pos; if (U.open) { const d = who.px === undefined ? 99 : Math.hypot(who.px - pos.x, who.pz - pos.z); if (d > 5 || !can) U.close(); else if ((tick -= dt) < 0) { tick = 0.5; facts(); } return; }
    if ((tick -= dt) > 0) return; tick = 0.15; const p = can && !mapped ? stories.prop(pos.x, pos.z) : null, a = can && !p ? (mapped || minds).near(pos.x, pos.z) : null, was = offer; offer = p ? { prop: p } : a ? { a } : null;
    if (!offer) { hint.classList.add('hidden'); return; } if (was?.a === offer.a && was?.prop === offer.prop && !hint.classList.contains('hidden')) return;
    if (a) minds.names(a.g); const t = p ? 'Pick up the teddy' : `Talk to ${a.name}`; hint.replaceChildren(...(mobile ? [] : [el('kbd', '', 'Q')]), el('span', '', ` ${t}`)); hint.onclick = () => U.key(); hint.classList.remove('hidden'); };
  /* the journal: the day so far, and each story in the order it happened */
  U.journal = () => { const b = $('journalBody'); b.replaceChildren(); const top = el('p', 'when', `${clockText(minds.hour)} · ${minds.count()} guests in the park · day ${minds.day}`); b.append(top);
    const prog = el('div', 'prog2'); for (const [h, t] of [[9, 'Gates open'], [14, 'Knights’ tournament'], [19, 'Sunset'], [21, 'Fireworks over the lake'], [22, 'Closing']]) { const d = el('div', minds.hour >= h ? 'past' : ''); d.append(el('b', '', clockText(h)), el('span', '', ` ${t}`)); prog.append(d); } b.append(prog);
    const met = stories.list.filter((s) => stories.found.has(s.id)), heard = stories.list.filter((s) => s.hint && !stories.found.has(s.id));
    b.append(el('h3', '', `Stories (${met.length} of ${stories.list.length + stories.pending.length})`)); if (!met.length && !heard.length) b.append(el('p', '', 'None yet. Talk to people. Those with a yellow speech bubble have something on their mind, and everyone else has heard something.'));
    for (const s of met) { const d = el('div', 'tale'); d.append(el('h4', '', s.title)); for (const [h, t] of s.diary) { const l = el('div'); l.append(el('b', '', clockText(h)), el('span', '', ` ${t}`)); d.append(l); } if (!s.diary.length) d.append(el('div', '', `You have met ${s.names.filter(Boolean).join(' and ')}.`)); b.append(d); }
    for (const s of heard) { const d = el('div', 'tale'); d.append(el('h4', '', 'A rumour'), el('div', '', `“${s.rumour}”`)); b.append(d); }
    show('journal'); };
  stories.onChange = (s, text) => toast(`${s.title}<br><span style="font-size:.6em">${text.replace(/[<>&]/g, '')}</span>`);
  return U; }
