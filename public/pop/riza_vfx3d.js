// 디톡 팡팡 "리자" 스킬 이펙트 (three.js 0.170, 외부 파일 없음)
// 사용: import { EFFECTS } from './pop/riza_vfx3d.js';
//   const fx = EFFECTS.riz_grab(THREE, { len: 4.8, dist: 5, side: 1 }); scene.add(fx.object); 매 프레임 if (!fx.update(t, dt)) { scene.remove(fx.object); fx.dispose(); }
// 공통 옵션: enemy(적 팀 = 빨강 빛, 고무 팔 색은 그대로), low(디벗용 가볍게), skin {suit, band, glove, line}(스킨 색, 0xRRGGBB)
// 기준: 1 = 바닥 1칸, 원점 = 리자 발밑, +Z = 공격 방향. 조준 방향은 fx.object.rotation.y
// 팔이 늘어나는 동안 리자 모델의 그 팔은 숨긴다. side: 1 | -1 (평타마다 번갈아 넣기)
//
// 평타
//   riz_grab {len, dist, pull, side}  len = 뻗는 거리(2스타파워로 3.2~6.4), dist = 맞은 적까지 거리(빗나가면 빼기), pull = 끌어올 거리(빼면 알아서 72%)
//     fx.T = {hit, pull, release, end}. 적 위치는 fx.enemyZ(t) (리자로부터 거리) → 서버가 정한 위치와 맞출 것. fx.T.end 뒤 팔 다시 보이기
//   riz_hit {power 0~1}  맞은 적 발밑. power = (6.4 - len) / 3.2 → 짧게 뻗을수록 크다
// 궁극기
//   riz_ult {dist}  팔이 맞은 순간부터가 아니라 뻗는 순간 시작. 빗나가면 riz_grab 두 개(side 1, -1)로 대신
//     fx.T.hide 에 리자 몸 숨기기, fx.T.show 에 앞쪽 fx.exitZ 칸 위치에 다시 보이기
//     fx.hits: catch(잡힘) 1번, damage(조이기) 4번, release(풀림) 1번
//     fx.squeeze(t) 0~1 → 적 모델 scale (1 - .34s, 1 + .20s, 1 - .34s)
//     fx.head(t) → {x, y, z, b}(없으면 null) 리자 머리 위치. b = 1이면 감고 있는 중 (카메라 쪽을 보게)
// 1가젯
//   riz_sling {dist, y, height}  dist = 붙을 벽 앞면까지, y = 잡는 높이. fx.hero(t) → {z, y} 리자 위치. fx.T = {grip, launch, land}
// 2가젯
//   riz_flurry {len, w}  fx.hits 에 주먹마다 {t, x, z, last}
// 1스타파워
//   riz_gauge [반복] 리자 발밑. fx.set(0~1). 가득 차면 스스로 들썩인다 / riz_full 가득 찬 순간 한 번
// 2스타파워
//   riz_aim {len, min, max} [반복] 조준하는 동안. fx.setLen(칸)
// [반복] 이펙트는 update가 계속 true라서 끝낼 때 직접 scene.remove + dispose()
// ───────── 공통 도구 (외부 파일, 조명, 후처리 없음. 무늬는 코드로 만든 노이즈 한 장) ─────────
let _tex = null, _ref = 0;
function noiseTex(THREE) {
  _ref++;
  if (_tex) return _tex;
  let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const N = 128, d = new Uint8Array(N * N * 4);
  for (let c = 0; c < 4; c++) {
    const a = new Float32Array(N * N); let amp = 1, f = [3, 6, 4, 7][c];
    for (let o = 0; o < 3 && f <= N; o++, f *= 2, amp *= 0.55) {
      const g = Array.from({ length: f * f }, R);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = (x / N) * f, v = (y / N) * f, i = u | 0, j = v | 0; let p = u - i, q = v - j; p = p * p * (3 - 2 * p); q = q * q * (3 - 2 * q);
        const i1 = (i + 1) % f, j1 = (j + 1) % f;
        a[y * N + x] += amp * ((g[j * f + i] * (1 - p) + g[j * f + i1] * p) * (1 - q) + (g[j1 * f + i] * (1 - p) + g[j1 * f + i1] * p) * q);
      }
    }
    let mn = 9, mx = -9; for (const v of a) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
    for (let i = 0; i < N * N; i++) d[i * 4 + c] = (255 * (a[i] - mn)) / (mx - mn);
  }
  _tex = new THREE.DataTexture(d, N, N);
  _tex.wrapS = _tex.wrapT = THREE.RepeatWrapping; _tex.magFilter = _tex.minFilter = THREE.LinearFilter; _tex.needsUpdate = true;
  return _tex;
}
const freeTex = () => { if (--_ref <= 0 && _tex) { _tex.dispose(); _tex = null; _ref = 0; } };

const GL = `uniform sampler2D tN;uniform float uT,uL,uR,uP;uniform vec3 c0,c1,c2,d0,d1,d2;
float pw(float a,float b){return pow(max(a,1e-5),b);}float ez(float x){x=clamp(x,0.,1.);return 1.-pw(1.-x,3.);}float hh(float x){return fract(sin(x*127.1)*43758.5);}float gs(float x){return exp(-x*x);}
mat3 rotAx(vec3 a,float t){float c=cos(t),s=sin(t),o=1.-c;return mat3(o*a.x*a.x+c,o*a.x*a.y+a.z*s,o*a.x*a.z-a.y*s,o*a.x*a.y-a.z*s,o*a.y*a.y+c,o*a.y*a.z+a.x*s,o*a.x*a.z+a.y*s,o*a.y*a.z-a.x*s,o*a.z*a.z+c);}
`;
const FR = `vec3 ac(vec3 c){return c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);}
vec3 tm(vec3 c){c=max(c,0.)*.72;float m=max(c.r,max(c.g,c.b))+1e-4;c=mix(ac(c),c/m*ac(vec3(m)),.62);return pow(clamp(c,0.,1.),vec3(.4545));}
void put(vec3 c,float a,float o){a=clamp(a,0.,1.);gl_FragColor=vec4(tm(c)*a,a*o);}
vec3 shade(vec3 n,vec3 v,vec3 b,float gl,float sp){n=normalize(n);v=normalize(v);if(dot(n,v)<0.)n=-n;vec3 L=normalize((viewMatrix*vec4(.4,.8,.35,0.)).xyz),U=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;float d=max(dot(n,L)*.8+.2,0.),h=dot(n,U)*.5+.5,f=pw(1.-max(dot(n,v),0.),3.);
 float s=pw(max(dot(normalize(L+v),n),0.),gl);return b*(vec3(.30,.27,.36)*(1.-h)+vec3(.55,.62,.75)*h+vec3(1.25,1.12,.95)*d)+vec3(1.,.96,.9)*s*sp+b*f*.8+vec3(.10)*f;}
`;
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
// 색 묶음 [짙은 색, 중간 색, 뜨거운 색] (선형 HDR)
const C = {
  violet: [[0.1, 0.015, 0.36], [0.78, 0.2, 1.95], [1.75, 0.95, 2.6]], ember: [[0.42, 0.045, 0], [2.3, 0.52, 0.06], [2.8, 1.5, 0.45]],
  lime: [[0.02, 0.17, 0.02], [0.36, 1.35, 0.16], [1.25, 2.4, 0.55]], cyan: [[0.01, 0.07, 0.38], [0.08, 0.72, 1.95], [0.8, 1.9, 2.7]],
  gold: [[0.4, 0.12, 0], [2.2, 0.92, 0.12], [2.8, 1.95, 0.65]], teal: [[0, 0.14, 0.15], [0.08, 1.3, 1.1], [0.85, 2.4, 2.1]], rose: [[0.36, 0.01, 0.06], [2.1, 0.22, 0.42], [2.7, 1.0, 1.1]],
};
const tint = (c, e) => { if (!e) return c; const l = Math.max(...c); return [l * 1.15, l * l * 0.075, l * l * 0.05].map((v, i) => c[i] * 0.12 + v * 0.88); };

function kit(THREE, opt, def, A, B = A) {
  const o = { ...def, ...Object.fromEntries(Object.entries(opt || {}).filter(([, v]) => v !== undefined)) };
  const group = new THREE.Group(), tex = noiseTex(THREE), v3 = (c) => ({ value: new THREE.Vector3(...tint(c, o.enemy)) });
  const sh = { tN: { value: tex }, uT: { value: 0 }, uL: { value: o.life || 1 }, uP: { value: 0 }, uR: { value: o.r || 1 } };
  const geos = [], mats = [], meshes = []; let dead = false;
  const K = {
    THREE, o, group, rnd: rng(def.seed || 7), low: !!o.low, base: (c) => tint(c, o.enemy),
    n: (a, b) => (o.low ? b ?? Math.ceil(a * 0.5) : a),
    mat(vs, fs, { u = {}, a = A, b = B, solid, side = THREE.DoubleSide } = {}) {
      const m = new THREE.ShaderMaterial({
        uniforms: { ...sh, c0: v3(a[0]), c1: v3(a[1]), c2: v3(a[2]), d0: v3(b[0]), d1: v3(b[1]), d2: v3(b[2]), ...u }, vertexShader: GL + vs, fragmentShader: GL + FR + fs, side, toneMapped: false,
        ...(solid ? {} : { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }),
      });
      mats.push(m); return m;
    },
    add(geo, mat, inst, order = 0) {
      geos.push(geo); let m;
      if (inst) {
        const cnt = Object.values(inst)[0].length / 4, I = new THREE.Matrix4();
        for (const k in inst) geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(inst[k]), 4));
        m = new THREE.InstancedMesh(geo, mat, cnt); for (let i = 0; i < cnt; i++) m.setMatrixAt(i, I);
      } else m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false; m.renderOrder = order; meshes.push(m); group.add(m); return m;
    },
    end(loop, api = {}) {
      return {
        object: group,
        update(t) { sh.uT.value = t; sh.uP.value = loop ? 0 : Math.min(1, Math.max(0, t / o.life)); const ok = loop || t < o.life; group.visible = ok; return ok; },
        dispose() { if (dead) return; dead = true; for (const m of meshes) if (m.isInstancedMesh) m.dispose(); geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); freeTex(); group.clear(); group.removeFromParent(); },
        ...api,
      };
    },
  };
  return K;
}
function grid(THREE, nx, ny, sheets = 1) {
  const p = [], ix = [];
  for (let s = 0; s < sheets; s++) { const b = p.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) p.push(i / nx, j / ny, s); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = b + j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
}
/* 불, 연기, 빛, 번쩍임, 불똥을 한 번의 그리기로. 항목: { k 종류, p 위치, d 이동, s 크기[처음,끝], t 시작, l 길이, b 두 번째 색 }
   종류: fire 불→연기, smoke 연기, glow 은은한 빛, star 번쩍임, spark 불똥, flame 연기 없는 불 */
const KIND = { fire: 0, smoke: 1, glow: 2, star: 3, spark: 4, flame: 5 };
function bills(K, list, { loop = 0, push = 0.6, g = 3, a, b, smoke = [0.17, 0.15, 0.2], order = 10, up = 0 } = {}) {
  const A = [], B = [], D = [];
  for (const e of list) { const s = Array.isArray(e.s) ? e.s : [e.s, e.s]; A.push(...e.p, s[0]); B.push(...(e.d || [0, 0, 0]), e.t || 0); D.push(e.l, s[1], K.rnd(), KIND[e.k] + (e.b ? 10 : 0)); }
  const m = K.mat(`attribute vec4 iA,iB,iC;uniform float uLoop,uPush,uG;varying vec2 q;varying float vK,vS,vA,vM;void main(){vA=step(9.5,iC.w);vM=iC.w-10.*vA;vS=iC.z;float t=uLoop>.5?mod(uT+iB.w,iC.x):uT-iB.w,k=t/iC.x;vK=k;q=position.xy;if(k<0.||k>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
 float e=1.-pw(1.-k,2.6),s=mix(iA.w,iC.y,e);bool sp=vM>3.5&&vM<4.5;vec3 p=iA.xyz+iB.xyz*e;if(sp)p.y-=uG*t*t;p.y=max(p.y,.05);vec4 c=modelViewMatrix*vec4(p,1.);
 if(sp){vec3 v=iB.xyz*2.6*pw(1.-k,1.6)/iC.x;v.y-=2.*uG*t;vec2 d=(modelViewMatrix*vec4(v,0.)).xy;float l=length(d)+1e-4;d/=l;c.xy+=d*q.x*s*(1.4+min(l*.32,7.))+vec2(-d.y,d.x)*q.y*s*(1.-k*.5);c.z+=.1;}
 else{float a=vM>1.5&&vM<3.5?vS*.7:vS*6.28+k*(vS-.5)*1.6;vec2 f=vM>4.5?vec2(.72,1.25):vec2(1.);if(vM>4.5)a=(vS-.5)*.5;f*=q*s;c.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*f;c.z+=s*uPush;}gl_Position=projectionMatrix*c;}`,
  `uniform vec3 uSm;varying vec2 q;varying float vK,vS,vA,vM;void main(){vec3 a0=mix(c0,d0,vA),a1=mix(c1,d1,vA),a2=mix(c2,d2,vA);float r=length(q),k=vK,io=smoothstep(0.,.07,k);
 if(vM<1.5||vM>4.5){if(r>1.)discard;vec2 o=vec2(vS*3.1,vS*7.7);float n=texture2D(tN,q*.24+o+vec2(0.,-uT*.25)).r,m=texture2D(tN,q*.5+o.yx+vec2(0.,-uT*.5)).a;float d=smoothstep(1.,.12,r+(n-.5)*.95+(m-.5)*.42);float er=vM>4.5?k*.9:smoothstep(.35,1.,k);float body=d*smoothstep(er*1.05-.05,er*1.05+.3,n*.62+m*.5);
  float h=vM<.5?d*(1.3-k*2.1)+(m-.5)*.5:vM>4.5?d*(1.15-k*.75):0.;h=clamp(h,0.,1.25);float n2=texture2D(tN,(q+vec2(-.16,.2))*.24+o+vec2(0.,-uT*.25)).r;float li=clamp(.62+(n-n2)*3.2+q.y*.25,.15,1.5);vec3 sm=uSm*li+a1*.05*(1.-k);
  vec3 f=a0*h*1.3+a1*h*h*1.05+a2*pw(h,4.)*.85;float w=smoothstep(.06,.5,h);float al=body*io*(vM>.5&&vM<1.5?.62*(1.-k*.55):1.)*(1.-smoothstep(.86,1.,k));put(mix(sm,f,w),al*(vM>4.5?w:1.),mix(1.,.62,w));}
 else if(vM<2.5){float f=(1.-smoothstep(.0,1.,r));put(a1*(.6+f)+a2*f*f*.5,f*f*io*(1.-k)*.8,.12);}
 else if(vM<3.5){float f=pw(1.-k,1.5),an=atan(q.y,q.x),ry=texture2D(tN,vec2(an*.4775,vS)).a,e=max(1.-r,0.);float st=exp(-abs(q.y)*38.)*pw(1.-abs(q.x),2.)+exp(-abs(q.x)*48.)*pw(1.-abs(q.y)*1.3,2.);float c=exp(-r*r*26.),g=exp(-r*r*6.)*e,y=pw(ry,3.5)*e*e*1.6;float i=c*1.6+st+g*.7+y;put(a1*(.8+g)+a2*(c*1.5+st),i*f,.25);}
 else{float x=abs(q.x),y=abs(q.y);float c=exp(-y*y*26.)*(1.-x*x),g=exp(-y*y*5.)*(1.-y)*(1.-x);float f=(1.-pw(k,2.))*(.75+.25*sin(uT*50.+vS*60.));put(a1*1.1+a2*c*1.2,(c+g*.4)*f,.35);}}`,
  { a, b, u: { uLoop: { value: loop }, uPush: { value: push }, uG: { value: g }, uSm: { value: new K.THREE.Vector3(...smoke) } } });
  return K.add(new K.THREE.PlaneGeometry(2, 2), m, { iA: A, iB: B, iC: D }, order);
}
const pol = (a, d, y = 0) => [Math.cos(a) * d, y, Math.sin(a) * d];
// 폭발 한 벌: 번쩍임 → 불덩이 → 연기, 불똥. 옆으로는 r 안에 머문다
function boom(K, r, L, { n = 16, core = 8, sparks = 34, y = 0.25, b = 0.3, t0 = 0, hi = 1 } = {}) {
  const X = [], R = K.rnd;
  X.push({ k: 'glow', p: [0, r * 0.25, 0], s: [r * 0.7, r * 1.05], t: t0, l: L * 0.6 });
  n = K.n(n); core = K.n(core); sparks = K.n(sparks);
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + R() * 0.4, s = r * (0.2 + 0.1 * R()), d = (r * 0.98 - s * 0.9) * (0.78 + 0.22 * R()); X.push({ k: 'fire', p: pol(a, r * 0.12, y * r), d: pol(a, d - r * 0.12, r * 0.12 * R()), s: [s * 0.5, s], t: t0 + L * (0.04 + 0.05 * R()), l: L * (0.62 + 0.3 * R()), b: R() < b }); }
  for (let i = 0; i < core; i++) { const a = i * 2.4, s = r * (0.3 + 0.12 * R()); X.push({ k: 'fire', p: pol(a, r * 0.1, y * r), d: pol(a, r * 0.3 * R(), r * (0.18 + 0.42 * R()) * hi), s: [s * 0.45, s], t: t0 + L * 0.03 * R(), l: L * (0.68 + 0.26 * R()), b: R() < b * 0.7 }); }
  X.push({ k: 'star', p: [0, r * 0.25, 0], s: [r * 0.6, r * 1.1], t: t0, l: L * 0.36 });
  for (let i = 0; i < sparks; i++) { const a = R() * 6.283, d = r * (0.45 + 0.5 * R()); X.push({ k: 'spark', p: [0, y * r, 0], d: pol(a, d, r * (0.25 + 0.75 * R()) * hi), s: r * (0.012 + 0.01 * R()), t: t0 + L * 0.05 * R(), l: L * (0.5 + 0.45 * R()), b: R() < b }); }
  return X;
}
// 물결치며 퍼지는 충격파. 바깥 끝은 r
function ring(K, r, { t0 = 0, life, h = 0.4, w = 1, y = 0.04, a, order = 3, seg = 56, from = 0.15 } = {}) {
  const m = K.mat(`uniform float q0,ql,uH,uW,uY,uRR,uF;varying float vK,vA,vQ;void main(){float q=clamp((uT-q0)/ql,0.,1.);vQ=q;vA=position.x;vK=position.y;float a=vA*6.28318,k=vK*3.,R=uRR*mix(uF,1.,ez(q));float w=min(uW*(.5+.5*q),R);float n=texture2D(tN,vec2(vA*3.,.3+q*.4)).a;float hh_=k<.5?0.:k<1.5?uH*(1.-q)*(.4+1.1*n):k<2.5?uH*.25*(1.-q)*n:0.;float r=R-w*(k<.5?0.:k<1.5?.1:k<2.5?.45:1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*r,uY+hh_,sin(a)*r,1.);}`,
  `varying float vK,vA,vQ;void main(){if(vQ<=0.||vQ>=1.)discard;float n=texture2D(tN,vec2(vA*4.,vK*.6-vQ*.5)).a,m=texture2D(tN,vec2(vA*9.,vK*.35-vQ)).g;float v=vK;float e=exp(-pw(abs(v-.05-(n-.5)*.08)*17.,1.4)),t=(1.-smoothstep(.05,1.,v))*pw(m*.6+n*.55,2.2);float f=pw(1.-vQ,1.15);put(c0*.6+c1*(.5+t)+c2*(e*1.2+t*t*.6),(e+t*.8)*f,.4);}`,
  { a, u: { q0: { value: t0 }, ql: { value: life }, uH: { value: h }, uW: { value: w }, uY: { value: y }, uRR: { value: r }, uF: { value: from } } });
  return K.add(grid(K.THREE, K.n(seg, 32), 3), m, null, order);
}
// 바닥 무늬. body는 q(-1..1), r, a로 col(색), al(진하기), oc(가림)를 정한다
function floor(K, sx, sz, body, { a, y = 0.025, square, order = 1 } = {}) {
  const T = K.THREE, g = square ? new T.PlaneGeometry(2, 2) : new T.CircleGeometry(1, 48); g.rotateX(-Math.PI / 2);
  const m = K.mat(`varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x*${sx.toFixed(4)},${y.toFixed(3)},position.z*${sz.toFixed(4)},1.);}`, `varying vec2 q;void main(){float r=length(q),a=atan(q.x,q.y);vec3 col=c1;float al=0.,oc=1.;${body}put(col,al,oc);}`, { a });
  return K.add(g, m, null, order);
}
const LINE = `float ln=exp(-pw(abs(r-.982)*70.,2.))+exp(-abs(r-.96)*22.)*.35*step(r,.985);`;
const SCORCH = `vec2 sq=q*1.4;float n=texture2D(tN,sq*.5+.2).r,m=texture2D(tN,sq*.8).a;float in_=smoothstep(0.,.1,uP),f=1.-smoothstep(.55,1.,uP);float s=(1.-smoothstep(.35,.95,r+(n-.5)*.5))*in_*f;float cr=1.-smoothstep(.0,.07,abs(m-.5+(n-.5)*.4));float ht=pw(1.-uP,2.2);${LINE}col=vec3(.035,.025,.045)+(c1*cr*1.2+c0)*ht*(1.-r*.7);al=max(s*.8,0.);float l=ln*in_*(1.-smoothstep(.4,.95,uP));col=mix(col,c1*1.1+c2*.35,clamp(l,0.,1.));al=max(al,l);oc=.85;`;
// 빛이 비친 듯한 파편. 항목: [x방향,z방향,거리,솟는 속도,크기,시작,길이,뜨거움]
function debris(K, geo, list, { base = [0.12, 0.1, 0.13], y = 0.3, g = 12, spin = 8, gloss = 20, spec = 0.3, a, b2, order = 4, start = 0 } = {}) {
  const A = [], B = [], D = []; for (const [x, z, d, v, s, t, l, h] of list) { A.push(x, z, d, v); B.push(s, t, l, h); D.push(K.rnd() * 2 - 1, K.rnd() * 2 - 1, K.rnd() * 2 - 1, K.rnd()); }
  const m = K.mat(`attribute vec4 iA,iB,iC;uniform float uY,uG,uS,u0;varying vec3 vN,vV,vO;varying float vH,vQ;void main(){float t=max(uT-iB.y,0.),q=clamp(t/iB.z,0.,1.);vQ=q;vH=iB.w;vO=position*.6+iC.xyz;mat3 R=rotAx(normalize(iC.xyz+.001),iC.w*6.28+t*uS*(.5+iC.w));float s=iB.x*min(1.,q*14.)*(1.-smoothstep(.78,1.,q));vec3 c=vec3(iA.x,0.,iA.y)*mix(u0,iA.z,1.-pw(1.-q,2.2));c.y=max(uY+iA.w*t-uG*t*t*.5,iB.x*.4);vN=normalMatrix*(R*normal);vec4 mv=modelViewMatrix*vec4(c+R*position*s,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
  `uniform vec3 uB,uB2;uniform float uGl,uSp;varying vec3 vN,vV,vO;varying float vH,vQ;void main(){if(vQ<=0.||vQ>=1.)discard;float n=texture2D(tN,vO.xy*.8+vO.z*.5).a;vec3 b=mix(uB,uB2,step(.5,fract(vH*7.3)))*(.7+.6*n);vec3 c=shade(vN,vV,b,uGl,uSp);float h=vH*pw(1.-vQ,1.6)*smoothstep(.35,.75,n);gl_FragColor=vec4(tm(c+c1*h*1.6+c2*h*h*.4),1.);}`,
  { solid: true, a, u: { uB: { value: new K.THREE.Vector3(...K.base(base)) }, uB2: { value: new K.THREE.Vector3(...K.base(b2 || base)) }, uY: { value: y }, uG: { value: g }, uS: { value: spin }, u0: { value: start }, uGl: { value: gloss }, uSp: { value: spec } } });
  return K.add(geo, m, { iA: A, iB: B, iC: D }, order);
}
const fling = (K, n, r, { v = 5, s = 0.12, t0 = 0, life, min = 0.4, hot = 1 } = {}) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283 + K.rnd() * 0.6, z = s * (0.5 + 0.9 * K.rnd()); return [Math.cos(a), Math.sin(a), Math.max(0, r - z) * (min + (1 - min) * K.rnd()), v * (0.45 + 0.55 * K.rnd()), z, t0 + K.rnd() * 0.03, life * (0.75 + 0.25 * K.rnd()), hot * K.rnd()]; });
const rockGeo = (T) => new T.DodecahedronGeometry(1, 0);
const leafGeo = (T) => { const g = new T.OctahedronGeometry(1, 1); g.scale(0.3, 0.05, 1); return g; };
// 카메라를 바라보는 빛 띠 (번개, 꼬리). path는 vec3 P(float u, vec4 A, float st)를 정의하는 GLSL
const JIT = `vec3 jit(float u,float id,float st,float n){float x=u*n,i=floor(x),f=fract(x);vec3 a=vec3(hh(i+st*3.1+id*17.),hh(i*1.7+st*5.3+id*11.),hh(i*2.3+st*7.7+id*5.))-.5,b=vec3(hh(i+1.+st*3.1+id*17.),hh((i+1.)*1.7+st*5.3+id*11.),hh((i+1.)*2.3+st*7.7+id*5.))-.5;return mix(a,b,f);}`;
function ribbon(K, inst, seg, path, width, { u, a, b, frag, order = 12, rate = 18 } = {}) {
  const m = K.mat(`attribute vec4 iA;varying vec2 q;varying float vI,vB;${u ? Object.entries(u).map(([k, v]) => `uniform ${v.value.isVector3 ? 'vec3' : 'float'} ${k};`).join('') : ''}${JIT}${path}
void main(){vec4 A=iA;float u=position.x,st=floor(uT*${rate.toFixed(1)}+iA.x*7.);q=vec2(u,position.y*2.-1.);vI=iA.x;vB=iA.w;vec4 p=modelViewMatrix*vec4(P(u,iA,st),1.),n=modelViewMatrix*vec4(P(u+.012,iA,st),1.);vec3 d=normalize(n.xyz-p.xyz+1e-5),s=normalize(cross(d,normalize(p.xyz))+1e-5);p.xyz+=s*q.y*(${width});gl_Position=projectionMatrix*p;}`,
  `varying vec2 q;varying float vI,vB;void main(){vec3 a1=mix(c1,d1,step(.5,vB)),a2=mix(c2,d2,step(.5,vB));float y=abs(q.y);${frag || `float c=exp(-y*y*70.),g=exp(-y*y*6.)*(1.-y);float e=smoothstep(0.,.05,q.x)*smoothstep(1.,.95,q.x)*(.72+.28*sin(uT*60.+vI*40.));put(a1*1.15+a2*c*c*.9,(c+g*.6)*e,.45);`}}`, { u, a, b });
  return K.add(grid(K.THREE, seg, 1), m, { iA: inst }, order);
}
// 플라즈마 구: 흐르는 빛줄기 + 테두리 빛
const orbGeo = (K) => new K.THREE.IcosahedronGeometry(1, K.low ? 4 : 6);
function plasma(K, r, { y = 0.9, sp = 1, a, dens = 1 } = {}) {
  return K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;vec3 p=position*${r.toFixed(4)}+vec3(0.,${y.toFixed(3)},0.);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
  `varying vec3 vN,vV,vO;void main(){vec3 n=normalize(vN);float f=max(dot(n,normalize(vV)),0.),t=uT*${sp.toFixed(2)};vec3 o=vO+n*.0;float w=texture2D(tN,o.xy*.45+t*.13).r;float a=texture2D(tN,o.xy*.62+vec2(t*.21,-t*.17)+w*.35).a,b=texture2D(tN,o.zy*.62-vec2(t*.19,t*.23)+w*.3).a;float fa=exp(-abs(a-.5)*26.)+exp(-abs(b-.5)*26.);float rim=pw(1.-f,2.2),core=pw(f,5.);
 put(c0*1.1+c1*(rim*1.1+w*.4+fa*.6)+c2*(fa*.45+core*.8+pw(rim,3.)*.3),(.72+rim*.3+fa*.4)*${dens.toFixed(2)},.85);}`, { a, side: K.THREE.FrontSide }), null, 6);
}
// 부채꼴 검기: 안쪽으로 결이 흐르고 끝이 타들어 간다. 바깥 끝 = r
function arcBlade(K, { r, w, h, span, a, lag = 0, tilt = 0.4, order = 7, dir = 1 }) {
  return K.add(grid(K.THREE, K.n(44, 24), K.n(7, 5), 2), K.mat(`varying float vU,vW,vF;void main(){float u=position.x,v=position.y*1.12-.12,s=position.z*2.-1.;vU=u;vW=v;float a=(u-.5)*${span.toFixed(4)}*${dir.toFixed(1)},tp=pw(sin(3.14159*pw(u,.8)),.75);float R=${(r * 0.975).toFixed(4)}-(v<0.?v*${(r * 0.21).toFixed(4)}:v*${w.toFixed(4)}*tp);float y=${h.toFixed(3)}+s*${(w * 0.13).toFixed(4)}*tp*sin(3.14159*max(v,0.))+(u-.5)*${tilt.toFixed(3)};vec4 m=modelViewMatrix*vec4(-sin(a)*R,y,cos(a)*R,1.);vF=s;gl_Position=projectionMatrix*m;}`,
    `varying float vU,vW,vF;void main(){float hd=ez(uP*2.)*1.1-${lag.toFixed(3)},d=hd-vU;if(d<0.)discard;float v=max(vW,0.);float n1=texture2D(tN,vec2(vU*1.1-uT*1.6,v*.9+vF*.1)).a,n2=texture2D(tN,vec2(vU*1.5-uT*.9,v*.4+.3)).r,n3=texture2D(tN,vec2(vU*.7-uT*2.6,v*1.9+n2*.12)).g;float st=smoothstep(.4,.82,n1*.6+n3*.5);
 float fd=smoothstep(.38,1.,uP),er=mix(-.35,1.25,fd)+d*.25,al=smoothstep(er,er+.18,n2*.62+(1.-v)*.42+n1*.12),rim=smoothstep(er+.26,er+.06,n2*.62+(1.-v)*.42+n1*.12)*al*step(.01,fd);float ends=smoothstep(0.,.06,vU)*smoothstep(1.,.94,vU);
 if(vW<0.){float g=exp(vW*26.);put(c1*1.2+c2*g,g*.75*al*ends,.4);return;}float e=exp(-v*24.),b=pw(1.-v,1.3),wi=smoothstep(1.,.45,v+(n1-.5)*.9);float hdg=exp(-pw(d*16.,2.));
 put(c0*(1.+b)+c1*(st*b*1.25+rim*1.2)+c2*(e*1.4+st*st*exp(-v*7.)*.8+rim*.4+hdg),(b*wi*.95+e+st*b*.4+hdg*.6)*al*ends,.82);}`, { a }), null, order);
}

// ───────── 디톡 도구 ─────────
const f3 = (v) => Number(v).toFixed(3), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const P2 = (p, d) => { p = p || d; return Array.isArray(p) ? { x: p[0], z: p[1] } : { x: p.x, z: p.z !== undefined ? p.z : p.y }; };
// 스킬 준비: 위치, 방향, 별 등급을 계산한다
function make(THREE, opt, def, A, B) {
  const K = kit(THREE, opt, { life: 1.2, seed: 7, star: 1, ...def }, A, B), o = K.o;
  K.F = P2(o.from, [0, 0]); const tg = o.targets && o.targets.length ? o.targets : [o.to || [K.F.x, K.F.z + 3]];
  K.TG = tg.map((p) => P2(p)); K.T = o.to ? P2(o.to) : K.TG[0];
  const to = (b) => { const dx = b.x - K.F.x, dz = b.z - K.F.z; return { D: Math.max(0.6, Math.hypot(dx, dz)), g: Math.hypot(dx, dz) < 1e-3 ? 0 : Math.atan2(dx, dz) }; };
  K.to = to; Object.assign(K, to(K.T)); K.S = [1, 1, 1.14, 1.32][Math.max(1, Math.min(3, o.star | 0))]; K.W = [];
  return K;
}
// 한 장면: fn 안에서 만든 것들을 (x,z) 위치, g 방향으로 놓고 t0초부터 L초 동안만 그린다. 안쪽 시간은 0부터 시작
function stage(K, { x = 0, z = 0, y = 0, g = 0, t0 = 0, L = 1 }, fn) {
  const n = K.group.children.length; fn(L);
  for (const m of K.group.children.slice(n)) { if (m.userData.w) continue; m.userData.w = 1; m.position.set(x, y, z); m.rotation.y = g; const u = m.material.uniforms, T = { value: 0 }, P = { value: 0 }; u.uT = T; u.uP = P; u.uL = { value: L }; K.W.push({ m, T, P, t0, L }); }
}
function fin(K, hits, loop) {
  const e = K.end(!!loop), up = e.update; e.hits = hits || []; e.life = loop ? Infinity : K.o.life;
  e.update = (t, d) => { const ok = up(t, d); for (const w of K.W) { const l = t - w.t0; w.m.visible = loop || (l >= 0 && l < w.L); w.T.value = l; w.P.value = loop ? 0 : Math.min(1, Math.max(0, l / w.L)); } return ok; };
  e.update(0); return e;
}
const lin = (h) => [16, 8, 0].map((s) => Math.pow(((h >> s) & 255) / 255, 2.2));
// 여러 모양을 색과 함께 하나로 합친다 (그리기 한 번)
function parts(THREE, list) {
  const p = [], n = [], c = []; for (const [g0, col] of list) { const g = g0.index ? g0.toNonIndexed() : g0, q = lin(col), a = g.attributes; for (let i = 0; i < a.position.count; i++) { p.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i)); n.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)); c.push(...q); } if (g !== g0) g.dispose(); g0.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('gC', new THREE.Float32BufferAttribute(c, 3)); return g;
}
function rod(T, a, b, r0, r1 = r0, seg = 8) { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), g = new T.CylinderGeometry(r1, r0, d.length(), seg); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; }
function rbox(T, w, h, d, b = 0.08) { const s = new T.Shape(), x = w / 2 - b, y = h / 2 - b; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 3 }); g.translate(0, 0, -(d - 2 * b) / 2); return g; }
function starGeo(T, n = 5, i = 0.48, d = 0.3) { const s = new T.Shape(); for (let k = 0; k < n * 2; k++) { const a = (k / n) * Math.PI, r = k % 2 ? i : 1; s[k ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 }); g.translate(0, 0, -d / 2); return g; }
const plusGeo = (T) => { const s = new T.Shape(), a = 0.34; [[a, 1], [a, a], [1, a], [1, -a], [a, -a], [a, -1], [-a, -1], [-a, -a], [-1, -a], [-1, a], [-a, a], [-a, 1]].forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p))); const g = new T.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 1 }); g.translate(0, 0, -0.18); return g; };
// 장난감 같은 입체 물건. body 안에서 c(위치) R(회전) s(크기) P(꼭짓점)를 정한다. A,B = 개별 값, t = 시간, k = 0~1
function toy(K, geo, inst, body, { gl = 40, sp = 0.6, glow = 0.12, order = 5, fs = '' } = {}) {
  const n = inst ? inst.iA.length / 4 : 1; inst = { iA: inst ? inst.iA : [0, 0, 0, 0.5], iB: inst && inst.iB ? inst.iB : new Array(n * 4).fill(0) };
  return K.add(geo, K.mat(`attribute vec4 iA,iB;attribute vec3 gC;varying vec3 vN,vV,vC,vO;varying vec4 vA;void main(){mat3 R=mat3(1.);vec3 c=vec3(0.),P=position,N=normal;float s=1.;vec4 A=iA,B=iB;float t=uT,k=clamp(uT/uL,0.,1.);vO=position;vC=gC;vA=iA;${body}vN=normalMatrix*(R*N);vec4 m=modelViewMatrix*vec4(c+R*(P*max(s,0.)),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec3 vN,vV,vC,vO;varying vec4 vA;void main(){vec3 b=vC;float gw=${f3(glow)};${fs}gl_FragColor=vec4(tm(shade(vN,vV,b,${f3(gl)},${f3(sp)})+b*gw),1.);}`, { solid: true }), inst, order);
}
// 날아가는 길: +Z로 D만큼, tf초, 포물선 높이 h
const FLY = (D, tf, h, y0 = 0.8, y1 = 0.7) => `vec3 fly(float x){return vec3(0.,mix(${f3(y0)},${f3(y1)},x)+${f3(h * 4)}*x*(1.-x),x*${f3(D)});}`;
function tail(K, D, tf, h, { y0 = 0.8, y1 = 0.7, len = 0.45, w = 0.1, n = 1, wob = 0, a, b, frag } = {}) {
  return ribbon(K, many(n, (i) => [i, i / n, K.rnd(), i % 2]).flat(), K.n(26, 14), `${FLY(D, tf, h, y0, y1)}vec3 P(float u,vec4 A,float st){float x=clamp(uT/${f3(tf)}-u*${f3(len)},0.,1.);vec3 p=fly(x);float g=A.y*6.283+u*7.-uT*9.;return p+vec3(cos(g),sin(g),0.)*${f3(wob)}*u;}`, `${f3(w)}*(1.-u*.85)*step(uT,${f3(tf * (1 + len))})`, { a, b, frag: frag || `float c=exp(-y*y*30.),g=exp(-y*y*4.)*(1.-y);float e=pw(1.-q.x,1.2)*smoothstep(0.,.03,q.x+.02);put(a1*1.1+a2*c*c*.8,(c+g*.6)*e,.45);` });
}
const FNF = (m, fn) => { m.material.fragmentShader = m.material.fragmentShader.replace('varying vec2 q;void main()', fn + 'varying vec2 q;void main()'); return m; };
function drift(K, geo, n, path, sc, col, a, up) {
  return K.add(geo, K.mat(`attribute vec4 iA;varying vec3 vN,vV;varying float vS;float gS;vec3 PT(vec4 A,float t){${path}}void main(){gS=1.;vec3 c=PT(iA,uT);vS=iA.w;mat3 R=rotAx(normalize(vec3(iA.x-.5,${up ? '6.' : '1.'},iA.y-.5)),uT*(1.5+iA.w*2.)+iA.z*6.28);vN=normalMatrix*(R*normal);vec4 m=modelViewMatrix*vec4(c+R*position*${f3(sc)}*gS*(.75+.5*iA.w),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec3 vN,vV;varying float vS;void main(){gl_FragColor=vec4(tm(shade(vN,vV,${col},30.,.5)+c1*.3),1.);}`, { solid: true, a }), { iA: many(n * 4, () => K.rnd()) }, 5);
}
// 물감/풀 웅덩이: 윤이 나는 액체. grow = 퍼지는 시간, end = 마르는 시간
function puddle(K, r, L, { col, hi, edge = [0, 0, 0], al = 0.95, grow = 0.22, end = 0.7, flow = 0.05, sp = 60, spow = 1 } = {}) {
  const V = (c) => `vec3(${c.map(f3).join(',')})`;
  r *= 1.12; return FNF(floor(K, r, r, `float e=.02,g=1.-pw(1.-clamp(uT/${f3(grow)},0.,1.),3.),d=smoothstep(uL-${f3(end)},uL,uT);float h=BL(q,g,d),hx=BL(q+vec2(e,0.),g,d)-h,hz=BL(q+vec2(0.,e),g,d)-h;if(h<.02)discard;float w=texture2D(tN,q*.45+vec2(uT*${f3(flow)},-uT*${f3(flow * 0.7)})).r,w2=texture2D(tN,q*.45+vec2(uT*${f3(flow)}+.03,-uT*${f3(flow * 0.7)})).r,w3=texture2D(tN,q*.45+vec2(uT*${f3(flow)},-uT*${f3(flow * 0.7)}+.03)).r;vec3 n=normalize(vec3(-hx*9.-(w2-w)*1.6,1.,-hz*9.-(w3-w)*1.6));float s=pw(max(dot(n,normalize(vec3(-.32,.8,-.42))),0.),${f3(sp)}),s2=pw(max(dot(n,normalize(vec3(.45,.8,.1))),0.),${f3(sp * 0.5)});float li=.55+.6*max(dot(n,normalize(vec3(.3,.8,-.5))),0.);col=${V(col)}*li*(.8+.4*w)+${V(hi)}*(s*1.1+s2*.35)*${f3(spow)}+${V(edge)}*(1.-smoothstep(.0,.55,h));al=smoothstep(.02,.16,h)*${f3(al)};oc=1.;`, { y: 0.03, order: 1 }),
    `float BL(vec2 p,float g,float d){float r=length(p),a=atan(p.y,p.x);vec2 c=vec2(cos(a),sin(a));float e=.80+.34*(texture2D(tN,c*.17+.17).a-.5)+.10*(texture2D(tN,c*.36+.5).g-.5);float h=smoothstep(0.,.26,(e-r)*1.0-(1.-g)*.62-d*.6);for(int i=0;i<7;i++){float f=float(i),x=f*.9+hh(f+3.)*.5,R=.88+.06*hh(f+9.);vec2 o=vec2(cos(x),sin(x))*R*g;h=max(h,smoothstep(0.,.07,(.035+.05*hh(f+1.))*g*(1.-d)-length(p-o)));}return h;}`);
}
function bubble(K, r, { y = 0.75, a, b, dens = 0.5, puff = 0 } = {}) {
  return K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;varying float vI;void main(){vO=position;float g=ez(uT*5.);vec3 n=normalize(position);float w=texture2D(tN,n.xy*.5+n.z*.3+uT*.04).r;vec3 p=position*${f3(r)}*(.4+.6*g+${f3(puff)}*(w-.5))+vec3(0.,${f3(y)},0.);vI=w;vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec3 vN,vV,vO;varying float vI;void main(){vec3 n=normalize(vN),v=normalize(vV);float f=1.-max(dot(n,v),0.),ri=pw(f,2.6);float w=texture2D(tN,vO.xy*.5+vec2(uT*.08,-uT*.05)).a;float s=pw(max(dot(n,normalize(vec3(-.45,.65,.6))),0.),40.),o=1.-smoothstep(.72,1.,uP);vec3 c=mix(c1,d1,smoothstep(.3,.7,w+vO.y*.2));put(c*(.5+ri*1.1)+c2*(s*1.2+pw(f,6.)*.7),(ri*.95+${f3(dens * 0.3)}+w*${f3(dens * 0.25)}+s)*o,.7);}`, { a, b, side: K.THREE.FrontSide }), null, 7);
}
// 회복: 초록 십자 + 떠오르는 빛 + 바닥 물결
function heal(K, x, z, t0, L = 0.9, a = GREEN) {
  stage(K, { x, z, t0, L }, () => {
    drift(K, plusGeo(K.THREE), K.n(6, 4), `float k=clamp(t/uL*1.35-A.x*.35,0.,1.);gS=smoothstep(0.,.18,k)*(1.-smoothstep(.72,1.,k));float g=A.y*6.283+A.x*3.+k*1.2;return vec3(cos(g)*.52,.2+k*1.7,sin(g)*.52);`, 0.15, 'vec3(.18,.80,.22)', a, 1);
    ring(K, 0.85, { life: L * 0.7, h: 0.12, w: 0.4, seg: 36, a });
    bills(K, [{ k: 'glow', p: [0, 0.7, 0], s: [0.5, 1], l: L * 0.8 }, ...many(K.n(14, 7), () => ({ k: 'spark', p: pol(K.rnd() * 6.283, 0.5 * K.rnd(), 0.1), d: [0, 1.4 * (0.5 + 0.5 * K.rnd()), 0], s: 0.024, t: L * 0.3 * K.rnd(), l: L * 0.6 }))], { g: 0, a, push: 0.4 });
  });
}
// 맞는 순간: 별 번쩍 + 불똥 + 고리
function pop(K, x, z, t0, { r = 0.8, L = 0.42, a, b, y = 0.75, n = 12, up = 0.35, glow = 1, rg = 1 } = {}) {
  stage(K, { x, z, t0, L }, () => {
    const X = [{ k: 'star', p: [0, y, 0], s: [r * 0.6, r * 1.25], l: L * 0.55 }]; if (glow) X.push({ k: 'glow', p: [0, y, 0], s: [r * 0.4, r], l: L * 0.8 });
    for (let i = 0; i < K.n(n); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(K.rnd() * 6.283, r * (0.6 + 0.6 * K.rnd()), r * up * (K.rnd() * 2 - 0.5)), s: r * 0.03, l: L * (0.55 + 0.4 * K.rnd()), b: i % 3 === 0 });
    bills(K, X, { a, b, g: 3 }); if (rg) ring(K, r, { life: L * 0.85, h: 0.12, w: 0.35, seg: 32, a });
  });
}
// 3성이면 시전자 발밑에 금색 별빛이 한 번 더 터진다
function starUp(K, L = 0.8) {
  if (K.o.star < 3) return; const a = C.gold;
  stage(K, { x: K.F.x, z: K.F.z, L }, () => { FNF(floor(K, 1.15, 1.15, `float g=ez(uP*3.),f=1.-smoothstep(.45,1.,uP);vec2 p=q/max(g,.05);float s=ST(p,uT*1.2),l=gs(abs(s)*26.);col=c1*(.6+l)+c2*l*.6;al=(l+smoothstep(0.,.1,s)*.35)*f;oc=.4;`, { a }), `float ST(vec2 p,float w){float a=atan(p.x,p.y)+w,r=length(p);a=mod(a,1.25664)-.62832;return .92*.5/cos(abs(a)-.62832+1.0)*.95-r;}`); bills(K, many(K.n(18, 8), () => ({ k: 'spark', p: pol(K.rnd() * 6.283, 0.8, 0.1), d: [0, 1.6 * K.rnd() + 0.4, 0], s: 0.03, t: 0.2 * K.rnd(), l: 0.5 })), { a, g: 0 }); });
}

// 색 [짙은, 중간, 뜨거운]
const GREEN = [[0.03, 0.22, 0.05], [0.3, 1.4, 0.32], [1.3, 2.4, 1.0]];
const SHADOW = [[0.03, 0.008, 0.08], [0.42, 0.1, 1.15], [1.35, 0.75, 2.4]], MRED = [[0.36, 0.02, 0.03], [2.0, 0.24, 0.2], [2.7, 1.3, 1.0]], MBLU = [[0.02, 0.06, 0.4], [0.16, 0.6, 2.1], [0.9, 1.7, 2.7]];
const CPINK = [[0.5, 0.16, 0.3], [1.7, 0.72, 1.15], [2.4, 1.7, 2.1]], CSKY = [[0.14, 0.3, 0.5], [0.62, 1.25, 1.85], [1.6, 2.2, 2.5]];
const TEAL = C.teal, YEL = [[0.42, 0.2, 0.01], [2.1, 1.2, 0.14], [2.7, 2.2, 0.9]], GRAPH = [[0.05, 0.05, 0.07], [0.5, 0.52, 0.62], [1.6, 1.6, 1.8]], BUTTER = [[0.45, 0.22, 0.03], [2.0, 1.25, 0.3], [2.6, 2.3, 1.4]];
const WATER = [[0.01, 0.12, 0.38], [0.1, 0.85, 1.9], [1.0, 2.1, 2.7]], STEEL = [[0.1, 0.13, 0.2], [0.85, 1.05, 1.4], [2.2, 2.4, 2.7]], ORANGE = [[0.4, 0.06, 0], [2.2, 0.62, 0.08], [2.8, 1.7, 0.5]], HOT = [[0.36, 0.01, 0.1], [2.1, 0.3, 0.75], [2.7, 1.2, 1.7]], ACR = [[0.01, 0.16, 0.24], [0.16, 1.3, 1.45], [1.2, 2.4, 2.4]];

// 리자: 고무 팔. 파랑(힘) + 주황(타격). [짙은, 중간, 뜨거운]
const BL = [[0.0, 0.10, 0.60], [0.04, 0.58, 2.5], [0.75, 1.9, 2.9]], OR = [[0.62, 0.15, 0.0], [2.6, 0.92, 0.07], [2.9, 2.15, 0.75]];
const solo = (K, L, fn, t0 = 0, g = 0) => stage(K, { g, t0, L }, fn), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, outE = (k) => 1 - Math.pow(1 - clamp(k), 3), inE = (k) => Math.pow(clamp(k), 2.2);
const SKIN = { suit: 0x1f78d1, band: 0xf58a1f, glove: 0x1b2136, line: 0x0b0e1a };
const rgb = (T, h) => { const c = new T.Color(h); return `vec3(${f3(c.r)},${f3(c.g)},${f3(c.b)})`; }, skin = (K) => { const s = { ...SKIN, ...(K.o.skin || {}) }; return { suit: rgb(K.THREE, s.suit), band: rgb(K.THREE, s.band), glove: rgb(K.THREE, s.glove), line: rgb(K.THREE, s.line) }; };
// 만화풍 고무 음영: 두 단계 그림자 + 길게 흐르는 윤기 + 테두리빛
const RUB = `vec3 rub(vec3 b,vec3 N,vec3 V,float gl){N=normalize(N);V=normalize(V);vec3 L=normalize(vec3(-.38,.82,.46));float d=dot(N,L)*.5+.5;vec3 c=b*mix(.42,1.,smoothstep(.40,.47,d));c=mix(c,b*1.18+.02,smoothstep(.72,.78,d));float h=max(dot(N,normalize(L+V)),0.);c+=(b*.6+vec3(.35))*smoothstep(.955,.975,h)*gl;c+=(b*.5+vec3(.05,.10,.18))*smoothstep(.62,.80,1.-max(dot(N,V),0.))*.45*smoothstep(.35,.7,d);return c;}`;
const MAN = `vec3 rub_(vec3 c){return tm(c);}`;
/* 곡선을 따라가는 고무 관. curve = 'vec3 C(float u){...}' (iA, iB 사용 가능), rad = 반지름 식(u), col = 색 식(u, q.x = 둘레 0~1), flat = 납작한 정도 */
function tube(K, curve, rad, col, { inst, seg = 40, ring: rg = 14, flat = '1.', on = '1.', order = 6, a, b, decl = '', cap = 34 } = {}) {
  const S = skin(K), at = inst ? Object.keys(inst).map((k) => `attribute vec4 ${k};`).join('') : '', geo = () => grid(K.THREE, K.n(rg, 9), K.n(seg, Math.ceil(seg * 0.6)));
  const vs = (o) => `${at}varying vec2 q;varying vec3 vN,vV;${decl}${curve}void main(){q=position.xy;float u=q.y;if(${on}<.5){gl_Position=vec4(2.,2.,2.,1.);return;}float a=q.x*6.28318;vec3 p=C(u),t=normalize(C(u+.012)-C(u-.012)+vec3(1e-5));vec3 up=abs(t.y)>.96?vec3(1.,0.,0.):vec3(0.,1.,0.);vec3 n=normalize(cross(up,t)),bn=cross(t,n);float R_=(${rad})*sqrt(clamp(u*${f3(cap)},0.,1.)),F=${flat};vec3 nr=n*cos(a)*F+bn*sin(a);vec3 nn=normalize(n*cos(a)/max(F,.2)+bn*sin(a));vec4 m=modelViewMatrix*vec4(p+nr*R_+nn*${f3(o)},1.);vN=normalMatrix*nn;vV=-m.xyz;gl_Position=projectionMatrix*m;}`;
  K.add(geo(), K.mat(vs(0), `varying vec2 q;varying vec3 vN,vV;${decl}${RUB}void main(){float u=q.y;vec3 suit=${S.suit},band=${S.band},glove=${S.glove};vec3 c=suit;${col}gl_FragColor=vec4(tm(rub(c,vN,vV,.9)),1.);}`, { solid: true, side: K.THREE.FrontSide, a, b }), inst || null, order);
  K.add(geo(), K.mat(vs(0.032), `varying vec2 q;varying vec3 vN,vV;${decl}void main(){gl_FragColor=vec4(tm(${S.line}),1.);}`, { solid: true, side: K.THREE.BackSide, a, b }), inst || null, order);
}
// 팔 색: 어깨 파랑 → 주황 띠 → 남색 장갑
const SLEEVE = `float st=smoothstep(.0,.02,abs(fract(q.x+.0)-.5)-.36);if(u>.74)c=glove;else if(u>.665)c=band;else if(u<.10)c=band;else c=mix(suit,band,(1.-st)*step(u,.5)*0.);float s2=abs(q.x-.25);if(u<.665&&u>.10&&s2<.055)c=band;if(u>.90&&u<.925)c=suit;`;
// ═════ 장갑 손: 쫙 편 손(0) ↔ 움켜쥔 손(1). 앞 = +Z ═════
function handGeo(T, mir = 1) {
  const pose = (g) => { const P = [], C = [], ix = []; let base = 0; const push = (pts, rad, nr, col) => { const m = pts.length; for (let i = 0; i < m; i++) { const A = pts[Math.max(0, i - 1)], B = pts[Math.min(m - 1, i + 1)], t = B.clone().sub(A).normalize(), up = Math.abs(t.z) > 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(0, 0, 1), n = up.clone().cross(t).normalize(), b = t.clone().cross(n); for (let j = 0; j <= nr; j++) { const a = j / nr * 6.28318, r = rad[i]; P.push(...pts[i].clone().addScaledVector(n, Math.cos(a) * r[0]).addScaledVector(b, Math.sin(a) * r[1])); C.push(col); if (i < m - 1 && j < nr) { const k = base + i * (nr + 1) + j; ix.push(k, k + 1, k + nr + 1, k + 1, k + nr + 2, k + nr + 1); } } } base += m * (nr + 1); };
    const V = (x, y, z) => new T.Vector3(x * mir, y, z);
    // 손목과 손바닥
    push([-0.34, -0.30, -0.16, -0.02, 0.12, 0.20, 0.235, 0.24].map((z) => V(0, 0, z)), [[0.0, 0.0], [0.15, 0.15], [0.17, 0.17], [mix(0.26, 0.25, g), mix(0.24, 0.25, g)], [mix(0.31, 0.27, g), mix(0.28, 0.28, g)], [mix(0.27, 0.25, g), mix(0.24, 0.25, g)], [0.14, 0.14], [0, 0]], 16, 0);
    push([-0.31, -0.29, -0.20, -0.18].map((z) => V(0, 0, z)), [[0.17, 0.17], [0.205, 0.205], [0.205, 0.205], [0.17, 0.17]], 16, 1);
    // 손가락 다섯: 둘레에 부챗살처럼 펴졌다가 앞으로 말린다
    if (g > 0) { for (let f = 0; f < 4; f++) { const x = -0.225 + f * 0.15, Y = [0.10, 0.22, 0.26, 0.24, 0.15, 0.02, -0.09, -0.14, -0.12], Z = [-0.02, 0.08, 0.20, 0.33, 0.41, 0.43, 0.38, 0.29, 0.22]; push(Y.map((y, i) => V(x * (i < 2 ? 0.9 : 1), y, Z[i])), Y.map((_, i) => (i === 8 ? [0, 0] : [0.098, 0.098])), 10, 0); } push([[0.18, 0, 0], [0.28, -0.06, 0.08], [0.31, -0.13, 0.18], [0.27, -0.19, 0.29], [0.19, -0.21, 0.37], [0.09, -0.21, 0.41], [0.0, -0.20, 0.42], [-0.06, -0.19, 0.42], [-0.10, -0.19, 0.41]].map((p) => V(...p)), [0.09, 0.10, 0.105, 0.105, 0.105, 0.105, 0.10, 0.07, 0].map((w) => [w, w]), 10, 0); }
    else for (const [deg, L, w] of [[148, 0.46, 0.088], [112, 0.54, 0.095], [76, 0.55, 0.095], [38, 0.50, 0.090], [-28, 0.44, 0.105]]) { const a = deg * Math.PI / 180, rx = Math.cos(a), ry = Math.sin(a), pts = [], rad = []; let th = mix(0.30, 0.12, g), p = [0.20, 0.06]; for (let i = 0; i < 9; i++) { const k = i / 8; pts.push(V(rx * p[0], ry * p[0], p[1])); const e = i === 8 ? 0 : i === 7 ? 0.62 : i === 0 ? 0.8 : 1; rad.push([w * e, w * e]); const st = L * mix(1, 0.92, g) / 8 * (i >= 6 ? 0.6 : 1.1); p = [p[0] + Math.cos(th) * st, p[1] + Math.sin(th) * st]; th += mix(0.055, 0.50, g); } push(pts, rad, 10, 0); }
    const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(P, 3)); q.setIndex(ix); q.computeVertexNormals(); return [q, C]; };
  const [A, C] = pose(0), [B] = pose(1); A.setAttribute('p2', B.getAttribute('position')); A.setAttribute('n2', B.getAttribute('normal')); A.setAttribute('cc', new T.Float32BufferAttribute(C, 1)); return A;
}
// 곡선 끝에 손을 단다. size 크기 식, grip 쥔 정도 식
function hand(K, curve, { inst, size = '1.', grip = '0.', on = '1.', mir = 1, sq = '1.', order = 7, decl = '', a, b } = {}) {
  const S = skin(K), at = inst ? Object.keys(inst).map((k) => `attribute vec4 ${k};`).join('') : '';
  const vs = (o) => `attribute vec3 p2,n2;attribute float cc;${at}varying vec3 vN,vV;varying float vC;${decl}${curve}void main(){float u=1.;if(${on}<.5){gl_Position=vec4(2.,2.,2.,1.);return;}float G=clamp(${grip},0.,1.);vec3 t=normalize(C(1.)-C(.965)+vec3(1e-5)),up=abs(t.y)>.96?vec3(1.,0.,0.):vec3(0.,1.,0.),n=normalize(cross(up,t)),b_=cross(t,n);vec3 p=mix(position,p2,G),nr=normalize(mix(normal,n2,G));float Z=${sq};p.z*=Z;p.xy*=1./sqrt(max(Z,.2));p=p*(${size})+nr*${f3(o)};vec3 w=C(1.)+n*p.x+b_*p.y+t*p.z;vN=normalMatrix*(n*nr.x+b_*nr.y+t*nr.z);vC=cc;vec4 m=modelViewMatrix*vec4(w,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`;
  K.add(handGeo(K.THREE, mir), K.mat(vs(0), `varying vec3 vN,vV;varying float vC;${decl}${RUB}void main(){vec3 c=mix(${S.glove},${S.band},step(.5,vC));gl_FragColor=vec4(tm(rub(c*1.25,vN,vV,1.)),1.);}`, { solid: true, side: K.THREE.DoubleSide, a, b }), inst || null, order);
  K.add(handGeo(K.THREE, mir), K.mat(vs(0.030), `varying vec3 vN,vV;varying float vC;${decl}void main(){gl_FragColor=vec4(tm(${S.line}),1.);}`, { solid: true, side: K.THREE.BackSide, a, b }), inst || null, order);
}
// 시간마다 값을 정해 셰이더에 넣는다 (게임도 같은 값을 읽는다)
function drive(K, e, names, fn) {
  const U = {}, T = K.THREE; for (const [k, n] of Object.entries(names)) U[k] = { value: n === 3 ? new T.Vector3() : 0 };
  const D = Object.entries(names).map(([k, n]) => `uniform ${n === 3 ? 'vec3' : 'float'} ${k};`).join('');
  for (const o_ of K.group.children) { const m = o_.material; Object.assign(m.uniforms, U); m.vertexShader = D + m.vertexShader; m.fragmentShader = D + m.fragmentShader; }
  const set = (t) => { const v = fn(t); for (const k in names) if (names[k] === 3) U[k].value.set(...v[k]); else U[k].value = v[k]; }, up = e.update; set(0); e.update = (t, dt) => { set(t); return up(t, dt); }; e.U = U; return e;
}
const BRUSH = `float n=texture2D(tN,vec2(q.x*1.3-uT*2.2,y*.35+vI*.29)).a,m=texture2D(tN,vec2(q.x*3.1-uT*3.4,q.y*.45+vI*.17)).r;float w=y+(n-.5)*.55+(m-.5)*.25;float bo=1.-smoothstep(.62,.80,w),mi=1.-smoothstep(.34,.50,w),co=1.-smoothstep(.10,.24,w);vec3 cl=mix(mix(c0,d0,step(.5,vB))*1.2,a1*1.05,mi);cl=mix(cl,a2*.95+vec3(.35),co*(1.-q.x*.5));float fade=smoothstep(1.,.55,q.x+(n-.5)*.6);`;
/* 만화책 타격: 뾰족한 별 모양 + 망점 + 굵은 외곽선. list = [{p, s 크기, t, l, b(파랑)}] */
function pow_(K, list, { order = 15 } = {}) {
  const A = [], B = []; for (const e of list) { A.push(...e.p, e.s); B.push(e.t || 0, e.l || 0.26, K.rnd() * 6.28, e.b ? 1 : 0); }
  K.add(new K.THREE.PlaneGeometry(2.6, 2.6), K.mat(`attribute vec4 iA,iB;varying vec2 q;varying vec4 vB_;varying float vK;void main(){vK=(uT-iB.x)/iB.y;vB_=iB;q=position.xy;if(vK<0.||vK>1.){gl_Position=vec4(2.,2.,2.,1.);return;}float g=ez(vK*4.)*(1.+.12*sin(vK*9.))*(1.-.25*vK);vec4 m=modelViewMatrix*vec4(iA.xyz,1.);m.xy+=q*iA.w*g;m.z+=.55;gl_Position=projectionMatrix*m;}`,
    `varying vec2 q;varying vec4 vB_;varying float vK;float sp(vec2 p,float n,float d,float o){float a=atan(p.y,p.x)+o,s=6.28318/n,i=floor(a/s);float h=hh(i*1.7+o*3.);float k=abs(fract(a/s)-.5)*2.;return length(p)-mix(.42,.70+.50*h,pw(k,1.5))*d;}void main(){float o=vB_.z;vec2 p=q;float d=sp(p,11.,1.,o),e2=sp(p,11.,.66,o),e3=sp(p,9.,.36,o+1.);float hl=smoothstep(.15,.92,vK)*1.5;float dh=length(p)-hl;if(d>.07||(dh<-.05&&hl>.18))discard;vec3 x0=mix(c0,d0,vB_.w),x1=mix(c1,d1,vB_.w),x2=mix(c2,d2,vB_.w);float ln=max(smoothstep(-.02,.0,d),smoothstep(.03,.0,dh)*step(.18,hl));vec2 g=rtq(p*13.);vec2 c=fract(g)-.5;float dots=smoothstep(.30,.24,length(c)+clamp(-d*1.1,0.,1.)*.45-.06);vec3 col=x1*1.05;col=mix(col,x0*1.3+x1*.35,dots);col=mix(col,x2*1.05+vec3(.25),smoothstep(.01,-.01,e2));col=mix(col,vec3(2.4),smoothstep(.01,-.01,e3)*step(vK,.55));col=mix(col,vec3(.012,.014,.035),ln);put(col,1.-smoothstep(.85,1.,vK),1.);}`.replace('float sp(', 'vec2 rtq(vec2 p){return vec2(p.x*.86-p.y*.5,p.x*.5+p.y*.86);}float sp('), { a: OR, b: BL }), { iA: A, iB: B }, order);
}
// 출렁이는 선: "보잉"
const boing = (K, list, { a = BL, b = OR, order = 11 } = {}) => ribbon(K, list.flatMap((e, i) => [i, e.r, e.y, e.b ? 1 : 0]), K.n(56, 32), `vec3 P(float u,vec4 A,float st){float a=u*6.28318,g=ez(uP*2.);float d=A.y*(.35+.75*g)*(1.+.10*sin(a*7.+uT*24.)*(1.-uP));return vec3(sin(a)*d,A.z,cos(a)*d);}`, `.085*(1.-uP)`, { a, b, frag: `float c=1.-smoothstep(.2,.5,y),e=1.-smoothstep(.7,.95,y);put(mix(vec3(.012,.014,.035),mix(a1*1.1,a2+vec3(.3),c),1.-smoothstep(.55,.72,y)),e,.95);`, order });
const dust = (K, n, r, L, { p = [0, 0.12, 0], dir = null, s = 1, t0 = 0 } = {}) => { const R = K.rnd; bills(K, many(K.n(n, Math.ceil(n / 2)), (i) => { const a = dir === null ? i / n * 6.283 + R() * 0.4 : dir + (R() - 0.5) * 1.5; return { k: 'smoke', p, d: [Math.sin(a) * r * (0.5 + 0.6 * R()), 0.4 * R(), Math.cos(a) * r * (0.5 + 0.6 * R())], s: [0.18 * s, 0.52 * s], t: t0 + 0.05 * R(), l: L * (0.65 + 0.35 * R()) }; }), { g: 0, smoke: [0.52, 0.49, 0.47] }); };
// 두 점 사이의 고무 팔 곡선: zA 어깨, zB 손, zS 휘는 높이, zW 출렁임
const ARMC = `vec3 C(float u){float s=sin(3.14159*clamp(u,0.,1.));vec3 d=zB-zA;float l=max(length(d),.01);vec3 sd=normalize(vec3(d.z,0.,-d.x)+vec3(1e-4,0.,0.));return mix(zA,zB,u)+vec3(0.,zS*s,0.)+sd*(zW*sin(u*9.42-uT*38.)*s)+vec3(0.,zW*.7*sin(u*12.5-uT*46.)*s,0.);}`;
const ARMR = (r) => `${f3(r)}*zRd*(1.-.42*sin(3.14159*u)*zX)*(1.+.16*gs((u-zK)*9.)*step(0.,zK))`;

export const EFFECTS = {
  // ═════ 평타: 고무 손 뻗기 → 움켜쥐고 → 끌어당기기 ═════
  // len = 뻗는 길이(2스타파워로 3.2~6.4), dist = 맞은 적까지 거리(없으면 빗나감), pull = 끌어올 거리
  riz_grab: (THREE, opt) => {
    const o = { len: 4.8, dist: null, pull: null, side: 1, ...(opt || {}) }, pw_ = clamp((6.4 - o.len) / 3.2), hit = o.dist != null, D = hit ? Math.max(1.1, o.dist - 0.35) : o.len, PL = hit ? (o.pull ?? Math.max(0, (o.dist - 1.3) * 0.72)) : 0;
    const T0 = 0.09, T1 = T0 + 0.075 + D * 0.016, T2 = hit ? T1 + 0.09 : T1 + 0.04, T3 = hit ? T2 + 0.16 + PL * 0.035 : T2, T4 = T3 + 0.24, L = T4 + 0.22, K = make(THREE, { ...o, life: L }, { seed: 5 }, BL, OR), R = K.rnd, sx = -0.40 * o.side, big = mix(0.92, 1.38, pw_);
    const Zt = (t) => (t < T0 ? 0.55 - 0.45 * sm(0, T0, t) : t < T1 ? mix(0.10, D + 0.18 * (hit ? 0 : 1), outE((t - T0) / (T1 - T0))) : t < T2 ? D : t < T3 ? D - PL * sm(T2, T3, t) : t < T4 ? mix(D - PL, 0.45, inE((t - T3) / (T4 - T3))) : 0.45 + 0.18 * Math.sin((t - T4) * 42) * Math.exp(-(t - T4) * 16));
    tube(K, ARMC, ARMR(0.155), SLEEVE, { seg: 60, on: `step(uT,${f3(L - 0.02)})` });
    hand(K, ARMC, { size: `zH`, grip: `zG`, sq: `zQ`, mir: o.side });
    // 뻗을 때: 공기를 뚫는 고리와 속도선
    stage(K, { t0: T0, L: T1 - T0 + 0.22 }, () => {
      ribbon(K, many(3, (i) => [i, (i + 1) / 3.4, i, i % 2]).flat(), K.n(40, 24), `vec3 P(float u,vec4 A,float st){float a=u*6.28318,x=clamp((uT-A.y*${f3(T1 - T0)})/.20,0.,1.);float d=(.16+.42*ez(x))*${f3(big)};return vec3(${f3(sx * 0.4)}+cos(a)*d,1.1+sin(a)*d,.5+A.y*${f3(D)}-x*.25);}`, `.055*step(A.y*${f3(T1 - T0)},uT)*(1.-clamp((uT-A.y*${f3(T1 - T0)})/.20,0.,1.))`, { frag: `float c=1.-smoothstep(.2,.55,y),e=1.-smoothstep(.65,.95,y);put(mix(a1,a2+vec3(.3),c),e,.8);`, order: 10 });
      ribbon(K, many(K.n(9, 5), (i) => [i, i / 9, R(), i % 3 === 0 ? 1 : 0]).flat(), 14, `vec3 P(float u,vec4 A,float st){float h=${f3(D)}*ez(uT/${f3(T1 - T0)}*.8),a=A.y*6.283,d=(.28+.18*A.z)*${f3(big)};return vec3(${f3(sx * 0.5)}+cos(a)*d,1.1+sin(a)*d,max(.4,h-u*(1.2+1.3*A.z)-uP*.4));}`, `.075*(1.-u)*(.5+.7*A.z)*(1.-smoothstep(.35,.9,uP))`, { frag: BRUSH + `put(cl,bo*fade,.9);`, order: 9 });
      dust(K, 8, 0.7, 0.35, { dir: Math.PI });
    });
    if (hit) {
      stage(K, { z: D, t0: T1, L: 0.5 }, () => { pow_(K, [{ p: [0, 1.15, 0.15], s: 0.62 * big, l: 0.26 }]); bills(K, many(K.n(14, 7), () => ({ k: 'spark', p: [0, 1.1, 0], d: pol(R() * 6.283, 0.5 + 0.7 * R(), 0.8 * (R() - 0.2)), s: 0.036, l: 0.28, b: R() < 0.6 })), { g: 4 }); boing(K, [{ r: 0.95 * big, y: 1.05 }, { r: 0.7 * big, y: 1.2, b: 1 }]); });
      // 끌려오는 길: 바닥이 긁히고 먼지가 인다
      if (PL > 0.2) stage(K, { z: D + 0.35 - PL / 2, t0: T2, L: T3 - T2 + 0.55 }, () => { floor(K, 0.42, PL / 2 + 0.3, `float n=texture2D(tN,vec2(q.x*.7,q.y*.4)).r,m=texture2D(tN,vec2(q.x*3.4,q.y*.35)).a;float y=1.-(q.y*.5+.5);float g=smoothstep(y-.02,y+.04,clamp(uT/${f3(T3 - T2)},0.,1.));float x=abs(q.x);float bd=1.-smoothstep(.45,.92,x+(n-.5)*.4);float gr=1.-smoothstep(.02,.12,abs(m-.5));float hd=exp(-abs(clamp(uT/${f3(T3 - T2)},0.,1.)-y)*14.);col=mix(vec3(.05,.045,.05),vec3(.16,.15,.16),gr)+(c1*.9+c2*.4)*gr*hd;al=bd*(.42+.45*gr)*g*(1.-smoothstep(.55,1.,uP));oc=.9;`, { square: true, y: 0.03 });
        bills(K, many(K.n(18, 9), (i) => { const k = i / 18; return { k: 'smoke', p: [(R() - 0.5) * 0.4, 0.12, PL / 2 - PL * k], d: [(R() - 0.5) * 1.3, 0.35 * R(), 0.5], s: [0.18, 0.5], t: k * (T3 - T2), l: 0.42 }; }), { smoke: [0.52, 0.49, 0.47] }); });
    } else stage(K, { z: D, t0: T1, L: 0.3 }, () => boing(K, [{ r: 0.5, y: 1.1 }]));
    // 돌아와 찰싹
    stage(K, { t0: T4 - 0.02, L: 0.24 }, () => { boing(K, [{ r: 0.75, y: 1.1 }]); bills(K, many(K.n(8, 4), () => ({ k: 'spark', p: [sx, 1.1, 0.4], d: pol(R() * 6.283, 0.6, 0.6 * R()), s: 0.03, l: 0.22, b: 1 })), { g: 3 }); });
    const e = fin(K, hit ? [{ t: T1, kind: 'damage', z: D + 0.35 }, { t: T2, kind: 'pull', until: T3, from: o.dist, to: o.dist - PL }] : []);
    e.enemyZ = (t) => (hit ? o.dist - PL * sm(T2, T3, t) : null); e.handZ = Zt; e.T = { hit: T1, pull: T2, release: T3, end: T4 };
    return drive(K, e, { zA: 3, zB: 3, zS: 1, zW: 1, zRd: 1, zX: 1, zK: 1, zH: 1, zG: 1, zQ: 1 }, (t) => { const z = Zt(t), st = clamp((z - 0.5) / 5), go = t > T0 && t < T1; return { zA: [sx, 1.16, 0.02], zB: [mix(sx, 0, sm(0.4, 1.6, z)), 1.12 + (t < T0 ? 0.12 : 0), z], zS: -0.10 * st + (t > T3 ? 0.55 * st * sm(T3, T3 + 0.08, t) : 0), zW: 0.16 * st * (t > T1 ? Math.exp(-(t - T1) * 11) : 0) + (t > T2 && t < T3 ? 0.012 : 0) + (t > T3 ? 0.14 * st : 0), zRd: mix(1.02, 0.80, st) * mix(0.86, 1.25, pw_), zX: st, zK: go ? clamp((t - T0) / (T1 - T0)) : t > T1 ? clamp(1 - (t - T1) / 0.22) : -9, zH: big * (0.62 + 0.62 * sm(0.3, 1.8, z)) * (1 + 0.22 * sm(T1, T1 + 0.06, t) * (hit ? 1 - sm(T3, T4, t) : 0)), zG: hit ? sm(T1 - 0.01, T1 + 0.07, t) * (1 - sm(T3, T3 + 0.06, t)) * 0.52 + sm(T3 + 0.10, T4, t) * 0.9 : sm(T1, T4, t), zQ: go ? 1.28 : t > T1 && t < T1 + 0.07 ? 0.68 : 1 }; });
  },
  // 맞은 적. power 0~1 (짧게 뻗을수록 1)
  riz_hit: (THREE, opt) => {
    const K = make(THREE, opt, { power: 0.5, life: 0.5, seed: 11 }, OR, BL), p = K.o.power, z = mix(0.75, 1.35, p), R = K.rnd;
    solo(K, 0.5, () => { pow_(K, [{ p: [0, 1.1, -0.1], s: 0.72 * z, l: 0.3 }, ...(p > 0.6 ? [{ p: [0.35, 1.5, -0.1], s: 0.34, t: 0.05, l: 0.24, b: 1 }] : [])]); boing(K, [{ r: 1.1 * z, y: 0.12 }, { r: 0.8 * z, y: 1.0, b: 1 }]);
      ribbon(K, many(K.n(9, 6), (i) => [i, (i + 0.5 * R()) / 9, R(), i % 2]).flat(), 7, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283,l=(.5+.6*A.z)*${f3(z)},k=mix(max(uP*1.5-.4,.25),1.,u)*l*ez(uP*4.);return vec3(cos(a)*k,1.1+sin(a)*k*.85,-.3-.3*k*sin(a));}`, `.085*(1.-u)*(.5+.7*A.z)*(1.-smoothstep(.45,.9,uP))`, { frag: `float c=1.-smoothstep(.12,.40,y),e=1.-smoothstep(.6,.95,y);put(mix(mix(c0,d0,step(.5,vB))+a1*.6,a2+vec3(.4),c),e,.85);`, order: 13 });
      bills(K, many(K.n(16, 8), () => ({ k: 'spark', p: [0, 1.1, 0], d: pol(R() * 6.283, z * (0.4 + 0.7 * R()), 0.9 * (R() - 0.2)), s: 0.036, l: 0.3, b: R() < 0.4 })), { g: 4 }); dust(K, 7, 0.7 * z, 0.4); });
    return fin(K);
  },
  // ═════ 궁극기: 온몸 조이기. 맞은 적까지 거리 dist. 몸이 띠처럼 풀려 적을 휘감는다 ═════
  riz_ult: (THREE, opt) => {
    const K = make(THREE, opt, { dist: 4.2, life: 3.35, seed: 23 }, BL, OR), D = K.o.dist, R = K.rnd, S = skin(K), L = K.o.life;
    const T1 = 0.24, W0 = 0.30, W1 = 0.92, SQ = [1.08, 1.48, 1.88, 2.30], U0 = 2.62, U1 = 3.05, N = 4.6;
    const pul = (t) => { let k = 0; SQ.forEach((h, i) => { const x = t - h; k += x > -0.12 && x < 0 ? inE((x + 0.12) / 0.12) : x >= 0 ? Math.exp(-x * 5.5) : 0; }); return clamp(k); };
    const PATH = `vec3 PT(float s){float X=zRd;if(s<1.){float k=clamp(s,0.,1.),e=k*k*(3.-2.*k);return vec3(-X*pow(k,3.),mix(1.0,.30,e)+.55*sin(3.14159*k)*zJ,k*${f3(D)});}float k=s-1.,a=k*${f3(N * 6.28318)}-1.5708;float w=X*(1.+.05*sin(a*3.+uT*9.)*(1.-zQ));return vec3(sin(a)*w,.30+k*1.42,${f3(D)}+cos(a)*w);}vec3 C(float u){return PT(mix(zS0,zS1,u));}`;
    // 몸통 띠: 다리(남색) → 허리 → 몸통(파랑, 주황 줄) → 장갑
    tube(K, PATH, `(.165-.05*smoothstep(.25,.0,u)-.045*smoothstep(.85,1.,u))*(1.+.10*zQ)*zF`, `c=suit;float e=abs(q.x-.25),f=abs(q.x-.75);if(u<.30){c=glove;if(min(e,f)<.09)c=band;}else if(u<.335)c=band;else{if(min(e,f)<.055)c=band;if(u>.86)c=glove;else if(u>.835)c=band;}if(u<.05)c=band;`, { seg: 220, ring: 12, flat: '.52', on: `step(.01,zS1-zS0)` });
    hand(K, PATH, { size: `.92*zF`, grip: `zG`, on: `step(.01,zS1-zS0)` });
    // 감긴 몸에서 빠져나온 목
    tube(K, `vec3 C(float u){vec3 a=vec3(-zRd*.75,.95,${f3(D - 0.25)});vec3 b=zD-vec3(0.,.12,0.);return mix(a,b,u)+vec3(-.28,-.16,0.)*sin(3.14159*u);}`, `.125`, `c=u>.80?glove:suit;if(u>.72&&u<=.80)c=band;`, { seg: 22, ring: 10, on: `step(.5,zK)` });
    // 처음 뻗는 팔 두 개
    solo(K, W0 + 0.12, () => { const AC = `vec3 C(float u){float s=sin(3.14159*clamp(u,0.,1.));vec3 a=vec3(iA.x*.40,1.16,0.),b=vec3(iA.x*.30,1.15+iA.x*.10,zE);return mix(a,b,u)+vec3(iA.x*.55*s*sin(3.14159*min(zE/${f3(D)},1.))*.6,-.05*s,0.)+vec3(.10*sin(u*11.-uT*40.)*s*zN,.08*sin(u*13.-uT*44.)*s*zN,0.);}`, inst = { iA: [-1, 0, 0, 0, 1, 0, 0, 0] }; tube(K, AC, `.15*(1.-.35*sin(3.14159*u))`, SLEEVE, { inst, seg: 44 }); hand(K, AC, { inst, size: '1.12', grip: `smoothstep(${f3(T1 - 0.02)},${f3(T1 + 0.05)},uT)` }); });
    stage(K, { z: D, t0: T1, L: 0.5 }, () => { pow_(K, [{ p: [0, 1.2, -0.2], s: 0.85, l: 0.28 }]); boing(K, [{ r: 1.2, y: 1.0 }, { r: 0.9, y: 0.12, b: 1 }]); });
    // 몸이 날아가며 감기는 바람
    stage(K, { z: D, t0: W0 + 0.1, L: 1.0 }, () => { ribbon(K, many(K.n(9, 5), (i) => [i, i / 9, R(), i % 3 === 0 ? 1 : 0]).flat(), 20, `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+uT*13.-u*(1.6+A.z),d=.95+.35*A.z;return vec3(sin(a)*d,.2+1.6*fract(A.z*3.7)+.25*sin(uT*6.+A.x),cos(a)*d);}`, `.11*(1.-u)*(.5+.7*A.z)*smoothstep(0.,.15,uP)*(1.-smoothstep(.55,1.,uP))`, { frag: BRUSH + `put(cl,bo*fade,.9);`, order: 9 }); dust(K, 14, 1.1, 0.6); });
    stage(K, { z: D, t0: W0, L: U1 - W0 + 0.2 }, () => floor(K, 1.55, 1.55, `float n=texture2D(tN,vec2(a*.955,uT*.5)).a,m=texture2D(tN,q*.8).r;float g=smoothstep(0.,.12,uP),f=1.-smoothstep(.86,1.,uP);float x=fract(a/6.28318*9.-uT*.9);float ar=smoothstep(.0,.06,x)*smoothstep(.62,.55,x)*step(.80,r+.13*abs(x-.3))*step(r,.93);float rg=1.-smoothstep(.012,.035,abs(r-.965+(n-.5)*.03));float w=.55+.14*sin(a*8.+uT*10.);float r2=1.-smoothstep(.02,.06,abs(r-w));col=vec3(.012,.016,.045)*(1.+m)+c1*exp(-r*2.8)*.5+(c1+c2*.45)*(rg+r2*.55)+d1*1.05*ar;al=max(.62*(1.-smoothstep(.94,1.,r)),max(rg,max(ar,r2*.6)))*g*f;oc=.93;`));
    // 꽉! 조일 때마다
    SQ.forEach((h, i) => stage(K, { z: D, t0: h, L: 0.55 }, () => { const b = i === 3 ? 1.35 : 0.9; pow_(K, [{ p: [(i % 2 ? 1 : -1) * 0.75, 1.75, 0], s: 0.42 * b, l: 0.28, b: i % 2 }, ...(i === 3 ? [{ p: [0, 1.1, -0.4], s: 0.95, l: 0.32 }] : [])]); boing(K, [{ r: 1.5 * b, y: 0.12 }, { r: 1.25 * b, y: 0.9, b: 1 }, { r: 1.05 * b, y: 1.6 }]);
      ribbon(K, many(K.n(12, 7), (j) => [j, (j + 0.6 * R()) / 12, R(), j % 2]).flat(), 7, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283,k=.62+(.35+.65*A.z)*${f3(b)}*ez(uP*3.)*mix(max(uP*1.4-.3,.1),1.,u);return vec3(sin(a)*k,.35+1.3*fract(A.z*4.3)+u*.25,cos(a)*k);}`, `.085*(1.-u)*(1.-smoothstep(.4,.9,uP))`, { frag: `float c=1.-smoothstep(.12,.40,y),e=1.-smoothstep(.6,.95,y);put(mix(mix(c0,d0,step(.5,vB))+a1*.6,a2+vec3(.4),c),e,.85);`, order: 12 });
      bills(K, many(K.n(14, 7), () => ({ k: 'spark', p: [0, 1.0, 0], d: pol(R() * 6.283, 0.9 + 0.7 * R(), 1.0 * (R() - 0.2)), s: 0.038, l: 0.36, b: R() < 0.5 })), { g: 5 }); dust(K, 9, 1.1, 0.4); }));
    // 풀려나며 튕김
    stage(K, { z: D, t0: U0, L: 0.6 }, () => { boing(K, [{ r: 2.0, y: 0.12 }, { r: 1.6, y: 1.0, b: 1 }]); dust(K, 14, 1.4, 0.55, { s: 1.2 }); });
    const e = fin(K, [{ t: T1, kind: 'catch', z: D }, ...SQ.map((t) => ({ t, kind: 'damage', z: D })), { t: U0, kind: 'release', z: D }]);
    e.squeeze = (t) => (t < W1 ? 0.35 * sm(W1 - 0.25, W1, t) : t > U0 ? 1.0 * Math.max(0, 1 - (t - U0) * 5) * 0.4 : 0.35 + 0.65 * pul(t)); e.T = { hide: W0, show: U1, end: L }; e.exitZ = D - 1.35;
    const hs = (t) => (t < W0 ? 0 : t < W1 ? 2 * outE((t - W0) / (W1 - W0) * 0.9) : t < U0 ? 2 : 2 - 1.0 * inE((t - U0) / (U1 - U0))), ts = (t) => (t < W0 ? 0 : t < W1 + 0.04 ? 1.02 * inE((t - W0) / (W1 + 0.04 - W0)) : t < U0 ? 1.02 : 1.02 - 0.30 * sm(U0, U1, t));
    // 머리 위치 (게임 모델의 머리를 여기에 붙이면 감긴 채 웃는 얼굴이 보인다)
const hp = (t) => { const s = hs(t); if (t < W0 || t > U1) return null; const Rr = mix(0.62, 0.44, pul(t)), k = clamp(s - 1), a = k * N * 6.28318 - 1.5708, b = sm(W1 - 0.14, W1 + 0.10, t) * (1 - sm(U0, U0 + 0.22, t)); const p = s < 1 ? [-Rr * s ** 3, mix(1, 0.3, s) + 0.7, s * D] : [Math.sin(a) * (Rr + 0.15), 0.65 + k * 1.42, D + Math.cos(a) * (Rr + 0.15)], h = [-1.02 - 0.05 * Math.sin(t * 7), 1.62 + 0.05 * Math.sin(t * 9) + 0.10 * pul(t), D - 0.42]; return { x: mix(p[0], h[0], b), y: mix(p[1], h[1], b), z: mix(p[2], h[2], b), b }; };
    e.head = hp;
    return drive(K, e, { zD: 3, zK: 1, zS0: 1, zS1: 1, zRd: 1, zQ: 1, zJ: 1, zG: 1, zF: 1, zE: 1, zN: 1 }, (t) => { const k = pul(t), s1 = hs(t), s0 = ts(t), h_ = hp(t); return { zD: h_ ? [h_.x, h_.y, h_.z] : [0, 0, 0], zK: h_ ? h_.b : 0, zS0: s0, zS1: t < W0 || t > U1 + 0.02 ? s0 : Math.max(s1, s0 + 0.02), zRd: t > U0 ? mix(0.62, 0.95, sm(U0, U0 + 0.15, t)) : mix(mix(0.95, 0.62, sm(W0 + 0.2, W1, t)), 0.44, k), zQ: k, zJ: 1, zG: sm(W1 - 0.1, W1 + 0.1, t) * (1 - sm(U0, U0 + 0.1, t)), zF: sm(W0, W0 + 0.08, t) * (1 - 0.5 * sm(U1 - 0.12, U1, t)), zE: t < 0.07 ? 0.5 - 0.35 * t / 0.07 : t < T1 ? mix(0.15, D - 0.35, outE((t - 0.07) / (T1 - 0.07))) : D - 0.35, zN: t > T1 ? Math.exp(-(t - T1) * 9) : 0 }; });
  },
  // ═════ 1가젯: 고무줄 새총. dist = 벽까지 거리, height = 뛰어넘는 높이 ═════
  riz_sling: (THREE, opt) => {
    const o = { dist: 6, height: 1.9, y: 1.1, ...(opt || {}) }, D = o.dist, T0 = 0.08, T1 = T0 + 0.08 + D * 0.014, T2 = T1 + 0.16, FL = 0.24 + D * 0.03, T3 = T2 + FL, L = T3 + 0.45, E = D - 0.85, K = make(THREE, { ...o, life: L }, { seed: 31 }, BL, OR), R = K.rnd, Y = o.y;
    const hero = (t) => { if (t < T1) return { z: 0, y: 0, k: 0 }; if (t < T2) { const x = sm(T1, T2 - 0.02, t); return { z: -0.32 * x, y: -0.0, k: 0 }; } const x = clamp((t - T2) / FL), e = x * x * (1.6 - 0.6 * x); return { z: mix(-0.32, E, e), y: o.height * 4 * x * (1 - x) * (0.6 + 0.4 * x), k: x }; };
    const AC = `vec3 C(float u){float s=sin(3.14159*clamp(u,0.,1.));vec3 a=vec3(iA.x*.38,1.16+zY,zZ),b=vec3(iA.x*.26,${f3(Y)}+iA.x*.10,zE);return mix(a,b,u)+vec3(iA.x*.16*s,s*zX*zJ+zN*.22*sin(u*10.-uT*40.)*s,zN*.0);}`, inst = { iA: [-1, 0, 0, 0, 1, 0, 0, 0] };
    solo(K, T3 + 0.03, () => { tube(K, AC, `.155*zRd*(1.-.40*s_(u)*zX)`.replace('s_(u)', 'sin(3.14159*u)'), SLEEVE, { inst, seg: 50 }); hand(K, AC, { inst, size: '1.15', grip: 'zG', sq: 'zQ' }); });
    // 벽에 찰싹 붙는 손
    stage(K, { z: D, t0: T1, L: 0.6 }, () => { pow_(K, [{ p: [0, Y + 0.1, -0.25], s: 0.70, l: 0.26, b: 1 }]); bills(K, many(K.n(12, 6), () => ({ k: 'smoke', p: [(R() - 0.5) * 0.6, Y, -0.15], d: [(R() - 0.5) * 1.6, 0.9 * (R() - 0.3), -0.7 * R()], s: [0.15, 0.42], l: 0.42 })), { smoke: [0.52, 0.49, 0.47] }); debris(K, rockGeo(THREE), fling(K, K.n(9, 5), 0.8, { v: 3, s: 0.06, life: 0.55, hot: 0 }), { base: [0.30, 0.28, 0.28], y: Y, g: 14 }); });
    // 팽팽하게 당기는 순간: 떨리는 고무
    stage(K, { t0: T1 + 0.04, L: T2 - T1 }, () => { boing(K, [{ r: 0.9, y: 0.12 }, { r: 0.65, y: 1.1, b: 1 }]); });
    // 발사!
    stage(K, { t0: T2, L: 0.5 }, () => { pow_(K, [{ p: [0, 0.5, -0.4], s: 0.8, l: 0.24 }]); boing(K, [{ r: 1.6, y: 0.12 }]); dust(K, 18, 1.3, 0.5, { dir: Math.PI, s: 1.25 }); });
    // 날아가는 자취
    stage(K, { t0: T2, L: FL + 0.3 }, () => { const F = `float x=clamp(uT/${f3(FL)},0.,1.);`, PO = (x) => `(${x}*${x}*(1.6-.6*${x}))`; ribbon(K, many(K.n(9, 5), (i) => [i, i / 9, R(), i % 3 === 0 ? 1 : 0]).flat(), K.n(26, 15), `vec3 P(float u,vec4 A,float st){${F}float s=max(x-u*(.34+.22*A.z),0.),a=A.y*6.283+s*5.,d=.30+.20*A.z;return vec3(cos(a)*d,.95+sin(a)*d*1.5+${f3(o.height * 4)}*s*(1.-s)*(.6+.4*s),mix(-.32,${f3(E)},${PO('s')}));}`, `.125*(1.-u)*(.45+.7*A.z)*(1.-smoothstep(.70,1.,uP))`, { frag: BRUSH + `put(cl,bo*fade,.9);`, order: 9 });
      ribbon(K, many(4, (i) => [i, 0.15 + i * 0.22, 0, i % 2]).flat(), 36, `vec3 P(float u,vec4 A,float st){float a=u*6.28318,s=A.y,g=clamp((uT/${f3(FL)}-s)*3.5,0.,1.),d=.35+.75*g;return vec3(cos(a)*d,1.+sin(a)*d+${f3(o.height * 4)}*s*(1.-s)*(.6+.4*s),mix(-.32,${f3(E)},${PO('s')}));}`, `.06*step(A.y,uT/${f3(FL)})*(1.-clamp((uT/${f3(FL)}-A.y)*3.5,0.,1.))`, { frag: `float c=1.-smoothstep(.2,.55,y),e=1.-smoothstep(.65,.95,y);put(mix(a1,a2+vec3(.3),c),e,.8);`, order: 10 }); });
    // 착지
    stage(K, { z: E, t0: T3, L: 0.45 }, () => { boing(K, [{ r: 1.5, y: 0.12 }, { r: 1.0, y: 0.6, b: 1 }]); dust(K, 16, 1.2, 0.45, { s: 1.1 }); bills(K, many(K.n(12, 6), () => ({ k: 'spark', p: [0, 0.2, 0], d: pol(R() * 6.283, 1.0, 0.7 * R()), s: 0.034, l: 0.32, b: 1 })), { g: 4 }); });
    const e = fin(K, [{ t: T1, kind: 'grip', z: D }, { t: T2, kind: 'launch' }, { t: T3, kind: 'land', z: E }]); e.hero = hero; e.T = { grip: T1, launch: T2, land: T3 };
    return drive(K, e, { zJ: 1, zZ: 1, zY: 1, zE: 1, zX: 1, zRd: 1, zN: 1, zG: 1, zQ: 1 }, (t) => { const h = hero(t), z = t < T0 ? 0.5 - 0.35 * t / T0 : t < T1 ? mix(0.15, D - 0.18, outE((t - T0) / (T1 - T0))) : D - 0.18, st = clamp((z - h.z) / 6); return { zJ: t < T2 ? 1.05 : 1.05 * (1 - h.k), zZ: h.z + 0.05, zY: h.y, zE: z, zX: st, zRd: mix(1.05, 0.86, st) * (t > T1 && t < T2 ? 0.92 : 1), zN: t > T1 && t < T2 ? 0.05 + 0.5 * Math.exp(-(t - T1) * 22) : 0, zG: t > T1 ? 0.28 : 0, zQ: t > T0 && t < T1 ? 1.25 : t > T1 ? 0.55 + 0.25 * sm(T1, T1 + 0.1, t) : 1 }; });
  },
  // ═════ 2가젯: 고무 난타. 앞쪽 len칸, 폭 w ═════
  riz_flurry: (THREE, opt) => {
    const K = make(THREE, opt, { len: 3.6, w: 1.5, life: 1.95, seed: 37 }, BL, OR), { len: Z, w: Wd } = K.o, R = K.rnd, n = K.n(26, 20), TE = 1.52, PD = 0.25;
    const ev = many(n, (i) => { const last = i >= n - 2, k = i / (n - 2), f = Math.pow(k, 0.85); return { x: last ? (i % 2 ? 0.22 : -0.22) : (R() - 0.5) * Wd * 1.25, y: last ? 1.05 : 0.45 + 1.15 * R(), z: last ? Z : Z * (0.68 + 0.30 * R()), t: last ? TE - 0.12 : 0.06 + f * (TE - 0.36), s: i % 2 ? 1 : -1, big: last ? 1.75 : 0.82 + 0.36 * R(), c: (R() - 0.5) * 1.5 }; });
    const inst = { iA: ev.flatMap((e) => [e.x, e.y, e.z, e.t]), iB: ev.flatMap((e) => [e.s, e.big, e.c, R()]) };
    const AC = `float EX(){float x=(uT-iA.w)/${f3(PD)};return x<.38?1.-pow(1.-clamp(x/.38,0.,1.),3.):1.-pow(clamp((x-.46)/.54,0.,1.),1.8);}vec3 C(float u){float e=EX(),s=sin(3.14159*clamp(u,0.,1.));vec3 a=vec3(iB.x*.40,1.16,.0),b=mix(a+vec3(0.,0.,.35),iA.xyz,e);return mix(a,b,u)+vec3(iB.x*.35+iB.z,.30*iB.z,0.)*s*e*.55+vec3(.06*sin(u*12.-uT*50.),.05*sin(u*14.-uT*46.),0.)*s*e;}`, on = `(step(iA.w,uT)*step(uT,iA.w+${f3(PD)}))`;
    tube(K, AC, `.135*(.8+.25*iB.y)*(1.-.40*sin(3.14159*u)*EX())*(1.+.25*gs((u-clamp((uT-iA.w)/${f3(PD * 0.38)},0.,1.))*7.))`, SLEEVE, { inst, seg: 26, ring: 10, on }); hand(K, AC, { inst, size: `.95*iB.y`, grip: '1.', sq: `(uT-iA.w<${f3(PD * 0.36)}?1.25:uT-iA.w<${f3(PD * 0.52)}?.70:1.)`, on });
    // 주먹마다 만화 타격과 잔상
    solo(K, K.o.life, () => {
      pow_(K, ev.map((e, i) => ({ p: [e.x, e.y, e.z + 0.18], s: i >= n - 2 ? 0.95 : 0.36 * e.big + 0.10 * R(), t: e.t + PD * 0.34, l: i >= n - 2 ? 0.32 : 0.19, b: i % 3 === 0 })));
      ribbon(K, ev.flatMap((e, i) => [i, e.x, e.y, e.t]), 12, `vec3 P(float u,vec4 A,float st){float k=clamp((uT-A.w)/${f3(PD * 0.38)},0.,1.),e=1.-pow(1.-k,3.);vec3 a=vec3((mod(A.x,2.)<.5?-1.:1.)*.4,1.16,.4),b=vec3(A.y,A.z,${f3(Z * 0.9)});return mix(a,b,max(e-u*.55,0.));}`, `.20*(1.-u)*step(A.w,uT)*(1.-clamp((uT-A.w-.06)/.14,0.,1.))`, { frag: `float n=texture2D(tN,vec2(q.x*1.4-uT*3.,y*.4+vI*.3)).a;float w=y+(n-.5)*.5;float bo=1.-smoothstep(.55,.8,w),co=1.-smoothstep(.1,.3,w);float k=step(.5,fract(vI*.5+.1));put(mix(c0+c1*.6,c2+vec3(.2),co),bo*(1.-q.x)*.75,.6);`, order: 5 });
      bills(K, ev.flatMap((e) => many(K.n(5, 2), () => ({ k: 'spark', p: [e.x, e.y, e.z], d: [(R() - 0.5) * 1.5, 0.8 * (R() - 0.2), 0.7 * R()], s: 0.036, t: e.t + PD * 0.36, l: 0.24 + 0.12 * R(), b: R() < 0.6 }))), { g: 5 });
      dust(K, 16, 0.9, 1.0, { dir: Math.PI }); stage(K, { z: Z * 0.62, L: TE + 0.25 }, () => floor(K, Wd * 0.95, Z * 0.55, `float n=texture2D(tN,vec2(q.x*.8,q.y*.6-uT*1.6)).a,m=texture2D(tN,vec2(q.x*2.4,q.y*.5-uT*2.6)).r;float g=smoothstep(0.,.1,uP)*(1.-smoothstep(.88,1.,uP));float bd=(1.-smoothstep(.75,1.,abs(q.x)))*(1.-smoothstep(.75,1.,abs(q.y)));float ln=smoothstep(.55,.68,m);col=vec3(.012,.016,.045)+c1*(.12+.55*ln)+d1*ln*smoothstep(.2,1.,q.y)*.6;al=bd*(.42+.35*ln+.1*n)*g;oc=.85;`, { square: true }));
    });
    // 마지막 두 주먹
    stage(K, { z: Z, t0: TE - 0.12 + PD * 0.34, L: 0.5 }, () => { boing(K, [{ r: 1.7, y: 0.12 }, { r: 1.3, y: 1.05, b: 1 }]); dust(K, 16, 1.3, 0.5, { s: 1.2 }); });
    const hits = ev.map((e, i) => ({ t: e.t + PD * 0.34, kind: 'damage', x: e.x, z: e.z, last: i >= n - 2 })); return fin(K, hits);
  },
  // ═════ 1스타파워: 고무 게이지 [반복]. 발밑 고무 고리. fx.set(0~1), 가득 차면 튀어 오르며 반짝인다 ═════
  riz_gauge: (THREE, opt) => {
    const K = make(THREE, opt, { value: 0, r: 0.82, seed: 41 }, BL, OR), r = K.o.r, R = K.rnd; let v = K.o.value, s = v;
    const RC = `vec3 C(float u){float a=-u*6.28318+3.14159;float full=smoothstep(.985,1.,zV);float w=${f3(r)}*(1.+(.035*sin(a*6.+uT*14.)*full+.05*zN*sin(a*3.+uT*30.)));return vec3(sin(a)*w,.11+full*(.10+.10*sin(uT*7.))+.05*zN*sin(a*4.-uT*26.),cos(a)*w);}`;
    tube(K, RC, `(.030+.034*step(u,zV)*(1.+.25*sin(u*60.-uT*9.)*smoothstep(.985,1.,zV))+.030*gs((u-zV)*26.)*step(.01,zV)*step(zV,.985))`, `float on=step(u,zV),full=smoothstep(.985,1.,zV);float st=step(.5,fract(u*18.-uT*1.4*full));c=mix(glove*1.6,mix(suit*1.25,band*1.2,max(full*st,smoothstep(zV-.10,zV,u)*(1.-full))),on);`, { seg: 90, ring: 8, cap: 9999 });
    solo(K, 1, () => { floor(K, r * 1.35, r * 1.35, `float full=smoothstep(.985,1.,zV),n=texture2D(tN,vec2(a*.955,uT*.6)).a;float an=fract(.5+a/6.28318);float on=step(1.-an,zV);float R_=${f3(1 / 1.35)};float gl=exp(-abs(r-R_)*9.);col=vec3(.010,.013,.040)+(c1*.5+c2*.15*full)*gl*on+d1*full*gl*(.5+.5*sin(uT*7.));al=max(.42*(1.-smoothstep(.70,.80,r)),gl*on*.7);oc=.8;`);
      ribbon(K, many(3, (i) => [i, i / 3, 0, i % 2]).flat(), 40, `vec3 P(float u,vec4 A,float st){float a=u*6.28318,f=fract(uT*.8+A.y);float d=${f3(r)}*(1.-.25*f);return vec3(sin(a)*d,.15+f*1.7,cos(a)*d);}`, `.040*smoothstep(.985,1.,zV)*sin(3.14159*fract(uT*.8+A.y))`, { frag: `float c=1.-smoothstep(.2,.55,y),e=1.-smoothstep(.65,.95,y);put(mix(a1,a2+vec3(.3),c),e*.85,.7);`, order: 10 }); });
    const e = fin(K, [], true); let b = 0, lt = 0; e.set = (x) => { if (x > v + 0.001) b = 1; v = clamp(x); };
    return drive(K, e, { zV: 1, zN: 1 }, (t) => { const d = Math.min(0.05, Math.max(0, t - lt)); lt = t; s += (v - s) * (1 - Math.exp(-d * 14)); if (v >= 1 && s > 0.97) s = 1; b *= Math.exp(-d * 6); return { zV: s, zN: b }; });
  },
  // 게이지가 가득 찬 순간
  riz_full: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.7, seed: 43 }, OR, BL), R = K.rnd;
    solo(K, 0.7, () => { boing(K, [{ r: 1.5, y: 0.12 }, { r: 1.2, y: 0.8, b: 1 }, { r: 0.9, y: 1.5 }]); ribbon(K, many(K.n(8, 5), (i) => [i, i / 8, R(), i % 2]).flat(), 18, `vec3 P(float u,vec4 A,float st){float x=clamp(uP*1.5-u*.4,0.,1.),a=A.y*6.283+x*7.;float d=.75-.25*x;return vec3(sin(a)*d,.1+2.1*x*(.6+.5*A.z),cos(a)*d);}`, `.10*sin(3.14159*u)*(1.-smoothstep(.6,1.,uP))`, { frag: BRUSH + `put(cl,bo*.95,.9);` }); bills(K, [{ k: 'star', p: [0, 1.0, 0], s: [0.5, 1.7], l: 0.2 }, ...many(K.n(20, 10), () => ({ k: 'spark', p: pol(R() * 6.283, 0.6, 0.2), d: pol(R() * 6.283, 0.5, 1.4 * R() + 0.4), s: 0.036, l: 0.5, b: R() < 0.4 }))], { g: 2 }); });
    return fin(K);
  },
  // ═════ 2스타파워: 거리 조절 표시 [반복]. fx.setLen(3.2~6.4). 짧으면 굵고 주황, 길면 가늘고 파랑 ═════
  riz_aim: (THREE, opt) => {
    const K = make(THREE, opt, { len: 4.8, min: 3.2, max: 6.4, seed: 47 }, BL, OR), { min: A0, max: A1 } = K.o; let v = K.o.len, s = v, end;
    solo(K, 1, () => {
      K.add(new THREE.PlaneGeometry(1, 1, 1, 24).rotateX(-Math.PI / 2), K.mat(`varying vec2 q;varying float vZ;void main(){float y=.5-position.z;y=position.z+.5;q=vec2(position.x*2.,y);float W=mix(.30,.62,zP_);vZ=y*zLn;gl_Position=projectionMatrix*modelViewMatrix*vec4(q.x*W*(1.+.0),.05,.45+y*(zLn-.45),1.);}`, `varying vec2 q;varying float vZ;void main(){float x=abs(q.x);vec3 cc=mix(c1,d1,zP_),ch=mix(c2,d2,zP_);float ed=smoothstep(.80,.90,x)*(1.-smoothstep(.94,1.,x));float f=fract(vZ*1.25-uT*1.6+x*.45);float ar=smoothstep(0.,.05,f)*smoothstep(.42,.34,f);vec3 c=vec3(.010,.014,.040)+cc*.18+cc*ar*.65+(cc+ch*.4)*ed;put(c,max(.50,max(ar*.8,ed))*smoothstep(0.,.10,q.y)*(1.-smoothstep(.97,1.,x)),.92);}`), null, 2);
      end = floor(K, 1, 1, `float W=mix(.50,.95,zP_);float R_=W;float w=r;if(w>R_)discard;float x=r/R_;vec3 cc=mix(c1,d1,zP_),ch=mix(c2,d2,zP_);float rg=1.-smoothstep(.02,.06,abs(x-.93)),r2=(1.-smoothstep(.02,.05,abs(x-.66)))*step(.35,fract(a/6.28318*8.+uT*.6));float ce=1.-smoothstep(.16,.20,x);col=vec3(.010,.014,.040)+cc*.22+(cc+ch*.5)*max(rg,max(r2,ce));al=max(.55,max(rg,max(r2,ce)));oc=.93;`, { order: 3 });
      // 조절 가능한 최소·최대 눈금
      ribbon(K, [0, A0, 0, 1, 1, A1, 0, 0], 12, `vec3 P(float u,vec4 A,float st){return vec3((u-.5)*1.3,.06,A.y);}`, `.035`, { frag: `float e=1.-smoothstep(.6,.95,y);put(a1*.9+a2*.3,e*.85*step(.25,fract(q.x*7.)),.8);`, order: 2 });
    });
    const e = fin(K, [], true); let lt = 0; e.setLen = (x) => { v = clamp(x, A0, A1); };
    return drive(K, e, { zLn: 1, zP_: 1 }, (t) => { const d = Math.min(0.05, Math.max(0, t - lt)); lt = t; s += (v - s) * (1 - Math.exp(-d * 20)); end.position.z = s; return { zLn: s, zP_: clamp((A1 - s) / (A1 - A0)) }; });
  },
};
// 게임 모델 손을 대신할 장갑 모형 (정점 색은 단색): handGeometry(THREE, -1 | 1)
export const handGeometry = (THREE, side = 1) => handGeo(THREE, side);
