// 심연의 암흑: 블랙홀 본체(abyss_boss_vfx3d.js)와 달의 칼날 11가지(moon_vfx3d.js)를 경기장에 놓고, 맞을 자리를 바닥에 미리 그려요
// 맞는 자리와 때는 popmap.js의 MOON 표 하나를 서버와 같이 써서, 그려진 곳과 진짜 맞는 곳이 늘 같아요
import { EFFECTS } from './abyss_boss_vfx3d.js';
import { MOON as FX, moonFree } from './moon_vfx3d.js';
const clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => { v = clamp(v); return v * v * (3 - 2 * v); }, R = 1.3, Y = 3;
// 예고: 가장자리 선이 먼저 나타나고, 안쪽이 다 차오르면 맞아요
const VS = 'varying vec2 p;void main(){p=vec2(position.x,-position.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const FS = `precision highp float;varying vec2 p;uniform vec4 q;uniform float kind,k,o,t;
void main(){float d,g,l=length(p);if(kind<.5){d=l-q.x;g=l/q.x;}else if(kind<1.5){float a=abs(atan(p.x,p.y));d=max(l-q.x,q.y-l);if(a>q.z)d=max(d,(a-q.z)*l);g=(l-q.y)/max(q.x-q.y,.1);}else{d=max(abs(p.x)-q.y,max(-p.y,p.y-q.x));g=p.y/q.x;}
 float in_=1.-smoothstep(-.03,.03,d),ln=1.-smoothstep(.03,.11,abs(d+.05)),gl=exp(-max(-d,0.)*2.2)*in_;float f=in_*(1.-smoothstep(k-.02,k+.01,g)),fr=in_*(1.-smoothstep(0.,.05,abs(g-k)))*step(k,.99);
 float st=.5+.5*sin((p.x+p.y)*7.-t*5.);vec3 c=mix(vec3(.62,.16,1.),vec3(1.,.16,.36),.35+.65*k);float a=in_*(.10+.05*st)+f*.22+gl*.28+ln*.85+fr*.6;c=mix(c,vec3(1.,.86,.95),clamp(ln*.45+fr*.6,0.,1.)*k);gl_FragColor=vec4(c,clamp(a,0.,.92)*o);}`;
export function abyssView(THREE, { G, h, low, say, sfx, P, Tx, Ty, Ta }) {
  const scene = G.scene, me = () => G.mp, unit = [...G.u.values()].find((o) => o.f === 'abyss'), live = [], tele = [], pool = new Map(), kids = [], hemi = []; let boss = null, t0 = 0, at = 0, dead = 0, crash = 0, over = null, lastHit = 0, dimK = 0, gone = false, low8 = 0;
  // 낮의 경기장을 달 없는 밤으로
  scene.traverse((o) => { if (o.isLight) hemi.push([o, o.intensity, o.color.clone()]); }); const night = new THREE.Color(0x8c97ff), bg = scene.background && scene.background.isColor ? scene.background.clone() : null, deep = new THREE.Color(0x05060f);
  const dark = h('div', { class: 'ab-dim', 'aria-hidden': 'true' }); G.view.append(dark);
  for (const c of unit.m.children) c.visible = false; unit.m.visible = false; unit.m.userData.gone = 1; // 진짜 모습은 이펙트로 그려요
  const base = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, uniforms: {} });
  const mk = (kind, q, box) => { const g = new THREE.PlaneGeometry(box[0], box[1]).rotateX(-Math.PI / 2); g.translate(0, 0, -box[2]); const m = base.clone(); m.uniforms = { q: { value: new THREE.Vector4(...q) }, kind: { value: kind }, k: { value: 0 }, o: { value: 0 }, t: { value: 0 } }; const s = new THREE.Mesh(g, m); s.frustumCulled = false; s.renderOrder = -3; s.position.y = 0.075; return s; };
  boss = EFFECTS.abyss_boss(THREE, { r: R, y: Y, hp: 1, appear: true, low }); scene.add(boss.object);
  // 칼날 11개를 하나씩 미리 만들어 두고 계속 다시 써요. 처음 쓸 때 멈칫하지 않아요
  const names = Object.keys(P.MOON); let warm = 0; const make = (k) => { if (pool.has(k)) return pool.get(k); const f = FX[k](THREE, { scale: P.MOON[k].s, low }); f.object.visible = false; scene.add(f.object); pool.set(k, f); return f; };
  function preload() { if (warm >= names.length) return; const f = make(names[warm++]), was = []; f.object.visible = true; f.object.traverse((o) => { was.push([o, o.visible]); o.visible = true; }); try { G.gl.compile(f.object, G.cam, scene); } catch { /* 다음에 그릴 때 만들어요 */ } for (const [o, v] of was) o.visible = v; f.object.visible = false; }
  const spot = (q, s, z) => { const g = new THREE.Group(); g.position.set(Tx(q.x), 0, Ty(q.y)); g.rotation.y = -Math.PI / 2 - Ta(q.a); let m; // 앞쪽이 -Z
    if (z.k === 'c') { const r = z.r * s; m = mk(0, [r, 0, 0, 0], [r * 2 + 0.3, r * 2 + 0.3, 0]); m.position.set(z.x * s, m.position.y, -z.f * s); } else if (z.k === 'f') { const r = z.r * s; m = mk(1, [r, (z.r0 || 0) * s, z.h, 0], [r * 2 + 0.3, r * 2 + 0.3, 0]); } else { const L = z.len * s, w = z.w * s / 2, a = z.a || 0; m = mk(2, [L, w, 0, 0], [w * 2 + 0.3, L + 0.3, L / 2]); m.rotation.y = -a; m.position.set((z.x || 0) * s * Math.cos(a) + z.f * s * Math.sin(a), m.position.y, -z.f * s * Math.cos(a) + (z.x || 0) * s * Math.sin(a)); }
    g.add(m); return [g, m]; };
  // 같은 자리를 여러 번 치면 한 번만, 이어진 길은 하나로 합쳐서 그려요
  const zones = (S) => { const l = [], by = new Map(); for (const z of S.h) { if (z.k === 'l' && z.g) { const key = z.g + (z.a || 0) + (z.x || 0), o = by.get(key); if (o) { o.end = Math.max(o.end, z.f + z.len); o.f = Math.min(o.f, z.f); o.len = o.end - o.f; o.t = Math.max(o.t, z.t); continue; } const c = { ...z, end: z.f + z.len }; by.set(key, c); l.push(c); continue; } const key = [z.k, z.f, z.x, z.r].join(); if (by.has(key)) { by.get(key).t2 = z.t; continue; } const c = { ...z }; by.set(key, c); l.push(c); } return l; };
  const near = (x, y, r = 13) => !!me() && Math.hypot(x - me().x, y - me().y) < r;
  const api = {
    cast(k, x, y, a) { const now = performance.now() / 1000, S = P.MOON[k], q = { x, y, a }, L = zones(S); for (const z of L) { const [g, m] = spot(q, S.s, z), hit = S.w + z.t; scene.add(g); tele.push({ g, m, from: now + (L.length > 5 && z.k === 'c' ? Math.max(0, hit - 1.35) : 0), hit: now + hit, end: now + S.w + (z.t2 || z.t) }); }
      live.push({ k, S, q, at: now + S.w, n: 0, on: false, hs: S.h.map((z) => z.t).sort((p, r) => p - r) }); if (!dead) boss.cast(S.w + 0.35); if (near(x, y, 18)) sfx('tick'); if (k === 'eclipse') say('🌑 월식 소용돌이! 보스에게서 멀리 도망쳐요', 2200); else if (k === 'silver_tail') say('🌙 은빛 큰꼬리! 보스 옆에 붙으면 안 맞아요', 2200); },
    hit(from, n) { const now = performance.now(); if (dead || now - lastHit < 80) return; lastHit = now; const p = boss.object.position; boss.hit(from ? { x: from.x - p.x, y: 1, z: from.z - p.z } : null, clamp(n / 3500)); },
    hp(k) { if (!dead) boss.setHp(k); },
    phase(n) { say(P.BY.abyss.ph[n].say, 2600); boss.cast(1.2); sfx('sup'); G.shake = Math.max(G.shake || 0, 0.6); },
    die() { if (dead) return; dead = performance.now(); boss.setHp(0); boss.die(); for (const q of live.splice(0)) if (q.f) { q.f.object.visible = false; q.f.busy = 0; } for (const q of tele) q.end = q.hit = Math.min(q.end, 0); say('💥 블랙홀이 무너져요!', 2200); sfx('roar'); },
    frame(now, dt, prog, left) {
      const T = now / 1000; if (!t0) t0 = at = T; if (G.fn % 3 === 0) preload(); const p = boss.object.position; if (unit.on || !low8) { if (unit.on) low8 = 1; p.set(Tx(unit.x), 0, Ty(unit.y)); }
      if (!gone && !boss.update(T - t0, dt)) { gone = true; boss.object.visible = false; }
      if (dead && !api.b && now - dead > boss.T.burst * 1000) { api.b = 1; G.shake = 1.1; sfx('boom'); setTimeout(() => sfx('boom'), 160); }
      for (let i = tele.length - 1; i >= 0; i--) { const q = tele[i], u = q.m.material.uniforms; if (T > q.end + 0.18) { q.g.removeFromParent(); q.m.geometry.dispose(); q.m.material.dispose(); tele.splice(i, 1); continue; } q.g.visible = T >= q.from; u.t.value = T % 100; u.k.value = clamp((T - q.from) / Math.max(0.1, q.hit - q.from)); u.o.value = Math.min(1, (T - q.from) * 7) * clamp(1 - (T - q.end) / 0.18); }
      let dim = 0; for (let i = live.length - 1; i >= 0; i--) { const q = live[i], a = T - q.at; if (a < 0) continue;
        if (!q.on) { q.on = true; q.f = make(q.k); if (q.f.busy) { q.f = null; live.splice(i, 1); continue; } q.f.busy = 1; const o = q.f.object; o.visible = true; o.position.set(Tx(q.q.x), 0, Ty(q.q.y)); o.rotation.y = Math.PI / 2 - Ta(q.q.a); if (near(q.q.x, q.q.y, 20)) sfx('zap', 0.7); }
        while (q.n < q.hs.length && q.hs[q.n] <= a) { q.n++; if (near(q.q.x, q.q.y, 18) && now - (api.sn || 0) > 130) { api.sn = now; sfx(q.n === q.hs.length ? 'boom' : 'hit'); } }
        const on = q.f.update(a, dt), v = near(q.q.x, q.q.y, 20) ? q.f.shake(a) : 0; if (v > 0.05) G.shake = Math.max(G.shake || 0, v * 0.42); dim = Math.max(dim, q.f.dim(a)); if (!on) { q.f.object.visible = false; q.f.busy = 0; live.splice(i, 1); } }
      const K = Math.min(1, (T - t0) / 1.2) * (dead ? 1 - 0.75 * ease((now - dead) / 1000 - boss.T.burst) : 1), hp = unit.mx ? unit.hp / unit.mx : 1, low2 = 0.27 + 0.1 * hp; for (const [o, i, c] of hemi) { o.intensity = i * (1 - (1 - low2) * K); o.color.copy(c).lerp(night, 0.7 * K); } if (bg) scene.background.copy(bg).lerp(deep, 0.8 * K);
      dimK += (dim - dimK) * Math.min(1, dt * 6); let op = dimK * 0.7;
      if (crash) { const c = (now - crash) / 1000, z = clamp(c / 3); boss.object.scale.setScalar(1 + ease(z) * 9); G.shake = Math.max(G.shake || 0, z * 0.9); op = Math.max(op, ease((c - 1.7) / 1.3)); if (c > 2.7 && !over.dataset.on) { over.dataset.on = 1; over.classList.add('on'); sfx('boom'); } }
      const s = op.toFixed(2); if (dark.dataset.o !== s) { dark.dataset.o = s; dark.style.opacity = s; } if (left <= 30 && left > 0 && !api.w && !dead) { api.w = 1; say('🕳️ 30초 뒤에 모두 삼켜져요!', 2400); sfx('roar'); }
    },
    crash(now) { if (crash || dead) return; crash = now; over = h('div', { class: 'rd-c ab-c' }, h('b', null, '모두 삼켜졌어요'), h('i', null, '시간 안에 블랙홀을 무너뜨려야 해요')); G.wrap.append(over); sfx('roar'); },
    clear() { if (over) over.remove(); },
    dispose() { for (const q of tele) { q.m.geometry.dispose(); q.m.material.dispose(); } boss.dispose(); for (const f of pool.values()) f.dispose(); moonFree(); base.dispose(); dark.remove(); }
  };
  return api;
}
