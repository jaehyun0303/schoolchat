// 디톡 레이서 R — 화면 효과: 속도 흐림·빛 번짐, 바람 줄기, 타이어 연기, 불꽃, 배기 불, 바퀴 자국
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;

// ----- 마지막에 화면 전체에 입히는 효과 (고화질일 때만) -----
export function post(THREE, gl, soft) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: rt.texture }, blur: { value: 0 }, vig: { value: 0.3 }, hit: { value: 0 }, c: { value: new THREE.Vector2(0.5, 0.5) }, asp: { value: 1 }, time: { value: 0 }, bl: { value: 0.11 }, lo: { value: new THREE.Vector3(1, 1, 1) }, hi: { value: new THREE.Vector3(1, 1, 1) }, sat: { value: 1.1 }, con: { value: 1 }, sunP: { value: new THREE.Vector3(0, 0, 0) }, sunC: { value: new THREE.Color(1, 1, 1) }, ana: { value: 0 } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;uniform sampler2D t;uniform float blur,vig,hit,asp,time,sat,con,bl,ana;uniform vec2 c;uniform vec3 lo,hi,sunP,sunC;
float n(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 q3(vec2 p,float l){return clamp(textureLod(t,p,l).rgb-.9,0.,2.);}
void main(){vec2 d=u-c;float r=length(d*vec2(asp,1.));float k=blur*smoothstep(.16,.85,r);vec3 s=vec3(0.);float j=n(gl_FragCoord.xy+time)*.9;
for(int i=0;i<9;i++)s+=min(texture2D(t,u-d*k*(float(i)+j*.6)/9.).rgb,vec3(4.));s/=9.;
vec3 b=vec3(0.);for(int i=0;i<4;i++){float l=3.+float(i);vec2 e=exp2(l)*.75/vec2(textureSize(t,0));${soft ? 'e*=1.15;vec2 f=e*1.5;b+=(q3(u+e,l)+q3(u-e,l)+q3(u+vec2(e.x,-e.y),l)+q3(u+vec2(-e.x,e.y),l)+q3(u+vec2(f.x,0.),l)+q3(u-vec2(f.x,0.),l)+q3(u+vec2(0.,f.y),l)+q3(u-vec2(0.,f.y),l))*.105+q3(u,l)*.16;}' : 'b+=(q3(u+e,l)+q3(u-e,l)+q3(u+vec2(e.x,-e.y),l)+q3(u+vec2(-e.x,e.y),l))*.25;}'}
${soft ? '/* 영화 카메라처럼 밝은 빛이 옆으로 길게 번져요 */if(ana>.01){vec3 a=vec3(0.);for(int i=0;i<12;i++){float o=(float(i)+j)*.021,w=exp(-float(i)*.27);a+=w*(clamp(textureLod(t,u+vec2(o,0.),3.).rgb-1.5,0.,2.5)+clamp(textureLod(t,u-vec2(o,0.),3.).rgb-1.5,0.,2.5));}s+=dot(a,vec3(.33))*vec3(.45,.72,1.25)*ana*.075+a*ana*.03;}' : ''}s+=b*bl;
if(sunP.z>.001){vec2 e=(sunP.xy-u)/14.;float gr=0.,w=1.;vec2 p=u+e*j;for(int i=0;i<14;i++){vec3 q=textureLod(t,clamp(p,.002,.998),2.).rgb;gr+=w*smoothstep(.75,1.9,dot(q,vec3(.3,.59,.11)));w*=.93;p+=e;}s+=sunC*gr/14.*sunP.z*(.35+.65*exp(-2.2*length((sunP.xy-u)*vec2(asp,1.))));}
float g=dot(s,vec3(.3,.59,.11));s=mix(vec3(g),s,sat);s*=mix(lo,hi,smoothstep(.04,.85,g));s=max(vec3(0.),(s-.18)*con+.18);g=dot(s,vec3(.3,.59,.11));s*=1.-vig*smoothstep(.35,1.05,r);s=mix(s,vec3(g)*vec3(1.2,.55,.5),hit*.35*smoothstep(.3,1.,r));
gl_FragColor=vec4(s,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(), cam = new THREE.Camera(), v = new THREE.Vector2(); q.frustumCulled = false; sc.add(q);
  const sp = new THREE.Vector3(), sd = new THREE.Vector3();
  return { u: m.uniforms,
    // 장소마다 영화 색감이 달라요. 해가 화면에 들어오면 빛줄기가 퍼져요
    look(world) { const g = world.grade || {}, u = m.uniforms; u.lo.value.set(...(g.lo || [1, 1, 1])); u.hi.value.set(...(g.hi || [1, 1, 1])); u.sat.value = g.sat || 1.1; u.con.value = g.con || 1; u.bl.value = g.bloom || 0.16; u.sunC.value.set(world.K.sun); this.sun = world.sunDir; this.god = world.K.god == null ? 0.42 : world.K.god; },
    render(scene, camera) { if (this.sun && this.god) { camera.updateMatrixWorld(); camera.getWorldDirection(sd); const f = sd.dot(this.sun); sp.copy(camera.position).addScaledVector(this.sun, 900).project(camera); m.uniforms.sunP.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5, this.god * clamp((f - 0.15) * 2.2, 0, 1)); } else m.uniforms.sunP.value.z = 0; gl.getDrawingBufferSize(v); if (rt.width !== v.x || rt.height !== v.y) rt.setSize(v.x, v.y); m.uniforms.asp.value = v.x / v.y; m.uniforms.time.value = (m.uniforms.time.value + 1.7) % 100; gl.setRenderTarget(rt); gl.render(scene, camera); gl.setRenderTarget(null); gl.render(sc, cam); }, dispose() { rt.dispose(); m.dispose(); q.geometry.dispose(); } };
}

// ----- 알갱이 (연기·먼지·불꽃·배기 불) -----
export function particles(THREE, scene, low, tint) {
  const N = low ? 140 : 460, pos = new Float32Array(N * 3).fill(-9999), col = new Float32Array(N * 4), size = new Float32Array(N), P = [];
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * 34, q = x.createRadialGradient(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 0, 64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 26); q.addColorStop(0, 'rgba(255,255,255,.2)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 128, 128); }
  const map = new THREE.CanvasTexture(c), mk = (add) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('col', new THREE.BufferAttribute(col, 4)); g.setAttribute('size', new THREE.BufferAttribute(size, 1)); return g; }, g = mk();
  const m = new THREE.ShaderMaterial({ uniforms: { t: { value: map }, h: { value: 600 }, tint: { value: new THREE.Color(tint) } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute vec4 col;attribute float size;varying vec4 v;uniform float h;void main(){v=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=min(420.,size*h/max(.3,-p.z));gl_Position=projectionMatrix*p;vec4 q=projectionMatrix*vec4(p.xy,min(-.1,p.z+size*.75),1.);gl_Position.z=q.z/q.w*gl_Position.w;}', // 길에 파묻혀 네모나게 잘리지 않게 깊이만 앞으로
    fragmentShader: 'varying vec4 v;uniform sampler2D t;uniform vec3 tint;void main(){float a=texture2D(t,gl_PointCoord).a;bool hot=v.a<0.;float o=abs(v.a)*a;if(v.a>.55){float q=length(gl_PointCoord-.5)*2.;o=(v.a-.55)*2.4*smoothstep(1.,.55,q);}if(hot){float q=length(gl_PointCoord-.5)*2.;o=abs(v.a)*pow(max(0.,1.-q),1.5);gl_FragColor=vec4(v.rgb*o*3.,0.);}else gl_FragColor=vec4(v.rgb*tint*o,o);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 8; scene.add(pts); let n = 0;
  const put = (o) => { const i = n++ % N; P[i] = { ...o, t: 0 }; pos.set(o.p, i * 3); };
  return {
    put, smoke: (p, v, k = 1) => put({ kind: 0, p, v: [v[0] * 0.18 + (Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 0.9, v[1] * 0.18 + (Math.random() - 0.5) * 1.4], life: 0.9 + Math.random() * 0.8, s0: 0.5, s1: 3.4, a: 0.15 * k, c: [0.62, 0.63, 0.66] }),
    dust: (p, v) => put({ kind: 0, p, v: [v[0] * 0.12, 0.8, v[1] * 0.12], life: 0.8, s0: 0.3, s1: 2.2, a: 0.16, c: [0.45, 0.39, 0.3] }),
    // 바퀴가 튀기는 것: 눈가루 · 모래 · 물보라 · 꽃잎. 고운 가루는 뿌옇게 퍼지고 알갱이는 포물선으로 떨어져요
    kick: (p, v, k, what) => { const Z = { snow: [[0.95, 0.97, 1.02], 0.34, 3.3, 3], canyon: [[0.86, 0.58, 0.36], 0.17, 3.2, 1], city: [[0.42, 0.4, 0.5], 0.13, 2.8, 1], spring: [[1, 0.72, 0.82], 0, 0, 1], river: [[0.95, 0.95, 0.93], 0.26, 2.7, 0] }[what]; if (!Z) return; const j = () => Math.random() - 0.5;
      if (Z[1]) put({ kind: 0, p: [p[0] + j() * 0.3, p[1], p[2] + j() * 0.3], v: [v[0] * 0.34 + j() * 2.4, 0.5 + Math.random() * 1.2 * k, v[1] * 0.34 + j() * 2.4], life: 0.5 + Math.random() * 0.75, s0: 0.35, s1: Z[2] * (0.6 + 0.6 * k), a: Z[1] * k * (low ? 0.3 : 1), c: low && what === 'snow' ? [0.8, 0.84, 0.92] : Z[0] });
      for (let i = 0; i < Z[3]; i++) put({ kind: 3, p: [p[0] + j() * 0.3, p[1] - 0.08, p[2] + j() * 0.3], v: [v[0] * (0.45 + Math.random() * 0.3) + j() * 3.4, 1.2 + Math.random() * 3.2 * k, v[1] * (0.45 + Math.random() * 0.3) + j() * 3.4], life: 0.4 + Math.random() * 0.45, s0: (what === 'city' ? 0.012 : 0.03) + Math.random() ** 2 * (what === 'city' ? 0.018 : 0.08), s1: 0.03, a: 0.9, c: Z[0] }); },
    spark: (p, v) => put({ kind: 1, p, v: [v[0] * (0.5 + Math.random() * 0.4) + (Math.random() - 0.5) * 7, 1 + Math.random() * 4.5, v[1] * (0.5 + Math.random() * 0.4) + (Math.random() - 0.5) * 7], life: 0.35 + Math.random() * 0.4, s0: 0.13, s1: 0.04, a: -1, c: [1, 0.62, 0.2] }),
    flame: (p, v) => { for (let i = 0; i < 4; i++) put({ kind: 2, p: [p[0] - v[0] * 0.004 * i, p[1], p[2] - v[1] * 0.004 * i], v: [v[0] * (0.95 - i * 0.03), 0.1, v[1] * (0.95 - i * 0.03)], life: 0.07 + i * 0.015, s0: 0.34 - i * 0.05, s1: 0.1, a: -0.9, c: i ? [1, 0.42, 0.1] : [0.5, 0.7, 1] }); },
    tick(dt, h) { m.uniforms.h.value = h; for (let i = 0; i < N; i++) { const o = P[i]; if (!o) continue; o.t += dt; if (o.t >= o.life) { P[i] = null; pos[i * 3 + 1] = -9999; continue; } const f = o.t / o.life; if (o.kind === 1 || o.kind === 3) o.v[1] -= (o.kind === 3 ? 9 : 14) * dt; else if (!o.kind) { o.v[0] *= 1 - dt * 1.6; o.v[2] *= 1 - dt * 1.6; } for (let q = 0; q < 3; q++) pos[i * 3 + q] += o.v[q] * dt; size[i] = lerp(o.s0, o.s1, o.kind ? f : Math.sqrt(f)); col.set([...o.c, o.kind === 3 ? 0.56 + 0.4 * (1 - f) : o.a * (o.kind ? 1 - f * f : Math.min(1, f * 8) * (1 - f))], i * 4); } for (const k of ['position', 'col', 'size']) g.attributes[k].needsUpdate = true; }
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
export function skids(THREE, scene, snow) {
  const HW = snow ? 0.15 : 0.115, RGB = snow ? [0.2, 0.25, 0.38] : [0.012, 0.012, 0.014], AL = snow ? 0.42 : 0.62;
  const MAX = 1800, pos = new Float32Array(MAX * 12), col = new Float32Array(MAX * 16), idx = []; for (let i = 0; i < MAX; i++) { const a = i * 4; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
  const last = {}; let n = 0;
  return (k, x, y, z, h, a) => { if (a <= 0.04) { last[k] = null; return; } const p = last[k]; if (p && Math.hypot(p.x - x, p.z - z) < 0.22) return; const lx = Math.cos(h) * HW, lz = -Math.sin(h) * HW, q = [x - lx, y + 0.035, z - lz, x + lx, y + 0.035, z + lz]; if (p && Math.hypot(p.x - x, p.z - z) < 4) { const i = n++ % MAX; pos.set(p.q, i * 12); pos.set(q, i * 12 + 6); for (let e = 0; e < 4; e++) col.set([...RGB, (e < 2 ? p.a : a) * AL], i * 16 + e * 4); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; } last[k] = { x, z, q, a }; };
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
  const wt = G(0, out), wf = F('bandpass', 1100, 0.5, wt); noise(wf, 0.9); const hit = (v, f = 400, len = 0.35) => { const s = ctx.createBufferSource(), g = G(0, out), t = ctx.currentTime; s.buffer = nb; s.connect(F('lowpass', f, 0.7, g)); g.gain.setValueAtTime(Math.min(0.9, v), t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.start(t, Math.random()); s.stop(t + len + 0.05); };
  return { ctx, hit, pop: () => { hit(0.55, 900, 0.09); setTimeout(() => ctx.state === 'running' && hit(0.4, 700, 0.08), 70); },
    tick(o) { const t = ctx.currentTime, set = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k), r = o.rpm / 7800; for (const q of os) set(q.frequency, (o.rpm * cyl / 120) / 4, 0.02); set(lp.frequency, 260 + r * 1500 + o.thr * (900 + r * 2600), 0.05); set(eg.gain, (0.13 + o.thr * 0.17 + r * 0.06) * (o.cut ? 0.45 : 1), 0.03); set(ibp.frequency, 400 + r * 1500); set(ig.gain, o.thr * r * 0.13); set(b1.frequency, 820 + o.spd * 5); set(sq.gain, o.skid * 0.5); set(wg.gain, clamp(o.spd / 65, 0, 1) ** 2 * 0.55, 0.1); set(rg.gain, clamp(o.spd / 50, 0, 1) * 0.5 + o.curb * 0.9, 0.04); set(wt.gain, (o.water || 0) * 0.34, 0.08); set(wf.frequency, 700 + (o.water || 0) * 900, 0.1); set(tw.frequency, 2200 + r * 5200, 0.1); set(tg.gain, car.id === 'volt' ? o.thr * r * r * 0.014 : 0, 0.1); } };
}

// ----- 공기 중에 날리는 것: 눈송이 · 꽃잎 · 모래 · 보슬비. 카메라를 둘러싼 상자 안에서 끝없이 되풀이돼요 -----
export function weather(THREE, scene, kind, low) {
  if (kind === 'city') { // 비: 떨어지는 방향과 달리는 속도에 맞춰 기울어지는 가는 줄
    const n = low ? 260 : 900, p = new Float32Array(n * 6), e = new Float32Array(n * 2), q = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()], w = Math.random(); p.set(a, i * 6); p.set(a, i * 6 + 3); e[i * 2 + 1] = 1; q[i * 2] = q[i * 2 + 1] = w; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1)); g.setAttribute('q', new THREE.BufferAttribute(q, 1)); const last = new THREE.Vector3(), vel = new THREE.Vector3(); let on = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tm: { value: 0 }, cp: { value: new THREE.Vector3() }, vl: { value: vel } }, vertexShader: 'attribute float e,q;varying float a;uniform float tm;uniform vec3 cp,vl;void main(){vec3 bx=vec3(20.,12.,26.),f=vec3(.9,-13.-5.*q,.3),w=position*bx+f*tm;w=mod(w-cp+bx*.5,bx)-bx*.5+cp;w.y+=2.;w-=(f-vl*.55)*e*.034;vec4 k=viewMatrix*vec4(w,1.);a=(.35+.65*q)*(1.-.8*e)*smoothstep(1.,3.,-k.z)*smoothstep(13.,8.,-k.z);gl_Position=projectionMatrix*k;}', fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(vec3(.74,.70,.82)*a*.5,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    const o = new THREE.LineSegments(g, m); o.frustumCulled = false; o.renderOrder = 7; scene.add(o); return (dt, cam) => { m.uniforms.tm.value = (m.uniforms.tm.value + dt) % 600; if (on && dt > 0) { last.subVectors(cam.position, last).divideScalar(dt); if (last.length() < 120) vel.lerp(last, 0.3); } on = 1; last.copy(cam.position); m.uniforms.cp.value.copy(cam.position); };
  }
  const W = { dusk: { n: 150, s: 0.11, c: 0xe0762c, a: 0.95, f: 0.9, w: 1.7, box: [26, 10, 34], petal: 1 }, day: { n: 130, s: 0.035, c: 0xfffbe0, a: 0.7, f: 0.12, w: 0.9, box: [22, 7, 28] }, snow: { n: 620, s: 0.05, c: 0xffffff, a: 0.85, f: 1.3, w: 1.1, box: [26, 12, 34] }, spring: { n: 330, s: 0.1, c: 0xffb9d0, a: 0.95, f: 0.8, w: 1.9, box: [24, 10, 32], petal: 1 }, river: { n: 90, s: 0.1, c: 0xffb48a, a: 0.95, f: 0.8, w: 1.6, box: [26, 10, 34], petal: 1 }, canyon: { n: 200, s: 0.035, c: 0xf0c08a, a: 0.5, f: 0.1, w: 5, box: [30, 7, 36] } }[kind]; if (!W) return () => {};
  const n = low ? Math.round(W.n * 0.4) : W.n, p = new Float32Array(n * 3), q = new Float32Array(n); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = Math.random(); q[i] = Math.random(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('q', new THREE.BufferAttribute(q, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tm: { value: 0 }, cp: { value: new THREE.Vector3() }, bx: { value: new THREE.Vector3(...W.box) }, h: { value: 600 }, c: { value: new THREE.Color(W.c) } },
    vertexShader: `attribute float q;varying float vq,va;uniform float tm,h;uniform vec3 cp,bx;void main(){vq=q;vec3 w=position*bx;w.y-=tm*${W.f.toFixed(2)}*(.7+.6*q);w.x+=tm*${W.w.toFixed(2)}*(.6+.6*q)+sin(tm*1.7+q*40.)*.5;w.z+=cos(tm*1.3+q*31.)*.5;w=mod(w-cp+bx*.5,bx)-bx*.5+cp;w.y+=bx.y*.22;vec4 e=viewMatrix*vec4(w,1.);float d=-e.z;va=smoothstep(.6,2.2,d)*smoothstep(bx.z*.5,bx.z*.3,d);gl_PointSize=clamp(${W.s.toFixed(3)}*(.6+.9*q)*h/max(.4,d)${W.rain ? '*9.' : ''},1.2,${W.rain ? '60.' : '40.'});gl_Position=projectionMatrix*e;}`,
    fragmentShader: `varying float vq,va;uniform vec3 c;uniform float tm;void main(){vec2 p=gl_PointCoord*2.-1.;float a;${W.petal ? 'float r=tm*(1.+vq*2.)+vq*40.;p=mat2(cos(r),-sin(r),sin(r),cos(r))*p;p.y/=.35+.45*abs(sin(r*1.3));a=1.-smoothstep(.6,.8,length(p));' : W.rain ? 'a=(1.-smoothstep(.0,.07,abs(p.x)))*(1.-p.y*p.y);' : 'a=1.-smoothstep(.2,1.,length(p));'}a*=va*${W.a.toFixed(2)};if(a<.01)discard;gl_FragColor=vec4(c*(.85+.3*vq),a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 7; scene.add(o); return (dt, cam, h) => { m.uniforms.tm.value += dt; m.uniforms.cp.value.copy(cam.position); m.uniforms.h.value = h; };
}

// ----- 밤길 바닥에 번지는 빨간 뒷등 빛 -----
export function tailGlow(THREE, body, K) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: new THREE.Color(0.16, 0.006, 0.012), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 })); m.position.set(0, 0.05, K.zr - 1.2); m.renderOrder = 2; body.add(m); return m;
}

// ----- 헤드라이트 빛줄기: 먼지와 눈가루에 빛이 걸려 보이는 원뿔 + 길을 비추는 진짜 조명 -----
export function beams(THREE, body, K, low, k) {
  if (!k) return; const x = K.wide[K.wide.length - 1][1] * 0.8, L = 13, g = new THREE.CylinderGeometry(0.09, 1.9, L, 22, 1, true).translate(0, -L / 2, 0).rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: 2, uniforms: { k: { value: k } }, vertexShader: 'varying float z;varying vec3 n,v;void main(){z=position.z;n=normalize(normalMatrix*normal);vec4 e=modelViewMatrix*vec4(position,1.);v=normalize(-e.xyz);gl_Position=projectionMatrix*e;}', fragmentShader: `varying float z;varying vec3 n,v;uniform float k;void main(){float f=1.-z/${L.toFixed(1)};float a=pow(abs(dot(normalize(n),v)),1.6)*f*f*.16*k;gl_FragColor=vec4(vec3(1.,.93,.78)*a,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  for (const s of [1, -1]) { const o = new THREE.Mesh(g, m); o.position.set(s * x, 0.6, K.zf - 0.05); o.rotation.x = 0.045; o.renderOrder = 6; body.add(o); }
  if (!low) { const l = new THREE.SpotLight(0xffeccc, 70 * k, 60, 0.46, 0.75, 1.35); l.position.set(0, 0.95, K.zf - 0.3); l.target.position.set(0, 0.1, K.zf + 16); body.add(l, l.target); }
}
