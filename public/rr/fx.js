// 디톡 레이서 R — 화면 효과: 속도 흐림·빛 번짐, 바람 줄기, 타이어 연기, 불꽃, 배기 불, 바퀴 자국
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;

// ----- 마지막에 화면 전체에 입히는 효과 (고화질일 때만) -----
export function post(THREE, gl) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: rt.texture }, blur: { value: 0 }, vig: { value: 0.3 }, hit: { value: 0 }, c: { value: new THREE.Vector2(0.5, 0.5) }, asp: { value: 1 }, time: { value: 0 } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;uniform sampler2D t;uniform float blur,vig,hit,asp,time;uniform vec2 c;
float n(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 q3(vec2 p,float l){return clamp(textureLod(t,p,l).rgb-.9,0.,2.);}
void main(){vec2 d=u-c;float r=length(d*vec2(asp,1.));float k=blur*smoothstep(.16,.85,r);vec3 s=vec3(0.);float j=n(gl_FragCoord.xy+time)*.9;
for(int i=0;i<9;i++)s+=min(texture2D(t,u-d*k*(float(i)+j*.6)/9.).rgb,vec3(4.));s/=9.;
vec3 b=vec3(0.);for(int i=0;i<4;i++){float l=3.+float(i);vec2 e=exp2(l)*.75/vec2(textureSize(t,0));b+=(q3(u+e,l)+q3(u-e,l)+q3(u+vec2(e.x,-e.y),l)+q3(u+vec2(-e.x,e.y),l))*.25;}
s+=b*.11;float g=dot(s,vec3(.3,.59,.11));s=mix(vec3(g),s,1.1);s*=1.-vig*smoothstep(.35,1.05,r);s=mix(s,vec3(g)*vec3(1.2,.55,.5),hit*.35*smoothstep(.3,1.,r));
gl_FragColor=vec4(s,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(), cam = new THREE.Camera(), v = new THREE.Vector2(); q.frustumCulled = false; sc.add(q);
  return { u: m.uniforms, render(scene, camera) { gl.getDrawingBufferSize(v); if (rt.width !== v.x || rt.height !== v.y) rt.setSize(v.x, v.y); m.uniforms.asp.value = v.x / v.y; m.uniforms.time.value = (m.uniforms.time.value + 1.7) % 100; gl.setRenderTarget(rt); gl.render(scene, camera); gl.setRenderTarget(null); gl.render(sc, cam); }, dispose() { rt.dispose(); m.dispose(); q.geometry.dispose(); } };
}

// ----- 알갱이 (연기·먼지·불꽃·배기 불) -----
export function particles(THREE, scene, low, tint) {
  const N = low ? 110 : 320, pos = new Float32Array(N * 3).fill(-9999), col = new Float32Array(N * 4), size = new Float32Array(N), P = [];
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * 34, q = x.createRadialGradient(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 0, 64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 26); q.addColorStop(0, 'rgba(255,255,255,.2)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 128, 128); }
  const map = new THREE.CanvasTexture(c), mk = (add) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('col', new THREE.BufferAttribute(col, 4)); g.setAttribute('size', new THREE.BufferAttribute(size, 1)); return g; }, g = mk();
  const m = new THREE.ShaderMaterial({ uniforms: { t: { value: map }, h: { value: 600 }, tint: { value: new THREE.Color(tint) } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute vec4 col;attribute float size;varying vec4 v;uniform float h;void main(){v=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=min(420.,size*h/max(.3,-p.z));gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec4 v;uniform sampler2D t;uniform vec3 tint;void main(){float a=texture2D(t,gl_PointCoord).a;bool hot=v.a<0.;float o=abs(v.a)*a;if(hot){float q=length(gl_PointCoord-.5)*2.;o=abs(v.a)*pow(max(0.,1.-q),1.5);gl_FragColor=vec4(v.rgb*o*3.,0.);}else gl_FragColor=vec4(v.rgb*tint*o,o);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 8; scene.add(pts); let n = 0;
  const put = (o) => { const i = n++ % N; P[i] = { ...o, t: 0 }; pos.set(o.p, i * 3); };
  return {
    smoke: (p, v, k = 1) => put({ kind: 0, p, v: [v[0] * 0.18 + (Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 0.9, v[1] * 0.18 + (Math.random() - 0.5) * 1.4], life: 0.9 + Math.random() * 0.8, s0: 0.5, s1: 3.4, a: 0.15 * k, c: [0.62, 0.63, 0.66] }),
    dust: (p, v) => put({ kind: 0, p, v: [v[0] * 0.12, 0.8, v[1] * 0.12], life: 0.8, s0: 0.3, s1: 2.2, a: 0.16, c: [0.45, 0.39, 0.3] }),
    spark: (p, v) => put({ kind: 1, p, v: [v[0] * (0.5 + Math.random() * 0.4) + (Math.random() - 0.5) * 7, 1 + Math.random() * 4.5, v[1] * (0.5 + Math.random() * 0.4) + (Math.random() - 0.5) * 7], life: 0.35 + Math.random() * 0.4, s0: 0.13, s1: 0.04, a: -1, c: [1, 0.62, 0.2] }),
    flame: (p, v) => { for (let i = 0; i < 4; i++) put({ kind: 2, p: [p[0] - v[0] * 0.004 * i, p[1], p[2] - v[1] * 0.004 * i], v: [v[0] * (0.95 - i * 0.03), 0.1, v[1] * (0.95 - i * 0.03)], life: 0.07 + i * 0.015, s0: 0.34 - i * 0.05, s1: 0.1, a: -0.9, c: i ? [1, 0.42, 0.1] : [0.5, 0.7, 1] }); },
    tick(dt, h) { m.uniforms.h.value = h; for (let i = 0; i < N; i++) { const o = P[i]; if (!o) continue; o.t += dt; if (o.t >= o.life) { P[i] = null; pos[i * 3 + 1] = -9999; continue; } const f = o.t / o.life; if (o.kind === 1) o.v[1] -= 14 * dt; else if (!o.kind) { o.v[0] *= 1 - dt * 1.6; o.v[2] *= 1 - dt * 1.6; } for (let q = 0; q < 3; q++) pos[i * 3 + q] += o.v[q] * dt; size[i] = lerp(o.s0, o.s1, o.kind ? f : Math.sqrt(f)); col.set([...o.c, o.a * (o.kind ? 1 - f * f : Math.min(1, f * 8) * (1 - f))], i * 4); } for (const k of ['position', 'col', 'size']) g.attributes[k].needsUpdate = true; }
  };
}

// ----- 바람 줄기: 카메라 옆을 스쳐 가는 가느다란 선 -----
export function wind(THREE, scene, low) {
  const N = low ? 26 : 60, pos = new Float32Array(N * 6), col = new Float32Array(N * 8), S = [], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); l.frustumCulled = false; l.renderOrder = 9; scene.add(l);
  const born = (o, z) => { const a = Math.random() * Math.PI * 1.15 - 0.24, r = 2.6 + Math.random() * 4.5; return Object.assign(o, { x: Math.cos(a) * r * 1.35, y: Math.sin(a) * r * 0.8 + 0.5, z, k: 0.4 + Math.random() * 0.6 }); }; for (let i = 0; i < N; i++) S.push(born({}, Math.random() * 45));
  const v = new THREE.Vector3(), u = new THREE.Vector3(), f = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), rt = new THREE.Vector3();
  return (dt, cam, dir, spd) => { const a = clamp((spd - 24) / 34, 0, 1); l.visible = a > 0.02; if (!l.visible) return; f.set(...dir).normalize(); rt.crossVectors(f, up).normalize(); u.crossVectors(rt, f); S.forEach((o, i) => { o.z -= spd * dt * 1.15; if (o.z < -2) born(o, 32 + Math.random() * 14); for (const e of [0, 1]) { v.copy(cam.position).addScaledVector(rt, o.x).addScaledVector(u, o.y).addScaledVector(f, o.z + e * (0.6 + spd * 0.045)); pos.set([v.x, v.y, v.z], i * 6 + e * 3); } const q = a * o.k * 0.26 * clamp((40 - o.z) / 16, 0, 1); col.set([1, 1, 1, q, 1, 1, 1, 0], i * 8); }); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; };
}

// ----- 바퀴 자국 -----
export function skids(THREE, scene) {
  const MAX = 1800, pos = new Float32Array(MAX * 12), col = new Float32Array(MAX * 16), idx = []; for (let i = 0; i < MAX; i++) { const a = i * 4; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
  const last = {}; let n = 0;
  return (k, x, y, z, h, a) => { if (a <= 0.04) { last[k] = null; return; } const p = last[k]; if (p && Math.hypot(p.x - x, p.z - z) < 0.22) return; const lx = Math.cos(h) * 0.115, lz = -Math.sin(h) * 0.115, q = [x - lx, y + 0.035, z - lz, x + lx, y + 0.035, z + lz]; if (p && Math.hypot(p.x - x, p.z - z) < 4) { const i = n++ % MAX; pos.set(p.q, i * 12); pos.set(q, i * 12 + 6); for (let e = 0; e < 4; e++) col.set([0.012, 0.012, 0.014, (e < 2 ? p.a : a) * 0.62], i * 16 + e * 4); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; } last[k] = { x, z, q, a }; };
}

// ----- 소리: 엔진은 회전수 × 기통 수 ÷ 120으로 높이가 정해져요 (진짜 엔진과 같은 계산) -----
export function sound(car) {
  const cyl = { swan: 4, volt: 6, atlas: 10 }[car.id] || 4, ctx = new (window.AudioContext || window.webkitAudioContext)(), out = ctx.createGain(), comp = ctx.createDynamicsCompressor(); out.gain.value = 0.4; out.connect(comp); comp.connect(ctx.destination);
  const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }, F = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; const noise = (to, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(); return s; };
  const eg = G(0, out), lp = F('lowpass', 900, 0.8, eg), sh = ctx.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 2.6 + 0.25) - Math.tanh(0.25); } sh.curve = cv; sh.connect(lp); const body = F('peaking', 180, 1, sh); body.gain.value = 6;
  // 기통마다 터지는 세기가 조금씩 달라서 나는 '그르렁' 소리: 반의 반 음까지 섞어요
  const im = new Float32Array(33), re = new Float32Array(33); for (let i = 1; i < 33; i++) im[i] = (i % 4 === 0 ? 1 : i % 2 === 0 ? 0.42 : 0.2) / Math.pow(i / 4, 0.85) * (i < 4 ? 0.5 : 1); const wave = ctx.createPeriodicWave(re, im), os = [0, 7].map((d) => { const o = ctx.createOscillator(); o.setPeriodicWave(wave); o.detune.value = d; o.connect(G(0.42, body)); o.start(); return o; });
  const ig = G(0, out), ibp = F('bandpass', 700, 1.2, ig); noise(ibp); const sq = G(0, out), b1 = F('bandpass', 950, 7, sq), b2 = F('bandpass', 1480, 9, sq); noise(b1); noise(b2, 0.8); const wg = G(0, out), wl = F('lowpass', 420, 0.4, wg); noise(wl); const rg = G(0, out), rl = F('lowpass', 150, 1, rg); noise(rl, 0.5); const tw = ctx.createOscillator(), tg = G(0, out); tw.frequency.value = 3000; tw.connect(tg); tw.start();
  const hit = (v, f = 400, len = 0.35) => { const s = ctx.createBufferSource(), g = G(0, out), t = ctx.currentTime; s.buffer = nb; s.connect(F('lowpass', f, 0.7, g)); g.gain.setValueAtTime(Math.min(0.9, v), t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.start(t, Math.random()); s.stop(t + len + 0.05); };
  return { ctx, hit, pop: () => { hit(0.55, 900, 0.09); setTimeout(() => ctx.state === 'running' && hit(0.4, 700, 0.08), 70); },
    tick(o) { const t = ctx.currentTime, set = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k), r = o.rpm / 7800; for (const q of os) set(q.frequency, (o.rpm * cyl / 120) / 4, 0.02); set(lp.frequency, 260 + r * 1500 + o.thr * (900 + r * 2600), 0.05); set(eg.gain, (0.13 + o.thr * 0.17 + r * 0.06) * (o.cut ? 0.45 : 1), 0.03); set(ibp.frequency, 400 + r * 1500); set(ig.gain, o.thr * r * 0.13); set(b1.frequency, 820 + o.spd * 5); set(sq.gain, o.skid * 0.5); set(wg.gain, clamp(o.spd / 65, 0, 1) ** 2 * 0.55, 0.1); set(rg.gain, clamp(o.spd / 50, 0, 1) * 0.5 + o.curb * 0.9, 0.04); set(tw.frequency, 2200 + r * 5200, 0.1); set(tg.gain, car.id === 'volt' ? o.thr * r * r * 0.014 : 0, 0.1); } };
}
