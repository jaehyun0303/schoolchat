// 디톡 일레븐: 선수 몸 불러오기, 유니폼, 동작
import * as THREE from '/vendor/three/build/three.module.js';
const B = { hips: 0, spine: 1, chest: 2, head: 3, uaL: 4, faL: 5, thL: 6, snL: 7, ftL: 8, uaR: 9, faR: 10, thR: 11, snR: 12, ftR: 13 };
const cache = {};
async function bin(name) {
  return cache[name] || (cache[name] = (async () => {
    const r = await fetch('/fc/' + name + '.bin'); if (!r.ok) throw new Error('선수 모델을 불러오지 못했어요'); const buf = await r.arrayBuffer();
    const [nv, ni, nj, np, nt] = new Uint32Array(buf, 0, 5); let o = 20; const joints = new Float32Array(buf, o, nj * 4); o += nj * 16;
    const g = new THREE.BufferGeometry(), at = (A, n, size, norm, bytes) => { const a = new A(buf, o, n); o += n * bytes; return new THREE.BufferAttribute(a, size, norm); };
    const q = at(Int16Array, np, 3, false, 2), pos = new Float32Array(nv * 3); for (let i = 0; i < nv * 3; i++) pos[i] = q.array[i] / 16000;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', at(Int8Array, nv * 4, 4, true, 1)); g.setAttribute('part', at(Uint8Array, nt, 1, false, 1));
    const sk = at(Uint8Array, nv * 4, 4, false, 1), sw = at(Uint8Array, nv * 4, 4, true, 1); if (nj) { g.setAttribute('skinIndex', sk); g.setAttribute('skinWeight', sw); }
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, ni), 1)); g.computeBoundingSphere(); return { g, joints, nj };
  })());
}
export const HAIRS = ['short', 'buzz', 'curly', 'quiff', 'long', 'bun'];
export const loadBodies = (low) => Promise.all([bin(low ? 'body_low' : 'body'), ...HAIRS.map((h) => bin('hair_' + h + (low ? '_low' : '')))]);

// 등번호·이름·앞번호를 한 장에 그려요 (한 팀에 16칸)
export function decals(team) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d'); x.textAlign = 'center'; x.fillStyle = '#fff';
  team.forEach((p, i) => { const ox = (i % 4) * 256, oy = Math.floor(i / 4) * 256; x.save(); x.beginPath(); x.rect(ox, oy, 256, 256); x.clip();
    let s = 34; x.font = `900 ${s}px "Pretendard Variable",sans-serif`; while (s > 14 && x.measureText(p.back).width > 226) x.font = `900 ${--s}px "Pretendard Variable",sans-serif`; x.fillText(p.back, ox + 128, oy + 44);
    x.font = '900 158px "Arial Black","Pretendard Variable",sans-serif'; x.save(); x.translate(ox + 128, oy + 190); x.scale(String(p.num).length > 1 ? 0.86 : 1, 1.08); x.fillText(p.num, 0, 0); x.restore(); x.restore(); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
const col = (c) => new THREE.Color(c);
const HEADV = `#include <common>
attribute float part; varying vec3 vB; varying float vPart; varying vec3 vBN;`;
const HEADF = `#include <common>
varying vec3 vB; varying float vPart; varying vec3 vBN; uniform vec3 uC[9]; uniform vec3 uC2; uniform float uPat; uniform sampler2D uDec; uniform vec2 uCell; uniform vec3 uNum; uniform float uSeed; uniform float uBeard; uniform float uBlink; uniform vec3 uEye;
float h1(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float el(vec2 p,vec2 r){return length(p/r)-1.;}
float ink(float d,float s){return smoothstep(s,-s,d);}`;
const COLF = `#include <color_fragment>
int P=int(vPart+.5); vec3 c=uC[P]; float rough=.82;
if(P==0&&vB.y>1.5){ // 얼굴
  vec2 q=vec2(abs(vB.x),vB.y); float f=smoothstep(.03,.055,vB.z);
  c*=1.-.1*smoothstep(1.6,1.56,vB.y); c=mix(c,c*vec3(1.08,.86,.82),.5*f*smoothstep(.03,.0,length(q-vec2(.045,1.655))));
  float eo=mix(1.,.12,uBlink); vec2 e=q-vec2(.0305,1.7);
  float lid=el(e-vec2(0.,.0012),vec2(.0172,.0098*eo+.0012)); c=mix(c,c*.42,ink(lid,.16)*f);
  float w=el(e,vec2(.0148,.0074*eo)); c=mix(c,vec3(.93,.92,.9),ink(w,.14)*f);
  float ir=length(e-vec2(-.001,.0003))/.0067-1.; c=mix(c,uEye,ink(ir,.18)*ink(w,.14)*f); c=mix(c,vec3(.02),ink(length(e-vec2(-.001,.0003))/.0033-1.,.25)*ink(w,.14)*f); c=mix(c,vec3(1.),ink(length(vec2(vB.x,vB.y)-vec2(vB.x>0.?.032:-.029,1.7028))/.0014-1.,.4)*ink(w,.14)*f);
  float by=1.7185+.0035*sin(uSeed*9.)*.6-max(0.,q.x-.036)*.3-max(0.,.024-q.x)*.05; float br=el(vec2(q.x-.0325,vB.y-by),vec2(.0195,.0038+.0012*fract(uSeed*7.))); c=mix(c,uC[8]*.7,ink(br,.3)*.85*f);
  float mo=el(vec2(vB.x,vB.y-1.6325-vB.x*vB.x*2.2),vec2(.023,.0058)); c=mix(c,c*vec3(.86,.55,.52),ink(mo,.25)*.75*f); c=mix(c,vec3(.16,.05,.05),ink(el(vec2(vB.x,vB.y-1.633-vB.x*vB.x*2.4),vec2(.021,.0011)),.5)*.8*f);
  c=mix(c,c*.35,ink(length(vec2(q.x-.0062,vB.y-1.6585))/.0033-1.,.5)*.7*f);
  float bd=smoothstep(1.665,1.64,vB.y)*smoothstep(1.545,1.585,vB.y)*smoothstep(-.02,.02,vB.z)*(1.-ink(el(vec2(vB.x,vB.y-1.633),vec2(.027,.01)),.3)); bd=max(bd,ink(el(vec2(vB.x,vB.y-1.6475),vec2(.028,.006)),.3)*f); c=mix(c,uC[8]*.8,bd*uBeard*(.75+.25*ns(vB.xy*900.)));
  float hl=smoothstep(1.742,1.756,vB.y+max(0.,.06-vB.z)*1.4)*step(vB.y,1.9); c=mix(c,uC[8],hl*.75*step(uBeard,9.)); rough=.6;
} else if(P==2){ // 윗옷
  float a=vB.x; float m=0.;
  if(uPat>.5&&uPat<1.5) m=smoothstep(.45,.55,abs(fract(a*7.2+.25)*2.-1.)); else if(uPat>1.5&&uPat<2.5) m=smoothstep(.45,.55,abs(fract(vB.y*6.5)*2.-1.)); else if(uPat>2.5&&uPat<3.5) m=step(.05,-a+ (vB.y-1.25)*.55)*step(-a+(vB.y-1.25)*.55,.17); else if(uPat>3.5&&uPat<4.5) m=step(0.,a); else if(uPat>4.5) m=smoothstep(1.42,1.0,vB.y);
  if(abs(a)<.235) c=mix(c,uC2,m); if(abs(a)>.235) c=mix(c,uC2,step(1.5,uPat)*0.+smoothstep(.293,.296,abs(a)));
  c*=.97+.03*sin(vB.y*900.)*sin(a*900.); c=mix(c,uC2,(1.-smoothstep(.0,.003,abs(vB.y-1.0+abs(a)*.0)-.0))*0.);
  vec2 uv=vec2(-1.); if(vBN.z<-.15&&abs(a)<.165) uv=vec2(.5-a/.33,(vB.y-1.085)/.33); else if(vBN.z>.15&&abs(a-.0)<.05) uv=vec2(.5+a/.13,(vB.y-1.205)/.13);
  if(uv.x>.03&&uv.x<.97&&uv.y>.02&&uv.y<(vBN.z>0.?.72:.97)){ float d=texture2D(uDec,uCell+vec2(uv.x,uv.y)*.25).r; c=mix(c,uNum,d);} 
  if(vBN.z>.1){ vec2 b=vec2(a-.075,vB.y-1.375); float s=max(abs(b.x)-.02+max(0.,-b.y)*.55,abs(b.y)-.024); c=mix(c,uNum,smoothstep(.002,.0,s)); c=mix(c,uC2*.6+uC[2]*.4,smoothstep(.002,.0,s+.005)); }
} else if(P==3){ float s=smoothstep(.012,.009,abs(vB.z+.0))*step(.08,abs(vB.x)); c=mix(c,uC2,s*.9); if(vBN.z>.2){ vec2 uv=vec2((vB.x-.105)/.075+.5,(vB.y-.665)/.075); if(uv.x>.03&&uv.x<.97&&uv.y>.02&&uv.y<.72) c=mix(c,uNum,texture2D(uDec,uCell+uv*.25).r);} }
else if(P==4){ c=mix(c,uC2,step(.375,vB.y)*step(vB.y,.4)); } else if(P==5){ rough=.4; float s=vB.z*1.2-vB.y; c=mix(c,vec3(1.),smoothstep(.006,.004,abs(s-.02))*step(.03,vB.y)); } else if(P==8){ c*=.78+.4*ns(vec2(vB.x*170.,vB.z*60.+vB.y*60.)); rough=.7; }
if(P==2||P==3||P==4){ rough=.88; }
diffuseColor.rgb=c;`;
// 선수 재질: 색은 사람마다 다르고, 셰이더는 하나를 같이 써요
function material(o) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8 }), U = o.U;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', HEADV).replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;if(part<.5&&position.y>1.46)vB.y+=position.y>1.528?.032:(position.y-1.46)*.47;vPart=part;vBN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', HEADF).replace('#include <color_fragment>', COLF).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
      .replace('#include <opaque_fragment>', 'float rim=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.); outgoingLight+=diffuseColor.rgb*rim*.35;\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'fcp'; return m;
}
const E = new THREE.Euler(), Q = new THREE.Quaternion(), AX = { L: new THREE.Vector3(0.7846, 0.62, 0), R: new THREE.Vector3(0.7846, -0.62, 0) };
// 자세 값: 이름마다 각도 하나
export const KEYS = ['px', 'py', 'pz', 'hx', 'hy', 'hz', 'sx', 'sy', 'sz', 'nx', 'ny', 'aLx', 'aLz', 'eL', 'aRx', 'aRz', 'eR', 'tLx', 'tLz', 'kL', 'fL', 'tRx', 'tRz', 'kR', 'fR'];
const K = Object.fromEntries(KEYS.map((k, i) => [k, i]));
export class Footballer {
  constructor(bodies, p, kit, dec, i, gk) {
    const [body, ...hs] = bodies, k = gk ? kit.gk : kit, L = p.look || {};
    this.U = { uC: { value: [col(L.skin || '#d9a27e'), col(gk ? '#e9f1f5' : L.skin || '#d9a27e'), col(k.a), col(k.s), col(k.k), col(L.boot || ['#f4f4f4', '#ff4d5e', '#22d3a6', '#ffd23f', '#1d2433'][(p.num || i) % 5]), col(k.b), col('#22252c'), col(L.hair || '#2a1c14')] }, uC2: { value: col(k.b) }, uPat: { value: gk ? 0 : kit.pat || 0 }, uDec: { value: dec }, uCell: { value: new THREE.Vector2((i % 4) / 4, 0.75 - Math.floor(i / 4) / 4) }, uNum: { value: col(k.n || '#ffffff') }, uSeed: { value: ((p.num || 1) * 0.377 + i * 0.13) % 1 }, uBeard: { value: L.beard || 0 }, uBlink: { value: 0 }, uEye: { value: col(L.eye || '#3a2617') } };
    const bones = [], J = body.joints; for (let j = 0; j < body.nj; j++) { const b = new THREE.Bone(), a = J[j * 4]; b.position.set(J[j * 4 + 1], J[j * 4 + 2], J[j * 4 + 3]); if (a >= 0) { b.position.x -= J[a * 4 + 1]; b.position.y -= J[a * 4 + 2]; b.position.z -= J[a * 4 + 3]; bones[a].add(b); } bones.push(b); }
    const mat = this.mat = material(this), mesh = this.mesh = new THREE.SkinnedMesh(body.g, mat); mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones)); mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
    const hi = HAIRS.indexOf(L.style || 'short'); if (hi >= 0) { const hm = this.hair = new THREE.Mesh(hs[hi].g, mat); hm.position.set(0, -J[14] - 0.032, -J[15]); hm.castShadow = true; hm.frustumCulled = false; bones[3].add(hm); }
    this.root = new THREE.Group(); this.root.add(mesh); const s = (L.h || 180) / 180; this.root.scale.set(s * (L.w || 1), s, s * (L.w || 1));
    this.b = bones; this.v = new Float32Array(KEYS.length); this.t = new Float32Array(KEYS.length); this.ph = i * 1.7; this.first = true;
  }
  // act: 하는 동작, at: 그 동작이 시작되고 지난 시간, sp: 빠르기(m/s), mv: 바라보는 쪽을 기준으로 움직이는 각도
  pose(dt, sp, act, at, mv = 0, x = {}) {
    const t = this.t; t.fill(0); const S = (o) => { for (const k in o) t[K[k]] = o[k]; }, sin = Math.sin, cos = Math.cos, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ez = (v) => { v = cl(v); return v * v * (3 - 2 * v); };
    let rate = 20, ground = true;
    const run = cl(sp / 7.6), wk = cl(sp / 1.2), back = cos(mv) < -0.3 ? -1 : 1, freq = sp < 0.2 ? 0 : 5.2 + sp * 1.28; this.ph += dt * freq * back; const p = this.ph, a = (0.32 + run * 0.72) * wk, side = sin(mv) * wk * 0.35;
    const leg = (q) => { const s = sin(q), c = cos(q); return [-(a * s) * (s > 0 ? 1.08 : 0.8) - run * 0.18 - 0.05 * wk, 0.16 + (0.35 + run * 1.45) * Math.max(0, c) * wk + run * 0.1 * Math.max(0, s)]; };
    const [l, kl] = leg(p), [r, kr] = leg(p + Math.PI), sw = (0.25 + run * 0.75) * wk, br = sin(performance.now() / 700 + this.U.uSeed.value * 9) * (1 - wk);
    S({ hx: run * 0.13, sx: 0.04 + run * 0.12 + br * 0.015, hy: sin(p) * 0.12 * wk, sy: -sin(p) * 0.3 * sw, nx: -run * 0.16, aLx: sin(p) * sw * 0.95 + 0.05, aRx: -sin(p) * sw * 0.95 + 0.05, aLz: -0.4 + run * 0.08, aRz: 0.4 - run * 0.08, eL: 0.25 + run * 1.15 + sin(p) * -0.25 * run, eR: 0.25 + run * 1.15 + sin(p) * 0.25 * run, tLx: l, kL: kl, tRx: r, kR: kr, tLz: 0.05 + side * sin(p), tRz: -0.05 + side * sin(p), fL: 0.12 * sin(p), fR: -0.12 * sin(p) });
    if (x.ready && sp < 3) { S({ sx: 0.3, tLx: -0.42 + t[K.tLx] * 0.5, tRx: -0.42 + t[K.tRx] * 0.5, kL: 0.65, kR: 0.65, tLz: 0.17, tRz: -0.17, aLz: 0.05, aRz: -0.05, aLx: -0.35, aRx: -0.35, eL: 0.85, eR: 0.85, nx: -0.22 }); }
    if (act === 'kick' || act === 'shot') { // 오른발로 차기
      rate = 34; const big = act === 'shot' ? 1 : 0.62, w = ez(at / 0.1), h = ez((at - 0.1) / 0.09), e = ez((at - 0.3) / 0.22), th = (0.95 * w * (1 - h) - (1.5 * h) * (1 - e)) * big; const q = 1 - e;
      S({ tRx: th, kR: (1.5 * w * (1 - h) + 0.12) * big + 0.1, tLx: -0.18 * q, kL: 0.3 * q + 0.1, sx: 0.1 + 0.28 * h * big * q, sy: (-0.5 * w * (1 - h) + 0.45 * h) * big * q, hy: 0.3 * h * big * q, aLx: -0.9 * w * big * q, aLz: 0.55 * w * big * q - 0.35, aRx: 0.7 * w * big * q, aRz: -0.15 * w + 0.35, eL: 0.5, eR: 0.6, fR: 0.5 * h * q });
    } else if (act === 'tackle') { rate = 30; const w = ez(at / 0.12) * (1 - ez((at - 0.28) / 0.2)); S({ hx: 0.2 * w, tRx: -0.95 * w, kR: 0.25, tLx: 0.35 * w, kL: 0.6 * w + 0.15, sx: 0.35 * w, aLz: 0.3 * w - 0.3, aRz: -0.3 * w + 0.3, tRz: 0.25 * w });
    } else if (act === 'slide') { rate = 26; ground = false; const w = ez(at / 0.16), u = ez((at - 0.75) / 0.35), q = w * (1 - u); S({ py: -0.7 * q, hx: -0.85 * q, hz: 0.25 * q, sx: 0.35 * q, tRx: -0.85 * q, kR: 0.08, tLx: -0.95 * q, kL: 1.9 * q, tLz: 0.5 * q, aLx: 0.9 * q, aLz: 0.35 * q, eL: 0.4, aRz: -0.8 * q + 0.3, eR: 0.5, nx: 0.35 * q });
    } else if (act === 'fall') { rate = 16; ground = false; const w = ez(at / 0.35), u = ez((at - 1.3) / 0.6), q = w * (1 - u); S({ py: -0.78 * q, hx: 1.45 * q, sx: -0.12 * q, nx: -0.4 * q, aLx: -2.1 * q, aRx: -1.8 * q, aLz: 0.3 * q, aRz: -0.3 * q, eL: 0.9, eR: 0.9, tLx: 0.05 * q, kL: 0.35 * q + 0.1, tRx: -0.45 * q, kR: 0.95 * q });
    } else if (act === 'header') { rate = 24; ground = false; const j = sin(cl(at / 0.55) * Math.PI), h = ez((at - 0.2) / 0.1); S({ py: 0.5 * j, sx: -0.35 * (1 - h) + 0.45 * h, nx: -0.3 * (1 - h) + 0.35 * h, tLx: 0.35 * j, kL: 1.1 * j, tRx: 0.15 * j, kR: 0.8 * j, aLz: 0.6 * j - 0.3, aRz: -0.6 * j + 0.3, aLx: -0.6 * j, aRx: -0.6 * j, eL: 1.1, eR: 1.1 });
    } else if (act === 'dive') { rate = 26; ground = false; const d = x.side || 1, z = cl(x.z || 0.8, 0.2, 2.3), w = ez(at / 0.2), f = cl((at - 0.32) / 0.3), u = ez((at - 1.15) / 0.5), q = w * (1 - u); const y = (z > 1.7 ? 0.25 : z * 0.35 - 0.45) * (1 - f * f) - 0.76 * f * f; S({ py: y * q, hz: -d * (z > 1.7 ? 0.8 : 1.4) * q, sx: 0.06, aLx: -0.2 * q, aRx: -0.2 * q, aLz: (2.35 - 0.1 * (d < 0)) * q, aRz: -(2.35 - 0.1 * (d > 0)) * q, eL: 0.15, eR: 0.15, tLx: (d > 0 ? 0.1 : -0.7) * q, kL: (d > 0 ? 0.15 : 1.1) * q, tRx: (d < 0 ? 0.1 : -0.7) * q, kR: (d < 0 ? 0.15 : 1.1) * q, tLz: 0.12, tRz: -0.12 });
    } else if (act === 'save') { rate = 30; const w = ez(at / 0.12) * (1 - ez((at - 0.55) / 0.3)); S({ aLx: -1.5 * w, aRx: -1.5 * w, aLz: -0.45 * w, aRz: 0.45 * w, eL: 0.5, eR: 0.5, tLx: -0.4 * w, tRx: -0.4 * w, kL: 0.7 * w, kR: 0.7 * w, sx: 0.25 * w });
    } else if (act === 'hold') { S({ aLx: -0.75, aRx: -0.75, aLz: -0.62, aRz: 0.62, eL: 1.25, eR: 1.25 });
    } else if (act === 'throw') { rate = 24; const h = ez((at - 0.02) / 0.14), q = 1 - ez((at - 0.4) / 0.3); S({ aLx: (-2.9 * (1 - h) - 1.4 * h) * q, aRx: (-2.9 * (1 - h) - 1.4 * h) * q, aLz: -0.45, aRz: 0.45, eL: 0.9 * (1 - h) + 0.2, eR: 0.9 * (1 - h) + 0.2, sx: -0.25 * (1 - h) + 0.3 * h * q });
    } else if (act === 'throwin') { S({ aLx: -2.95, aRx: -2.95, aLz: -0.45, aRz: 0.45, eL: 1, eR: 1, sx: -0.15 });
    } else if (act === 'fist') { rate = 14; const c = (at * 1.5) % 1, j = sin(c * Math.PI); S({ py: sp < 1 ? 0.28 * j : 0, aRx: -2.7 - 0.25 * j, aRz: 0.15, eR: 0.5 + 0.5 * (1 - j), aLz: -0.2, eL: 1.4, sx: -0.1, nx: -0.2, kL: 0.25 + 0.6 * j * (sp < 1), kR: 0.25 + 0.6 * j * (sp < 1) }); ground = sp >= 1;
    } else if (act === 'wings') { rate = 12; S({ aLx: -0.1, aRx: -0.1, aLz: 1.0 + 0.12 * sin(at * 5), aRz: -1.0 - 0.12 * sin(at * 5 + 1), eL: 0.12, eR: 0.12, sx: -0.12, nx: -0.25, hz: 0.14 * sin(at * 2.4) });
    } else if (act === 'knee') { rate = 14; ground = false; const w = ez(at / 0.35); S({ py: -0.47 * w, hx: -0.12 * w, sx: -0.24 * w, tLx: -0.12 * w, tRx: -0.12 * w, kL: 1.75 * w, kR: 1.75 * w, tLz: 0.14, tRz: -0.14, fL: 0.7 * w, fR: 0.7 * w, aLx: -0.5 * w, aRx: -0.5 * w, aLz: 1.15 * w, aRz: -1.15 * w, eL: 0.35, eR: 0.35, nx: -0.35 * w });
    } else if (act === 'sad') { S({ aLx: -2.35, aRx: -2.35, aLz: -0.75, aRz: 0.75, eL: 2.05, eR: 2.05, sx: 0.12, nx: 0.3 });
    } else if (act === 'pose') { S({ aLx: 0.28, aRx: 0.28, aLz: -0.5, aRz: 0.5, eL: 0.3, eR: 0.3, tLz: 0.1, tRz: -0.1, sx: -0.05, nx: -0.03 }); }
    if (x.look != null) t[K.ny] = cl(x.look, -1.1, 1.1) * 0.8;
    const v = this.v, f = this.first ? 1 : 1 - Math.exp(-dt * rate); this.first = false; for (let i = 0; i < v.length; i++) v[i] += (t[i] - v[i]) * f;
    const g = (k) => v[K[k]], b = this.b, set = (i, ex, ey, ez2) => b[i].quaternion.setFromEuler(E.set(ex, ey, ez2, 'XYZ'));
    set(0, g('hx'), g('hy'), g('hz')); set(1, g('sx') * 0.5, g('sy') * 0.5, g('sz')); set(2, g('sx') * 0.5, g('sy') * 0.5, 0); set(3, g('nx'), g('ny'), 0); set(4, g('aLx'), 0, g('aLz')); set(9, g('aRx'), 0, g('aRz')); b[5].quaternion.setFromAxisAngle(AX.L, -g('eL')); b[10].quaternion.setFromAxisAngle(AX.R, -g('eR'));
    set(6, g('tLx'), 0, g('tLz')); set(11, g('tRx'), 0, g('tRz')); set(7, g('kL'), 0, 0); set(12, g('kR'), 0, 0); set(8, g('fL'), 0, 0); set(13, g('fR'), 0, 0);
    // 발이 땅에 닿게 골반 높이를 맞춰요 (빨리 달릴 때는 살짝 떠요)
    let y = 0.95 + g('py'); if (ground) { const L = (a1, k1) => 0.42 * cos(a1 + g('hx')) + 0.415 * cos(a1 + k1 + g('hx')), m = Math.max(L(g('tLx'), g('kL')), L(g('tRx'), g('kR'))); y = 0.115 + m + run * 0.035 * Math.abs(cos(p)); }
    b[0].position.set(g('px'), y, g('pz')); const bt = (performance.now() / 1000 + this.U.uSeed.value * 7) % 3.7; this.U.uBlink.value = bt < 0.13 ? 1 : 0;
  }
  dispose() { this.mat.dispose(); this.mesh.skeleton.dispose(); }
}
export { THREE };
