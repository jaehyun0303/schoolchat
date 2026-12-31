// 디톡 팡팡 "하쿠" 스킬 이펙트 (three.js 0.170, 외부 파일 없음)
// 사용: import { EFFECTS, afterimage } from './pop/haku_vfx3d.js';
//   const fx = EFFECTS.hak_atk(THREE, { step: 0 }); scene.add(fx.object); 매 프레임 if (!fx.update(t, dt)) { scene.remove(fx.object); fx.dispose(); }
// 공통 옵션: enemy(적 팀 = 빨강), low(디벗용 가볍게)
// 기준: 1 = 바닥 1칸, 원점 = 하쿠 발밑, +Z = 공격 방향. 조준 방향은 fx.object.rotation.y
//
//   hak_atk {step 0|1|2, len 3.4}  평타 3연타. 0 정권(한 방), 1 쌍권(두 방), 2 돌려차기(발차기 반경 2.3칸 앞 반원 + 앞으로 권압 len칸)
//       1.2초 안에 다시 때리면 다음 단계, 아니면 0부터. fx.hits 의 t 에 피해 (t, x, z / part 'kick' 또는 'wave')
//   hak_hit {power 0~1}            맞은 적 발밑
//   hak_ult {len 5, w 3}           궁극기 난식. 자세 0~0.45초, 난타 0.45~1.85초(점점 빨라짐), 정적, 전탄 관통 2.05초, 폭발 2.28초, 끝 3.4초
//       하쿠 위치·방향에 고정. fx.hits: 주먹마다 {t, x, z, big}, 관통 {t, kind 'pierce'}, 폭발 {t, last: true}
//       화면 흔들림: big인 주먹에 약하게, pierce에 중간, last에 크게. 팔은 때리는 동안 빠르게 번갈아 뻗기
//   hak_dash {dist 3.5}            1가젯 순보. 하쿠 위치는 fx.hero(t).z (앞으로 몇 칸), fx.T = { go .07, end .19 }. hide가 true인 동안 모델을 숨겨도 좋다
//       잔상: 0.055 / 0.085 / 0.115 / 0.15초에 afterimage(THREE, 하쿠모델, { life: .42 }) 를 찍어 scene에 넣고 update가 false면 dispose
//   hak_guard {time 0.8}           2가젯 자세. 앞의 고리가 남은 시간. 막으면 바로 dispose하고 hak_counter
//   hak_counter {r 3, from 0}      반격. from = 공격이 온 방향(라디안, 하쿠 기준). 피해는 0.08초
//   hak_sense [반복] / hak_mark {r} [반복]   1스타파워. sense는 하쿠 발밑(object.rotation.y를 적 쪽으로), mark는 적 발밑. 매 프레임 위치 맞추기
//   hak_heal {from: [{x, z}, …]}   2스타파워. 맞은 적 자리(하쿠 기준, 5명까지). 체력은 0.42초에 회복
//   [반복] 이펙트는 update가 계속 true라서 끝낼 때 직접 dispose()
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

// 하쿠: 푸른 투기 + 하늘빛. [짙은, 중간, 뜨거운]
const BL = [[0.004, 0.035, 0.36], [0.035, 0.36, 2.3], [0.70, 1.75, 2.8]], RO = [[0.0, 0.10, 0.42], [0.10, 1.00, 2.25], [1.0, 2.15, 2.75]];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
const BRUSH = `float n=texture2D(tN,vec2(q.x*1.3-uT*2.2,y*.35+vI*.29)).a,m=texture2D(tN,vec2(q.x*3.1-uT*3.4,q.y*.45+vI*.17)).r;float w=y+(n-.5)*.55+(m-.5)*.25;float bo=1.-smoothstep(.62,.80,w),mi=1.-smoothstep(.34,.50,w),co=1.-smoothstep(.10,.24,w);vec3 cl=mix(mix(c0,d0,step(.5,vB))*1.2,a1*1.05,mi);cl=mix(cl,a2*.95+vec3(.35),co*(1.-q.x*.5));float fade=smoothstep(1.,.55,q.x+(n-.5)*.6);`;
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
  return pose(1)[0];
}

/* 투기로 된 주먹. list = [{to 닿는 곳, t 시작, f 날아가는 시간, s 크기, x 어깨쪽, c 휘는 정도, b 하늘빛}] */
function fists(K, list, { order = 8, y0 = 1.15, ghost = 0 } = {}) {
  const inst = { iA: list.flatMap((e) => [...e.to, e.t]), iB: list.flatMap((e) => [e.x || 0, e.s, e.c || 0, e.b ? 1 : 0]), iC: list.flatMap((e) => [e.f || 0.1, e.h ?? 0.09, K.rnd(), e.fy ?? y0]) };
  const PATH = `vec3 pth(float x){vec3 a=vec3(iB.x*.36,iC.w,.35);return mix(a,iA.xyz,x)+vec3(sign(iB.x)*.25+iB.z,abs(iB.z)*.25,0.)*sin(3.14159*x);}`;
  const vs = (o) => `attribute vec4 iA,iB,iC;varying vec3 vN,vV,vO;varying float vK,vB,vM;${PATH}void main(){float t=uT-iA.w,k=t/iC.x,d=clamp((t-iC.x)/iC.y,0.,1.);vK=d;vB=iB.w;vM=iB.x;vO=position;if(t<0.||d>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}float x=1.-pw(1.-clamp(k,0.,1.),1.9);vec3 c=pth(x),f=normalize(pth(min(x+.04,1.04))-pth(x-.04)+1e-5),r=normalize(cross(vec3(0.,1.,0.),f)),u=cross(f,r);mat3 M=mat3(r,u,f);float st=k<1.?1.35:mix(.62,1.05,ez(d*3.));vec3 p=position;if(iB.x<0.)p.x*=-1.;p.xy*=1./sqrt(st);p.z*=st;float s=iB.y*(.55+.45*min(k*1.6,1.))*(1.+d*.35);vec3 n=normalize(mix(normal,normalize(position-vec3(0.,0.,.10)),.60));if(iB.x<0.)n.x*=-1.;vN=normalMatrix*(M*n);vec4 m=modelViewMatrix*vec4(c+M*(p*s+n*${f3(o)}),1.);vV=-m.xyz;m.xyz*=1.+${o ? '.035' : '0.'}*iB.y;gl_Position=projectionMatrix*m;}`;
  if (ghost) { K.add(handGeo(K.THREE), K.mat(vs(0), `varying vec3 vN,vV,vO;varying float vK,vB,vM;void main(){vec3 N=normalize(vN),V=normalize(vV);float f=1.-abs(dot(N,V)),u=dot(N,normalize(vec3(-.25,.9,.35)))*.5+.5;vec3 b=mix(c1,d1,vB),h=mix(c2,d2,vB);float cx=abs(fract(vO.x/.15)-.5)*.15,cz=smoothstep(.02,.10,vO.z)*step(abs(vO.x),.20);vec3 c=mix(mix(c0,d0,vB)*1.1+b*.12,b*.85,smoothstep(.40,.62,u));c=mix(c,h*.75,smoothstep(.78,.90,u));c+=h*.85*smoothstep(.55,.92,f);c*=1.-.6*(1.-smoothstep(.006,.022,.075-cx))*cz;put(c,(.88+.12*f)*(1.-vK),.95);}`, { a: BL, b: RO }), inst, order); return; }
  K.add(handGeo(K.THREE), K.mat(vs(0.05), `varying vec3 vN,vV,vO;varying float vK,vB,vM;void main(){if(gl_FrontFacing==(vM>=0.))discard;float n=texture2D(tN,vO.xy*.9+vO.z).a;if(vK>.40||n<vK*1.6-.1)discard;gl_FragColor=vec4(tm(mix(c0,d0,vB)*.16),1.);}`, { solid: true, side: K.THREE.DoubleSide, a: BL, b: RO }), inst, order - 1);
  K.add(handGeo(K.THREE), K.mat(vs(0), `varying vec3 vN,vV,vO;varying float vK,vB,vM;void main(){vec3 N=normalize(vN),V=normalize(vV);if(dot(N,V)<0.)N=-N;float n=texture2D(tN,vO.xy*.9+vO.z).a,m=texture2D(tN,vec2(vO.x*1.3,vO.z*.6+uT*2.4)+vO.y*.4).r;float e=n-(vK*1.1-.1);if(e<0.)discard;float f=pw(1.-dot(N,V),1.6),l=dot(N,normalize(vec3(-.35,.8,.45)))*.5+.5;vec3 a=mix(c0,d0,vB),b=mix(c1,d1,vB),h=mix(c2,d2,vB);float fw=smoothstep(.50,.66,texture2D(tN,vec2(vO.x*1.2+vO.y*.6,vO.z*.35+uT*3.2)).a);float up_=dot(N,normalize(vec3(-.25,.90,.35)))*.5+.5;vec3 c=mix(a*.55,a*1.1+b*.20,smoothstep(.30,.42,up_));c=mix(c,b*.80,smoothstep(.56,.66,up_+fw*.06));c=mix(c,h*.72+b*.15,smoothstep(.86,.92,up_+fw*.05));c+=b*fw*.35*(1.-smoothstep(.3,.8,up_));float cx=abs(fract(vO.x/.15)-.5)*.15,cz=smoothstep(.02,.10,vO.z)*step(abs(vO.x),.20)*step(-.13,vO.y);c=mix(c,a*.45,(1.-smoothstep(.006,.022,.075-cx))*cz*.85);float rm=smoothstep(.55,.90,f);c+=(b*.8+h*.55)*rm;c=mix(c,vec3(2.2,2.5,2.8),smoothstep(.975,.985,max(dot(N,normalize(normalize(vec3(-.35,.85,.45))+V)),0.)));c+=h*1.1*(1.-smoothstep(0.,.12,e))*step(.01,vK);gl_FragColor=vec4(tm(c),1.);}`, { solid: true, side: K.THREE.DoubleSide, a: BL, b: RO }), inst, order);
  // 주먹이 지나간 자리: 굵은 붓결
  const m = ribbon(K, list.flatMap((e, i) => [i, 0, 0, e.b ? 1 : 0]), 16, `attribute vec4 iB,iC,iD;${PATH.replace(/iA\.xyz/g, 'iD.xyz')}vec3 P(float u,vec4 A,float st){float t=uT-iD.w,x=1.-pw(1.-clamp(t/iC.x,0.,1.),1.9);return pth(max(x-u*.62,0.));}`, `iB.y*.30*(1.-u*.92)*step(0.,uT-iD.w)*(1.-clamp((uT-iD.w-iC.x)/(iC.y+.03),0.,1.))`, { a: BL, b: RO, frag: BRUSH + `put(cl,bo*fade*.95,.85);`, order: order - 2 });
  for (const [k, v] of [['iB', inst.iB], ['iC', inst.iC], ['iD', inst.iA]]) m.geometry.setAttribute(k, new K.THREE.InstancedBufferAttribute(new Float32Array(v), 4));
}
/* 투기 폭발: 충격파 껍질 + 휘감는 붓결 + 푸른 불길. list = [{p, s 크기, t, l, b, f 불길 수}] */
function burst(K, list, { order = 12, arcs = 3, smoke = [0.05, 0.08, 0.20] } = {}) {
  const T = K.THREE, R = K.rnd;
  K.add(new T.SphereGeometry(1, K.n(30, 18), K.n(20, 12)), K.mat(`attribute vec4 iA,iB;varying vec3 vN,vV,vO;varying float vK,vB,vS;void main(){vK=(uT-iB.x)/iB.y;vB=iB.z;vS=iB.w;vO=position;if(vK<0.||vK>1.){gl_Position=vec4(2.,2.,2.,1.);return;}float g=ez(vK*1.7),n=texture2D(tN,position.xy*.5+position.z*.4+vS).a;vec3 p=position*(1.+(n-.5)*.35*g);p.z*=.80;p.z+=g*.18;vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(iA.xyz+p*iA.w*mix(.12,1.,g),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec3 vN,vV,vO;varying float vK,vB,vS;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV))),k=vK;float n=texture2D(tN,vec2(atan(vO.y,vO.x)*.955+vS,vO.z*.6-uT*1.6)).a,m=texture2D(tN,vO.xy*.9+vO.z*.5+vS*3.-uT*.5).r;float w=smoothstep(.45,.75,n*.6+m*.5);float er=mix(-.15,1.05,smoothstep(.10,1.,k)),d=n*.55+m*.5+f*.12-er;if(d<0.)discard;vec3 a1=mix(c1,d1,vB),a2=mix(c2,d2,vB);float rim=pw(f,3.2),ed=1.-smoothstep(0.,.10,d);vec3 c=mix(c0,d0,vB)*.9+a1*(w*.75+rim*.9)+a2*(rim*rim*.9+ed*.75+pw(w,3.)*.25*(1.-k));put(c,clamp(.10+.50*w*(.35+f)+rim*.9+ed*.7,0.,1.)*(1.-smoothstep(.45,.90,k)),.72);}`, { side: T.FrontSide, a: BL, b: RO }), { iA: list.flatMap((e) => [...e.p, e.s]), iB: list.flatMap((e) => [e.t || 0, e.l || 0.36, e.b ? 1 : 0, R()]) }, order);
  // 휘감아 도는 두꺼운 붓결
  const A = [], C = [], D = []; for (const e of list) for (let j = 0; j < K.n(e.arcs ?? arcs, Math.min(2, e.arcs ?? arcs)); j++) { A.push(R() * 40, R() * 6.283, R(), (j + (e.b ? 1 : 0)) % 2); C.push(...e.p, e.s); D.push((e.t || 0) + 0.012 * j, (e.l || 0.36) * (0.75 + 0.3 * R()), 0, 0); }
  if (A.length) { const m = ribbon(K, A, K.n(22, 14), `attribute vec4 iB,iC;vec3 P(float u,vec4 A,float st){float k=clamp((uT-iC.x)/iC.y,0.,1.),h=ez(k*1.5);vec3 ax=normalize(vec3(hh(A.x)-.5,hh(A.x+3.)-.5,.75)),e1=normalize(cross(ax,vec3(.03,1.,.02))),e2=cross(ax,e1);float th=A.y+(h*3.6-u*mix(.4,2.7,h))*(hh(A.x+7.)>.5?1.:-1.),d=iB.w*mix(.35,1.02+.25*A.z,h);return iB.xyz+(e1*cos(th)+e2*sin(th))*d;}`, `min(iB.w*.20,.19+iB.w*.03)*pw(sin(3.14159*pw(u,.6)),1.2)*step(iC.x,uT)*(1.-smoothstep(.35,.85,clamp((uT-iC.x)/iC.y,0.,1.)))`, { a: BL, b: RO, frag: BRUSH + `put(cl,bo*.95,.9);`, order: order + 1 }); m.geometry.setAttribute('iB', new T.InstancedBufferAttribute(new Float32Array(C), 4)); m.geometry.setAttribute('iC', new T.InstancedBufferAttribute(new Float32Array(D), 4)); }
  // 불길과 번쩍임
  const X = []; for (const e of list) { const n = K.n(e.f ?? 7, Math.ceil((e.f ?? 7) * 0.5)), t = e.t || 0, l = e.l || 0.36; if (e.s > 0.6) X.push({ k: 'glow', p: e.p, s: [e.s * 0.5, e.s * 1.1], t, l: l * 0.55, b: 1 }); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R(), d = e.s * (0.55 + 0.45 * R()); X.push({ k: i % 3 === 0 && e.s > 0.8 ? 'fire' : 'flame', p: e.p, d: [Math.cos(a) * d, Math.sin(a) * d * 0.8 + 0.12 * e.s, d * 0.45 * (R() - 0.2)], s: [e.s * 0.20, e.s * (0.36 + 0.20 * R())], t: t + 0.03 * R(), l: l * (0.8 + 0.45 * R()), b: i % 2 }); } }
  if (X.length) bills(K, X, { g: 0, a: BL, b: RO, smoke, order: order - 1, push: 0.3 });
}
// 앞으로 뚫고 나가는 바람 굴. z0 → z1, 반지름 r0 → r1
function gale(K, z0, z1, r0, r1, { y = 1.12, sy = 0.8, sp = 3, dens = 1, order = 6, a = BL, end = 0.75, tf = 0.12 } = {}) {
  return K.add(grid(K.THREE, K.n(40, 24), 12), K.mat(`varying vec2 q;varying vec3 vN,vV;void main(){q=position.xy;float h=min(1.,uT/${f3(tf)}),v=q.y*h,a=q.x*6.28318,r=mix(${f3(r0)},${f3(r1)},pw(v,.8));float n=texture2D(tN,vec2(q.x*3.,v*1.2-uT*${f3(sp * 0.6)})).a;r*=.88+.26*n;vec3 nn=vec3(cos(a),sin(a),-.2);vec4 m=modelViewMatrix*vec4(cos(a)*r,${f3(y)}+sin(a)*r*${f3(sy)},mix(${f3(z0)},${f3(z1)},v),1.);vN=normalMatrix*nn;vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec2 q;varying vec3 vN,vV;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));float tw=q.x+q.y*.22-uT*.35;float n=texture2D(tN,vec2(tw*3.,q.y*.55-uT*${f3(sp)})).a,m=texture2D(tN,vec2(tw*7.,q.y*.8-uT*${f3(sp * 1.6)})).r;float s=smoothstep(.46,.70,n*.55+m*.5),c=smoothstep(.66,.80,n*.55+m*.5);float ed=smoothstep(0.,.10,q.y)*(1.-smoothstep(.72,1.,q.y+(n-.5)*.35))*(1.-smoothstep(${f3(end)},1.,uP));vec3 col=c0*1.1+mix(c1,d1,m)*(s*.95+.10)+c2*c*.75;put(col,(s*.85+c*.3+.10)*ed*(.45+.6*f)*${f3(dens)},.82);}`, { a, b: RO }), null, order);
}
// 공기가 밀려나는 고리 (앞을 본 원). list = [{z, y, r, t, l, b}]
const airs = (K, list) => { const m = ribbon(K, list.flatMap((e, i) => [i, 0, 0, e.b ? 1 : 0]), K.n(44, 26), `attribute vec4 iB,iC;vec3 P(float u,vec4 A,float st){float k=clamp((uT-iC.x)/iC.y,0.,1.),a=u*6.28318,d=iB.z*(.30+.70*ez(k))*(1.+.018*sin(a*7.+A.x*3.));return vec3(iC.z+cos(a)*d,iB.y+sin(a)*d*.92,iB.x-k*.3);}`, `.085*iB.z*step(iC.x,uT)*(1.-clamp((uT-iC.x)/iC.y,0.,1.))`, { a: BL, b: RO, frag: `float c=1.-smoothstep(.15,.50,y),e=1.-smoothstep(.60,.95,y);put(mix(a1,a2+vec3(.25),c),e*.9,.75);`, order: 9 }); m.geometry.setAttribute('iB', new K.THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((e) => [e.z, e.y ?? 1.12, e.r, 0])), 4)); m.geometry.setAttribute('iC', new K.THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((e) => [e.t || 0, e.l || 0.24, e.x || 0, 0])), 4)); };
const sparks = (K, n, p, r, { t = 0, l = 0.34, fwd = 0, s = 0.036 } = {}) => bills(K, many(K.n(n, Math.ceil(n / 2)), () => { const a = K.rnd() * 6.283, d = r * (0.5 + 0.6 * K.rnd()); return { k: 'spark', p, d: [Math.cos(a) * d, Math.sin(a) * d * 0.8, fwd * K.rnd()], s, t, l: l * (0.7 + 0.5 * K.rnd()), b: K.rnd() < 0.4 }; }), { g: 4, a: BL, b: RO });
const dust = (K, n, r, L, { p = [0, 0.12, 0], dir = null, s = 1, t0 = 0 } = {}) => { const R = K.rnd; bills(K, many(K.n(n, Math.ceil(n / 2)), (i) => { const a = dir === null ? i / n * 6.283 + R() * 0.4 : dir + (R() - 0.5) * 1.4; return { k: 'smoke', p, d: [Math.sin(a) * r * (0.5 + 0.6 * R()), 0.35 * R(), Math.cos(a) * r * (0.5 + 0.6 * R())], s: [0.18 * s, 0.5 * s], t: t0 + 0.05 * R(), l: L * (0.65 + 0.35 * R()) }; }), { g: 0, smoke: [0.50, 0.51, 0.58] }); };
// 바닥을 훑고 지나가는 권압 자국
const sweepF = (K, w, D, tf) => floor(K, w, D / 2, `float n=texture2D(tN,vec2(q.x*.9,q.y*.5-uT*1.2)).a,m=texture2D(tN,vec2(q.x*2.8,q.y*.45-uT*2.)).r;float v=q.y*.5+.5,h=clamp(uT/${f3(tf)},0.,1.)*1.1;float g=smoothstep(h,h-.08,v);float wd=mix(.35,1.,v),x=abs(q.x)/wd;float bd=(1.-smoothstep(.55,1.,x+(n-.5)*.4));float ln=smoothstep(.52,.68,m);float hd=exp(-abs(h-v)*9.);col=vec3(.008,.014,.05)+c1*(.10+.75*ln+hd*.7)+c2*hd*ln*.5;al=bd*g*(.35+.5*ln+hd*.3)*(1.-smoothstep(.45,1.,uP))*smoothstep(0.,.12,v);oc=.85;`, { square: true });

/* 권압 궤적: 눈으로 못 좇을 만큼 빠르게 꽂히는 창 같은 빛. list 항목은 fists와 같다 */
function lances(K, list, { order = 9, tail = 0.80 } = {}) {
  const m = ribbon(K, list.flatMap((e, i) => [i, 0, 0, e.b ? 1 : 0]), 26, `attribute vec4 iB,iC,iD;varying float vF;vec3 pth(float x){vec3 a=vec3(iB.x*.30,1.18,.30);return mix(a,iD.xyz,x)+vec3(iB.z,abs(iB.z)*.3,0.)*sin(3.14159*x);}vec3 P(float u,vec4 A,float st){float t=uT-iD.w,x=1.-pw(1.-clamp(t/iC.x,0.,1.),1.4),b=pw(clamp((t-iC.x*.8)/iC.y,0.,1.),.7);vF=b;float lo=max(x-${f3(tail)},b*x);return pth(mix(x*1.03,lo,u));}`, `iB.y*.15*(pw(smoothstep(0.,.26,u),1.3)*pw(1.-u,.6))*step(0.,uT-iD.w)*(1.-pw(clamp((uT-iD.w-iC.x*.8)/iC.y,0.,1.),1.6))`, { a: BL, b: RO, frag: `float n=texture2D(tN,vec2(q.x*1.1-uT*5.,q.y*.5+vI*.37)).a,w=y+(n-.5)*.35;float bo=1.-smoothstep(.70,.92,w),mi=1.-smoothstep(.36,.54,w),co=1.-smoothstep(.12,.30,w+q.x*.22);vec3 c=mix(mix(c0,d0,step(.5,vB))*.9,a1*1.1,mi);c=mix(c,vec3(1.9,2.4,2.9),co);put(c,bo*(1.-smoothstep(.55,1.,q.x)*.8),mix(.95,.6,co));`, order });
  for (const [k, v] of [['iB', list.flatMap((e) => [e.x || 0, e.s, e.c || 0, 0])], ['iC', list.flatMap((e) => [e.f, e.slow ? 0.26 : 0.15 + 0.07 * e.s, 0, 0])], ['iD', list.flatMap((e) => [...e.to, e.t])]]) m.geometry.setAttribute(k, new K.THREE.InstancedBufferAttribute(new Float32Array(v), 4));
}
/* 허공이 뚫리는 원형 충격파. 주먹이 나간 방향을 바라보고 눕는다. list = [{p, s, t, l, b}] */
function shocks(K, list, { order = 13 } = {}) {
  K.add(new K.THREE.PlaneGeometry(2, 2), K.mat(`attribute vec4 iA,iB;varying vec2 q;varying float vK,vB,vS;void main(){vK=(uT-iB.x)/iB.y;vB=iB.z;vS=iB.w;q=position.xy;if(vK<0.||vK>1.){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 d=normalize(iA.xyz-vec3(0.,1.15,-1.2)),r=normalize(cross(vec3(0.,1.,0.),d)),u=cross(d,r);vec3 lp=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;vec3 cv=normalize(iA.xyz-lp),r2=normalize(cross(vec3(0.,1.,0.),cv)),u2=cross(cv,r2);r=normalize(mix(r,r2,.35));u=normalize(mix(u,u2,.35));vec4 m=modelViewMatrix*vec4(iA.xyz+(r*q.x+u*q.y)*iA.w-d*.10+d*vK*.35*iA.w,1.);m.xyz*=.97;gl_Position=projectionMatrix*m;}`,
    `varying vec2 q;varying float vK,vB,vS;void main(){float r=length(q);if(r>1.)discard;float a=atan(q.y,q.x),k=vK,g=mix(.22,.96,ez(k*1.7));float n=texture2D(tN,vec2(a*.6366+vS,r*.35-k*.5)).a,m=texture2D(tN,vec2(a*2.5465+vS*3.,r*.30-k*.7)).r,w0=texture2D(tN,vec2(a*.3183+vS*2.,k*.4)).a;float R_=g*(.88+.12*w0);float th=mix(.42,.10,smoothstep(0.,.8,k));float d=(R_-r)/th;if(d<0.)discard;float bd=1.-smoothstep(.0,1.,d);float st=smoothstep(.42,.66,n*.5+m*.55);float rim=(1.-smoothstep(.06,.20,d))*(.55+.45*smoothstep(.30,.60,m));float al=max(rim,bd*(.25+.95*st));float co=1.-smoothstep(.0,.38+.10*(m-.5),r/max(1.-k*3.2,.02));vec3 a1=mix(c1,d1,vB),a2=mix(c2,d2,vB);vec3 c=mix(mix(c0,d0,vB)*1.2,a1*1.1,smoothstep(.15,.7,bd*(.5+st)));c=mix(c,a2+.35,rim*(1.-.5*k));c=mix(c,vec3(2.3,2.7,3.),co*step(k,.31));al=max(al,co*step(k,.31));al*=1.-smoothstep(.50,1.,k+(n-.5)*.35);put(c,al,.80);}`, { a: BL, b: RO }),
    { iA: list.flatMap((e) => [...e.p, e.s]), iB: list.flatMap((e) => [e.t || 0, e.l || 0.3, e.b ? 1 : 0, K.rnd()]) }, order);
}
// 바닥에서 솟는 푸른 불길 벽. grow = 퍼지는 시간(0이면 제자리)
const wallF = (K, r, h, { grow = 0, order = 4, end = 0.84, n = 7, al = 0.88 } = {}) => K.add(grid(K.THREE, K.n(80, 44), 9), K.mat(`varying vec2 q;void main(){q=position.xy;float a=q.x*6.28318,n=texture2D(tN,vec2(q.x*4.,q.y*.5-uT*.8)).a,g=${grow ? `ez(uT/${f3(grow)})` : '1.'};float r=${f3(r)}*mix(.15,1.,g)*(1.+${grow ? '.22' : '-.14'}*q.y*n);gl_Position=projectionMatrix*modelViewMatrix*vec4(sin(a)*r,.03+q.y*${f3(h)}*${grow ? '(1.-.55*uP)*min(1.,uT*12.)' : '1.'},cos(a)*r,1.);}`, `varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*${n}.,q.y*.45-uT*1.3)).a,m=texture2D(tN,vec2(q.x*${n * 2 - 1}.,q.y*.9-uT*2.3)).r;float h=n*.75+m*.40-q.y*.95-.12;float al=smoothstep(.02,.16,h),ho=smoothstep(.18,.44,h);float f=smoothstep(0.,.08,uP)*(1.-smoothstep(${f3(end)},1.,uP+(n-.5)*.2));put(mix(c0*1.4+c1*.5,d1,ho)+c2*pw(ho,3.)*.8,al*f*${f3(al)},.78);}`, { a: BL, b: RO }), null, order);

/* 바닥에 새겨진 눈송이. 가운데에서 바깥으로 그어지며 빛난다. grow = 다 그려지는 시간, beat = 맥박 시작 시각 */
const SEG = `float sg(vec2 p,vec2 a,vec2 b){vec2 e=b-a,w=p-a;return length(w-e*clamp(dot(w,e)/dot(e,e),0.,1.));}float SNOW(vec2 q){float r=length(q),a=mod(atan(q.x,q.y)+.5235988,1.0471976)-.5235988;vec2 p=r*vec2(cos(a),abs(sin(a)));vec2 u=vec2(.5,.8660254),m=vec2(.8660254,.5);
float d=sg(p,vec2(.17,0.),vec2(.88,0.))-mix(.034,.022,r);d=min(d,sg(p,vec2(.385,0.),vec2(.385,0.)+u*.150)-.021);d=min(d,sg(p,vec2(.56,0.),vec2(.56,0.)+u*.215)-.023);d=min(d,sg(p,vec2(.73,0.),vec2(.73,0.)+u*.125)-.018);
d=min(d,(abs(p.x-.915)*.72+p.y*1.15)-.052);vec2 e=vec2(.56,0.)+u*.215;d=min(d,(abs(p.x-e.x)+abs(p.y-e.y))*.72-.036);
d=min(d,max(abs(p.x-.245)-.016,-.0+p.y-.16));d=min(d,sg(p,m*.30,m*.50)-.020);d=min(d,sg(p,m*.50,m*.50+vec2(-.085,.0))-.014);d=min(d,(abs(dot(p-m*.56,m))+abs(dot(p-m*.56,vec2(-m.y,m.x))))*.72-.030);d=min(d,abs(r-.125)-.017);return d;}`;
function snowF(K, R, { grow = 0.42, beat = 0.45, end = 0.84, order = 1, y = 0.026, plate = 0.86, power = 1, spin = 0 } = {}) {
  const m = floor(K, R, R, `float dr=clamp(uT/${f3(grow)},0.,1.),fr=ez(dr)*1.08;float f=1.-smoothstep(${f3(end)},1.,uP);float n=texture2D(tN,q*1.3).a,n2=texture2D(tN,q*3.1+.3).r,n3=texture2D(tN,vec2(a*.6366,r*.8-uT*.9)).a;vec2 q0=${spin ? `mat2(cos(uT*${f3(spin)}),sin(uT*${f3(spin)}),-sin(uT*${f3(spin)}),cos(uT*${f3(spin)}))*q` : 'q'};float d=SNOW(q0)-.007;float on=smoothstep(fr,fr-.10,r+(n-.5)*.10),hd=exp(-abs(r-fr)*16.)*(1.-smoothstep(.85,1.,dr));float in_=smoothstep(.004,-.004,d),ed=1.-smoothstep(.0020,.0068,abs(d)),e2=(1.-smoothstep(.002,.006,abs(d+.0125)))*in_;float gl=exp(-max(d,0.)*17.),g2=exp(-max(d,0.)*5.);
float pu=${beat < 0 ? '0.' : `pw(.5+.5*sin(r*11.-(uT-${f3(beat)})*24.),6.)*smoothstep(${f3(beat)},${f3(beat + 0.08)},uT)`};float rad=1.-smoothstep(.72,1.,r+(n-.5)*.22);
vec3 st=mix(vec3(.003,.007,.036),vec3(.010,.028,.105),n2*.7+n*.3);col=st*.55+c1*(g2*.018+gl*.15)*(.6+.8*n3)*${f3(power)};
float gr=smoothstep(.45,.80,n2*.6+n3*.5),ho=exp(-r*2.6);vec3 ch=vec3(.002,.008,.040)+c0*.25*gr+c1*(.42*exp(min(d,0.)*85.)+.07*gr*gr+.70*pu+.22*ho)+d1*(.22*gr*gr*gr*step(.5,n)+.55*pu+.25*ho);col=mix(col,ch,in_*.95);col+=(d1*1.0+d2*.78)*ed*(.55+.75*n3+.6*pu)+(c1*.35+d1*.20)*e2*smoothstep(.35,.75,n3);col*=on;col+=(d1+d2*.7)*hd*max(in_,ed)*1.4;
al=max(rad*${f3(plate)}*smoothstep(0.,.06,uT),max(in_,ed))*f*max(on,.0)+hd*max(in_,ed)*f;al=max(al,gl*.40*on*f);oc=.93;`, { y, order });
  m.material.fragmentShader = m.material.fragmentShader.replace('varying vec2 q;void main()', SEG + 'varying vec2 q;void main()'); return m;
}
/* 눈송이 틈에서 솟는 푸른 빛기둥. 바깥으로 벌어지며 위로 흩어진다 */
const shaftW = (K, r0, r1, h, { order = 4, dens = 1, n = 5, a = BL, b = RO } = {}) => K.add(grid(K.THREE, K.n(84, 48), 8), K.mat(`varying vec2 q;varying float vW;void main(){q=position.xy;float a=q.x*6.28318,m=texture2D(tN,vec2(q.x*${n}.,.31)).a;float r=mix(${f3(r0)},${f3(r1)},q.y);vec3 p=vec3(sin(a)*r,.03+q.y*${f3(h)}*(.55+.75*m),cos(a)*r);vec4 v=modelViewMatrix*vec4(p,1.);vec3 N=normalize(normalMatrix*vec3(sin(a),.2,cos(a)));vW=abs(dot(N,normalize(v.xyz)));gl_Position=projectionMatrix*v;}`, `varying vec2 q;varying float vW;void main(){float s=texture2D(tN,vec2(q.x*${n}.+uT*.05,.31)).a,t=texture2D(tN,vec2(q.x*${n * 3}.-uT*.10,.62)).r,u=texture2D(tN,vec2(q.x*${n * 2}.,q.y*.35-uT*.45)).g;float k=smoothstep(.42,.80,s*.6+t*.5),y=q.y;float f=smoothstep(0.,.14,uP)*(1.-smoothstep(.82,1.,uP));float al=k*.95*smoothstep(0.,.16,y)*pw(1.-y,1.5)*(.55+.75*u)*(.35+.65*vW);float ho=k*k*pw(1.-y,3.);put(c1*1.0+d1*.5*k+d2*ho*.9,al*f*${f3(dens)},.62);}`, { a, b }), null, order);

export const EFFECTS = {
  /* ═════ 평타: 무술 3연타. step 0 정권, 1 쌍권, 2 돌려차기(마무리). len = 권압이 닿는 거리 ═════ */
  hak_atk: (THREE, opt) => {
    const st = (opt && opt.step) || 0, L = st === 2 ? 0.95 : 0.62, K = make(THREE, { ...opt, life: L }, { len: 3.4, seed: 7 + st }, BL, RO), D = K.o.len, R = K.rnd;
    if (st < 2) {
      const F = st === 0 ? [{ to: [0, 1.12, D], t: 0.03, f: 0.12, h: 0.16, s: 1.30, x: -1 }] : [{ to: [-0.34, 1.02, D * 0.92], t: 0.02, f: 0.11, h: 0.15, s: 1.05, x: -1, c: -0.25 }, { to: [0.34, 1.22, D], t: 0.10, f: 0.11, h: 0.16, s: 1.15, x: 1, c: 0.25, b: 1 }];
      solo2(K, L, () => { fists(K, F); airs(K, F.flatMap((e, j) => many(3, (i) => ({ z: D * (0.22 + 0.27 * i), r: (0.42 + 0.16 * i) * e.s, x: e.to[0] * (0.3 + 0.3 * i), t: e.t + 0.025 + i * 0.03, b: (i + j) % 2 }))));
        // 주먹을 감고 도는 권풍
        ribbon(K, many(K.n(6, 4), (i) => [i, i / 6, R(), i % 3 === 0 ? 1 : 0]).flat(), 24, `vec3 P(float u,vec4 A,float st){float x=1.-pw(1.-clamp((uT-.03)/.17,0.,1.),1.8),z=max(x-u*(.40+.25*A.z),0.),a=A.y*6.28318+z*8.-uT*9.,d=(.16+.44*z)*(.8+.4*A.z);return vec3(cos(a)*d,1.12+sin(a)*d,.4+z*${f3(D - 0.4)});}`, `.14*(1.-u)*smoothstep(0.,.14,u)*(.5+.7*A.z)*(1.-smoothstep(.28,.60,uP))`, { frag: BRUSH + `put(cl,bo*fade,.9);`, order: 9 });
        burst(K, F.map((e) => ({ p: [e.to[0], e.to[1], e.to[2] + 0.05], s: e.s * 0.66, t: e.t + e.f, l: 0.38, b: e.b, f: 9 }))); gale(K, 0.35, D * 0.95, 0.12, st ? 0.62 : 0.52, { end: 0.35, dens: 0.8 }); for (const e of F) sparks(K, 14, e.to, 0.8, { t: e.t + e.f, fwd: 0.9 }); dust(K, 8, 0.7, 0.36, { dir: Math.PI }); });
      stage(K, { z: D / 2 + 0.2, L: 0.5 }, () => sweepF(K, 0.75, D, 0.16));
      return fin(K, F.map((e) => ({ t: e.t + e.f, kind: 'damage', x: e.to[0], z: e.to[2] })));
    }
    // 돌려차기: 두 겹 발차기 궤적 → 앞으로 터지는 권압
    solo2(K, 0.62, () => { arcBlade(K, { r: 2.1, w: 1.10, h: 1.05, span: 3.9, tilt: 0.75, a: BL }); arcBlade(K, { r: 1.75, w: 0.60, h: 1.35, span: 3.5, tilt: 0.95, a: RO, lag: 0.07 }); arcBlade(K, { r: 2.3, w: 0.36, h: 0.70, span: 3.2, tilt: 0.5, a: BL, lag: 0.14 }); dust(K, 16, 1.6, 0.5); sparks(K, 20, [0, 1.1, 1.6], 1.4, { t: 0.10, fwd: 1.2 }); });
    stage(K, { t0: 0.10, L: 0.55 }, () => { airs(K, many(4, (i) => ({ z: D * (0.35 + 0.22 * i), r: 0.75 + 0.22 * i, t: i * 0.035, l: 0.30, b: i % 2 }))); ribbon(K, many(K.n(12, 7), (i) => [i, i / 12, R(), i % 3 === 0 ? 1 : 0]).flat(), 18, `vec3 P(float u,vec4 A,float st){float x=ez(uT/.22),z=max(x-u*(.45+.3*A.z),0.),a=(A.y-.5)*2.2,d=.25+z*${f3(D)};return vec3(sin(a*.55)*d,.5+1.2*A.z+z*.2,cos(a*.55)*d);}`, `.19*(1.-u)*smoothstep(0.,.16,u)*(.5+.7*A.z)*(1.-smoothstep(.40,.85,uP))`, { frag: BRUSH + `put(cl,bo*fade,.9);`, order: 9 }); });
    stage(K, { t0: 0.20, L: 0.70 }, () => { burst(K, [{ p: [0, 1.15, D * 0.92], s: 1.30, l: 0.55, f: 14, arcs: 5 }, { p: [-1.0, 0.95, D * 0.72], s: 0.70, t: 0.05, l: 0.44, b: 1, f: 7 }, { p: [1.0, 1.15, D * 0.74], s: 0.70, t: 0.08, l: 0.44, b: 1, f: 7 }]); sparks(K, 26, [0, 1.1, D * 0.9], 1.5, { fwd: 1.0, l: 0.45 }); dust(K, 12, 1.2, 0.5, { p: [0, 0.12, D * 0.85] }); });
    stage(K, { z: D / 2 + 0.2, t0: 0.10, L: 0.6 }, () => sweepF(K, 1.7, D, 0.16));
    return fin(K, [{ t: 0.12, kind: 'damage', part: 'kick', r: 2.3 }, { t: 0.22, kind: 'damage', part: 'wave', z: D }]);
  },
  // 맞은 적. power 0~1
  hak_hit: (THREE, opt) => {
    const K = make(THREE, opt, { power: 0.4, life: 0.5, seed: 1 + Math.floor(Math.random() * 9000) }, BL, RO), p = K.o.power, z = mix(0.8, 1.3, p), R = K.rnd;
    solo2(K, 0.5, () => { burst(K, [{ p: [0, 1.05, -0.1], s: 0.72 * z, l: 0.42, b: R() < 0.5, f: 8 }]); sparks(K, 14, [0, 1.1, 0], 0.9 * z); dust(K, 6, 0.6 * z, 0.4); ring(K, 0.95 * z, { life: 0.32, h: 0.14, w: 0.35, seg: 36 }); });
    return fin(K);
  },
  /* ═════ 궁극기: 난식. 앞 len칸 × 폭 w. 자세 0~.45, 난타 .45~1.85, 정적, 전탄 관통 2.05, 폭발 2.19, 끝 3.4 ═════ */
  hak_ult: (THREE, opt) => {
    const K = make(THREE, opt, { len: 5, w: 3, life: 3.4, seed: 61 }, BL, RO), { len: D, w: W } = K.o, R = K.rnd, T0 = 0.45, T1 = 1.85, TF = 2.05, TB = 2.19, n = K.n(132, 66);
    const ev = many(n, (i) => { const k = i / (n - 1), big = i % 9 === 4, a = i * 2.39996 + R() * 0.5, q = Math.sqrt((i % 17 + 0.5) / 17), z = big ? D * (0.70 + 0.22 * R()) : D * (0.46 + 0.52 * R()); return { to: [Math.cos(a) * q * W * 0.56 * (0.45 + 0.55 * z / D), 1.10 + Math.sin(a) * q * 0.92, z], t: T0 + (T1 - T0) * Math.pow(k, 0.72), f: big ? 0.075 : 0.05 + 0.025 * R(), h: 0.06, s: big ? 1.75 : 0.65 + 0.55 * R(), x: i % 2 ? 1 : -1, c: (R() - 0.5) * 0.45, b: R() < 0.45, big }; });
    const last = many(11, (i) => { const x = (i - 5) / 5; return { to: [x * W * 0.60, 1.05 + 0.55 * Math.cos(i * 2.4), D * (1.10 - 0.16 * Math.abs(x))], t: TF - 0.05 + 0.006 * Math.abs(i - 5), f: 0.05, s: i === 5 ? 3.4 : 1.5 + 0.6 * R(), x: i % 2 ? 1 : -1, c: x * 0.3, b: i % 2, slow: 1 }; });
    // 주변이 가라앉듯 어두워진다
    stage(K, { z: D * 0.42, t0: 0.05, L: TB + 0.75 }, () => floor(K, D * 0.98, D * 0.98, `float n=texture2D(tN,q*.6+uT*.03).a;float g=smoothstep(0.,.16,uP)*(1.-smoothstep(.72,1.,uP));col=vec3(.003,.006,.030);al=(1.-smoothstep(.45,1.,r+(n-.5)*.16))*.74*g;oc=1.;`, { y: 0.02, order: 0 }));
    // 자세: 바닥에 눈송이가 새겨지며 빛나고, 틈에서 빛기둥이 솟는다
    solo2(K, TB + 0.55, () => snowF(K, 3.1, { grow: 0.42, beat: T0 }));
    stage(K, { t0: 0.16, L: TB + 0.30 }, () => { shaftW(K, 1.75, 3.0, 2.3, { dens: 1.25 }); shaftW(K, 2.7, 3.9, 1.8, { dens: 1.0, n: 7, order: 3 }); shaftW(K, 0.55, 1.1, 2.6, { dens: 0.75, n: 3 }); });
    stage(K, { t0: 0.10, L: TB + 0.2 }, () => bills(K, many(K.n(16, 7), (i) => { const a = i / 16 * 6.283 + R(), d = 1.6 + 1.2 * R(); return { k: 'smoke', p: pol(a, d, 0.25), d: pol(a, 0.9, 0.5 + 0.5 * R()), s: [0.5, 1.15], t: 1.2 * R(), l: 1.0 + 0.4 * R() }; }), { g: 0, a: BL, b: RO, smoke: [0.01, 0.045, 0.17], order: 3, push: 0 }));
    stage(K, { L: T0 + 0.05 }, () => ribbon(K, many(K.n(26, 14), (i) => [i, i / 26, R(), i % 2]).flat(), 14, `vec3 P(float u,vec4 A,float st){float k=clamp(uP*1.35-A.z*.3,0.,1.),x=clamp(1.-pw(k,1.8)+u*.35,0.,1.25),a=A.y*6.28318;return vec3(sin(a)*3.*x,.10+1.0*(1.-x)*A.z+.7*A.z*x,cos(a)*3.*x);}`, `.030*sin(3.14159*u)*(.6+.8*A.z)*smoothstep(0.,.2,uP)`, { frag: `float c=1.-smoothstep(.1,.5,y);put(mix(a1,a2,c),(1.-smoothstep(.6,1.,y)),.6);`, order: 9 }));
    // 몸에서 타오르는 투기
    stage(K, { t0: 0.18, L: TF - 0.1 }, () => { wallF(K, 0.62, 1.55, { order: 3, n: 3, al: 0.62 }); });
    // 난타: 꽂히는 섬광 → 허공이 뚫리는 충격파
    solo2(K, T1 + 0.45, () => { lances(K, ev); fists(K, ev.filter((e, i) => e.big || i % 2 === 0), { ghost: 1, order: 11 }); shocks(K, ev.map((e) => ({ p: e.to, s: e.big ? 1.25 : 0.34 + 0.34 * e.s, t: e.t + e.f * 0.8, l: e.big ? 0.34 : 0.17 + 0.07 * R(), b: e.b }))); bills(K, ev.flatMap((e) => many(e.big ? K.n(7, 3) : K.n(2, 1), () => ({ k: 'spark', p: e.to, d: [(R() - 0.5) * 1.4 * (e.big ? 1.6 : 1), (R() - 0.35) * 1.0, 1.1 * R()], s: 0.030, t: e.t + e.f, l: 0.20 + 0.14 * R(), b: e.b }))), { g: 3, a: BL, b: RO, order: 14 }); });
    // 앞으로 쏟아지는 바람결 (어두운 결 + 밝은 결)
    stage(K, { t0: T0, L: T1 - T0 + 0.16 }, () => { ribbon(K, many(K.n(34, 18), (i) => [i, R(), R(), i % 3 === 0 ? 1 : 0]).flat(), 7, `vec3 P(float u,vec4 A,float st){float f=fract(uT*(3.6+A.z*2.2)+A.y*9.),z=f*1.35-u*.50,m=max(z,0.),a=hh(A.x+floor(uT*(3.6+A.z*2.2)+A.y*9.))*6.28318;return vec3(cos(a)*${f3(W * 0.62)}*(.18+.82*m),1.1+sin(a)*1.0*(.25+.75*m),.4+m*${f3(D * 0.95)});}`, `.032*(1.-u)*smoothstep(0.,.15,u)*(1.-smoothstep(.85,1.,uP))`, { frag: `float c=1.-smoothstep(.1,.6,y);put(vB>.5?vec3(.004,.010,.05):mix(a1,a2,c),(1.-smoothstep(.6,1.,y))*.9,vB>.5?1.:.6);`, order: 8 }); });
    dustStage(K, T0, 1.5);
    // 전탄 관통
    stage(K, { t0: 0, L: TB + 0.25 }, () => lances(K, last, { order: 12, tail: 0.95 }));
    stage(K, { z: 0, t0: TF - 0.02, L: 0.30 }, () => { shocks(K, many(4, (i) => ({ p: [0, 1.15, D * (0.22 + 0.24 * i)], s: 0.75 + 0.38 * i, t: 0.02 + 0.02 * i, l: 0.24, b: i % 2 })), { order: 11 }); });
    // 한 박자 늦게, 가까운 곳부터 연달아 터진다
    stage(K, { t0: TB, L: 1.15 }, () => { const z = D * 0.92;
      shocks(K, [{ p: [0, 1.05, D * 0.42], s: 1.35, l: 0.34 }, { p: [0, 1.15, D * 0.66], s: 2.05, t: 0.05, l: 0.42, b: 1 }, { p: [0, 1.30, z], s: 3.1, t: 0.10, l: 0.60 }, { p: [0, 1.30, z + 0.2], s: 2.0, t: 0.17, l: 0.55, b: 1 }], { order: 16 });
      const F = []; for (let i = 0; i < K.n(46, 22); i++) { const k = i / 46, zz = D * (0.35 + 0.65 * k), a = R() * 6.283, d = (0.5 + 1.5 * k) * (0.5 + 0.5 * R()); F.push({ k: i % 5 < 2 ? 'fire' : 'flame', p: [(R() - 0.5) * W * 0.5 * k, 0.6 + 0.6 * R(), zz], d: [Math.cos(a) * d, 0.35 + Math.abs(Math.sin(a)) * d * 1.1, 0.5 * R()], s: [0.20 + 0.2 * k, 0.45 + 0.60 * k * (0.5 + 0.5 * R())], t: 0.13 * k + 0.03 * R(), l: 0.42 + 0.38 * R(), b: i % 2 }); }
      bills(K, F, { g: 0, a: BL, b: RO, smoke: [0.05, 0.09, 0.24], order: 12, push: 0.3 }); sparks(K, 46, [0, 1.2, z], 2.6, { t: 0.10, l: 0.6, fwd: 1.8, s: 0.042 }); dust(K, 20, 2.3, 0.8, { p: [0, 0.15, z], s: 1.5, t0: 0.08 }); });
    stage(K, { z: D * 0.90, t0: TB + 0.09, L: 0.95 }, () => { wallF(K, 2.45, 2.3, { grow: 0.30, order: 13, end: 0.55 }); wallF(K, 1.2, 3.6, { grow: 0.18, order: 14, end: 0.40, n: 4 }); debris(K, rockGeo(THREE), fling(K, K.n(22, 11), 2.7, { v: 6.5, s: 0.14, life: 0.9, hot: 0.4 }), { base: [0.25, 0.27, 0.35], g: 15 }); ring(K, W * 0.98, { life: 0.6, h: 0.4, w: 0.9 }); });
    // 폭발한 자리에 눈송이가 찍혀 남는다
    stage(K, { z: D * 0.90, t0: TB + 0.06, L: 1.14 }, () => snowF(K, 2.3, { grow: 0.16, beat: -1, end: 0.55, order: 2, y: 0.032, plate: 0.62, power: 1.5 }));
    // 땅에 남는 관통 자국
    stage(K, { z: D * 0.56, t0: TF, L: 1.35 }, () => floor(K, W * 0.62, D * 0.56, `float v=q.y*.5+.5,wd=mix(.22,1.,v),x=q.x/wd;float n=texture2D(tN,vec2(x*1.4,v*.5)).a,m=texture2D(tN,vec2(x*4.,v*.45+.3)).r;float g=smoothstep(v*1.0-.05,v*1.0+.05,uT/.14),f=1.-smoothstep(.60,1.,uP);float bd=(1.-smoothstep(.70,1.,abs(x)+(n-.5)*.35))*smoothstep(0.,.08,v)*(1.-smoothstep(.88,1.,v+(n-.5)*.15));float ln=1.-smoothstep(.0,.07,abs(m-.5));float h=pw(1.-uP,2.4);col=vec3(.006,.010,.030)+(c1*1.1+d2*.6*h)*ln*h*1.5+c1*.35*h*(1.-abs(x));al=bd*g*f*(.62+.38*ln);oc=1.;`, { square: true }));
    return fin(K, [...ev.map((e) => ({ t: e.t + e.f, kind: 'damage', x: e.to[0], z: e.to[2], big: e.big })), { t: TF, kind: 'pierce', z: D }, { t: TB + 0.09, kind: 'damage', last: true, z: D * 0.9 }]);
  },
  /* ═════ 1가젯: 순보. dist = 파고드는 거리. 하쿠 위치는 fx.hero(t) ═════ */
  hak_dash: (THREE, opt) => {
    const K = make(THREE, opt, { dist: 3.5, life: 0.85, seed: 71 }, BL, RO), D = K.o.dist, R = K.rnd, A = 0.07, B = 0.19;
    stage(K, { L: 0.70 }, () => snowF(K, 1.15, { grow: 0.09, beat: -1, end: 0.45, plate: 0.80, power: 1.3 }));
    stage(K, { t0: A, L: 0.45 }, () => { shocks(K, [{ p: [0, 1.0, 0.25], s: 1.05, l: 0.32 }, { p: [0, 1.05, D * 0.35], s: 0.70, t: 0.03, l: 0.24, b: 1 }, { p: [0, 1.05, D * 0.68], s: 0.52, t: 0.06, l: 0.22 }]); dust(K, 16, 1.4, 0.42, { dir: Math.PI, s: 1.3 }); });
    // 지나간 길: 창처럼 뻗는 빛과 낮게 깔린 물결
    stage(K, { t0: A - 0.02, L: 0.60 }, () => lances(K, many(9, (i) => ({ to: [(i - 4) * 0.13, 0.35 + 0.42 * (i % 4) + 0.1 * R(), D + 0.15 + 0.25 * R()], t: 0.006 * i, f: B - A, s: i % 3 === 0 ? 2.1 : 1.1, x: (i - 4) / 3, c: (i - 4) * 0.05, b: i % 2, slow: 1 })), { tail: 0.96, order: 10 }));
    stage(K, { t0: A, L: 0.52 }, () => ribbon(K, many(K.n(10, 6), (i) => [i, (i - 4.5) / 4.5, R(), i % 2]).flat(), 22, `vec3 P(float u,vec4 A,float st){float h=clamp(uT/${f3(B - A)},0.,1.),z=max(h-u*(.55+.35*A.z),0.);float w=sin(z*9.+A.z*6.-uT*10.)*.10;return vec3(A.y*(.32+.25*z)+w,.12+1.5*A.z*(.5+.5*z)+w*.6,.1+z*${f3(D)});}`, `.10*(.5+.7*A.z)*smoothstep(0.,.14,u)*(1.-u)*(1.-smoothstep(.35,.95,uP))`, { frag: BRUSH + `put(cl,bo*fade,.9);`, order: 8 }));
    stage(K, { z: D / 2, t0: A, L: 0.62 }, () => sweepF(K, 0.62, D + 0.5, B - A));
    // 멈춰 서는 순간
    stage(K, { z: D, t0: B - 0.02, L: 0.64 }, () => { snowF(K, 1.45, { grow: 0.12, beat: -1, end: 0.40, plate: 0.80, power: 1.4 }); });
    stage(K, { z: D, t0: B, L: 0.50 }, () => { shaftW(K, 0.75, 1.45, 1.5, { dens: 1.2 }); dust(K, 12, 1.3, 0.42, { dir: 0, s: 1.1 }); sparks(K, 18, [0, 0.6, 0.2], 1.0, { fwd: 1.2 }); ring(K, 1.5, { life: 0.36, h: 0.18, w: 0.4 }); });
    const e = fin(K, [{ t: B, kind: 'arrive', z: D }]); e.T = { go: A, end: B }; e.hero = (t) => { const k = clamp((t - A) / (B - A)); return { z: D * (1 - Math.pow(1 - k, 2.2)), k, hide: k > 0.05 && k < 0.95 }; }; return e;
  },
  /* ═════ 2가젯: 나침 반격, 자세. time = 버티는 시간. 막는 데 성공하면 바로 지우고 hak_counter ═════ */
  hak_guard: (THREE, opt) => {
    const tm_ = (opt && opt.time) || 0.8, K = make(THREE, { ...opt, life: tm_ + 0.18 }, { seed: 73 }, BL, RO), L = tm_ + 0.18, R = K.rnd;
    stage(K, { L }, () => { snowF(K, 1.7, { grow: 0.12, beat: 0.1, end: 0.86, plate: 0.84, spin: 0.9 }); shaftW(K, 1.1, 1.75, 1.3, { dens: 0.9 }); });
    // 앞을 막아선 눈송이 방패
    stage(K, { y: 1.05, z: 0.78, L }, () => { snowF(K, 1.30, { grow: 0.10, beat: 0.06, end: 0.86, plate: 0.42, power: 1.5, spin: -3.2, order: 12, y: 0 }).rotation.x = -0.88; });
    stage(K, { y: 1.05, z: 0.80, L }, () => { floor(K, 1.52, 1.52, `float n=texture2D(tN,vec2(a*.9549,r*.6-uT*.8)).a;float left=step(fract(.5-a/6.28318),1.-uT/${f3(tm_)});float r1=1.-smoothstep(.010,.026,abs(r-.945)),r0=1.-smoothstep(.004,.010,abs(r-.985));float gl=exp(-abs(r-.945)*22.)*left;float g=smoothstep(0.,.08,uP)*(1.-smoothstep(.86,1.,uP));col=(d1*1.0+d2*.7)*r1*left+c1*(gl*.6+r0*.7)+c1*.25*r1*(1.-left);al=max(max(r1*left,r0*.7),max(gl*.5,r1*.35))*g;oc=.8;`, { y: 0, order: 13 }).rotation.x = -0.88; });
    // 가장자리를 도는 바람
    stage(K, { L }, () => ribbon(K, many(K.n(9, 5), (i) => [i, i / 9, R(), i % 2]).flat(), 22, `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+uT*(5.+3.*A.z)-u*1.9,d=1.15+.35*A.z;return vec3(sin(a)*d,.18+1.5*fract(A.z*5.3)+.12*sin(a*2.),cos(a)*d);}`, `.085*(.5+.7*A.z)*smoothstep(0.,.16,u)*(1.-u)*smoothstep(0.,.15,uP)*(1.-smoothstep(.8,1.,uP))`, { frag: BRUSH + `put(cl,bo*fade*.9,.8);`, order: 9 }));
    return fin(K, [{ t: tm_, kind: 'expire' }]);
  },
  // 막아낸 순간의 반격. r = 닿는 반경, from = 공격이 온 방향(라디안, 없으면 앞)
  hak_counter: (THREE, opt) => {
    const K = make(THREE, opt, { r: 3, from: 0, life: 1.15, seed: 79 }, BL, RO), r = K.o.r, R = K.rnd, fx = Math.sin(K.o.from), fz = Math.cos(K.o.from);
    stage(K, { L: 0.45 }, () => { shocks(K, [{ p: [fx * 0.85, 1.15, fz * 0.85], s: 1.6, l: 0.34 }, { p: [fx * 0.95, 1.15, fz * 0.95], s: 0.95, t: 0.03, l: 0.26, b: 1 }], { order: 16 }); sparks(K, 28, [fx * 0.8, 1.15, fz * 0.8], 1.3, { fwd: 0.6 }); });
    stage(K, { t0: 0.03, L: 1.10 }, () => snowF(K, r * 1.04, { grow: 0.15, beat: -1, end: 0.40, plate: 0.80, power: 1.7 }));
    // 사방으로 뻗는 권압
    stage(K, { t0: 0.04, L: 0.55 }, () => lances(K, many(K.n(18, 11), (i) => { const a = i / 18 * 6.283 + 0.15 * R(), d = r * (0.88 + 0.16 * R()); return { to: [Math.sin(a) * d, 0.55 + 0.9 * R(), Math.cos(a) * d], t: 0.02 * R(), f: 0.07, s: 1.2 + 1.0 * R(), x: 0, c: 0, b: i % 2, slow: 1 }; }), { order: 11, tail: 0.75 }));
    stage(K, { t0: 0.05, L: 0.80 }, () => { wallF(K, r * 0.96, 1.7, { grow: 0.26, order: 12, end: 0.50 }); wallF(K, r * 0.52, 2.4, { grow: 0.16, order: 13, end: 0.36, n: 4 }); ring(K, r * 1.02, { life: 0.5, h: 0.35, w: 0.8 }); dust(K, 24, r * 0.9, 0.6, { s: 1.4 }); debris(K, rockGeo(THREE), fling(K, K.n(18, 9), r * 0.95, { v: 5, s: 0.12, life: 0.75, hot: 0.4 }), { base: [0.25, 0.27, 0.35], g: 15 }); });
    stage(K, { t0: 0.05, L: 0.60 }, () => ribbon(K, many(K.n(12, 7), (i) => [i, i / 12, R(), i % 2]).flat(), 22, `vec3 P(float u,vec4 A,float st){float h=ez(uP*1.5),a=A.y*6.28318+h*2.6-u*1.7,d=${f3(r)}*(.18+.80*h)*(.75+.30*A.z);return vec3(sin(a)*d,.25+1.2*A.z*(1.-.4*h),cos(a)*d);}`, `.20*(.5+.7*A.z)*smoothstep(0.,.16,u)*(1.-u)*(1.-smoothstep(.45,1.,uP))`, { frag: BRUSH + `put(cl,bo*fade,.9);`, order: 10 }));
    return fin(K, [{ t: 0.08, kind: 'damage', r }]);
  },
  /* ═════ 1스타파워: 투기 감지 [반복]. hak_sense = 하쿠 발밑(object.rotation.y를 적 쪽으로), hak_mark = 적 발밑 ═════ */
  hak_sense: (THREE, opt) => {
    const K = make(THREE, opt, { seed: 83 }, BL, RO), R = K.rnd;
    stage(K, { L: 1 }, () => { floor(K, 2.4, 2.4, `float g=ez(uT/.25);float an=atan(q.x,q.y);float n=texture2D(tN,vec2(a*.9549,r*.7-uT*.7)).a;float d=SNOW(q*3.3)-.020;float in_=smoothstep(.010,-.010,d)*step(r,.31),ed=(1.-smoothstep(.010,.030,abs(d)))*step(r,.31);
float r1=1.-smoothstep(.008,.022,abs(r-.355*g)),fc=exp(-abs(an)*2.2);float x=abs(q.x),nd=.095*(1.-smoothstep(.66,.97,q.y))*smoothstep(.60,.70,q.y)+.028*step(.40,q.y)*(1.-smoothstep(.62,.66,q.y))*step(.35,fract(q.y*9.-uT*2.2));float ar=smoothstep(nd,nd*.75,x)*step(.001,nd),ae=ar*smoothstep(nd*.45,nd*.9,x);float w=fract(uT*1.1),wv=(1.-smoothstep(0.,.05,abs(r-(.36+.60*w))))*fc*fc*(1.-w)*step(.36,r);
col=vec3(.002,.008,.04)+c1*(exp(-r*5.)*.35+exp(-max(d,0.)*16.)*.16*step(r,.34));col=mix(col,vec3(.004,.02,.09)+c1*.35,in_);col+=(d1+d2*.6)*ed*(.6+.6*n)+(c1*.6+d1*.8*fc+d2*.5*fc)*r1+(d1*1.1+d2*.35)*ar+d2*.6*ae+(d1+d2*.3)*wv;al=max(max(.62*(1.-smoothstep(.28,.38,r)),max(ed,in_)),max(max(r1*(.45+.55*fc),ar),wv*.9))*g;oc=.9;`, { order: 2 });
      ribbon(K, many(3, (i) => [i, i / 3, R(), i % 2]).flat(), 14, `vec3 P(float u,vec4 A,float st){float f=fract(uT*.9+A.y);float a=(u-.5)*mix(1.9,1.1,f),d=1.25+f*1.5;return vec3(sin(a)*d,.10,cos(a)*d);}`, `.075*sin(3.14159*u)*sin(3.14159*fract(uT*.9+A.y))`, { frag: `float c=1.-smoothstep(.2,.55,y),e=1.-smoothstep(.6,.95,y);put(mix(a1,a2,c),e*.9,.6);`, order: 3 }); });
    for (const o of K.group.children) if (o.material.fragmentShader.includes('SNOW(')) o.material.fragmentShader = o.material.fragmentShader.replace('varying vec2 q;void main()', SEG + 'varying vec2 q;void main()');
    return fin(K, [], true);
  },
  hak_mark: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.95, seed: 89 }, BL, RO), r = K.o.r, R = K.rnd;
    stage(K, { L: 1 }, () => { floor(K, r, r, `float g=ez(uT/.22);vec2 p=mat2(cos(uT*.7),sin(uT*.7),-sin(uT*.7),cos(uT*.7))*q/max(g,.05);float d=SNOW(p)-.012;float n=texture2D(tN,p*1.6+uT*.1).a,b=.5+.5*sin(uT*7.);float in_=smoothstep(.006,-.006,d),ed=1.-smoothstep(.005,.016,abs(d));float pu=1.-smoothstep(0.,.07,abs(r-fract(uT*.9)));col=vec3(.002,.008,.04)+c1*exp(-max(d,0.)*12.)*(.22+.18*b);col=mix(col,vec3(.004,.02,.09)+c1*(.30+.5*pu),in_*.9);col+=(d1+d2*.75)*ed*(.7+.5*n)+(c1+d1*.4)*pu*.35*(1.-r);al=max(max(.60*(1.-smoothstep(.70,1.,r)),max(ed,in_)),pu*.4*(1.-r))*min(g,1.);oc=.92;`, { order: 2 });
      ribbon(K, many(K.n(12, 7), (i) => [i, i / 12, R(), i % 2]).flat(), 8, `vec3 P(float u,vec4 A,float st){float f=fract(uT*(.7+.4*A.z)+A.z*7.),a=A.y*6.28318+uT*.5;float d=${f3(r * 0.86)}*(1.-.15*f);return vec3(sin(a)*d,f*1.5+u*.38,cos(a)*d);}`, `.040*sin(3.14159*u)*sin(3.14159*fract(uT*(.7+.4*A.z)+A.z*7.))`, { frag: `float c=1.-smoothstep(.1,.5,y);put(mix(a1,a2,c),(1.-smoothstep(.6,1.,y))*.95,.55);`, order: 8 }); });
    for (const o of K.group.children) if (o.material.fragmentShader.includes('SNOW(')) o.material.fragmentShader = o.material.fragmentShader.replace('varying vec2 q;void main()', SEG + 'varying vec2 q;void main()');
    return fin(K, [], true);
  },
  /* ═════ 2스타파워: 끝없는 단련. from = 맞은 적 자리 [{x, z}] (하쿠 기준). 투기가 빨려 와 몸에서 타오른다 ═════ */
  hak_heal: (THREE, opt) => {
    const K = make(THREE, opt, { from: [{ x: 0, z: 3 }], life: 1.45, seed: 97 }, BL, RO), F = K.o.from.slice(0, 5), R = K.rnd, TA = 0.42, m = Math.max(3, Math.ceil(K.n(11, 6) / Math.sqrt(F.length)));
    stage(K, { L: 0.95 }, () => { ribbon(K, F.flatMap((f, j) => many(m, (i) => [i + j * 20, f.x, f.z, R()]).flat()), 24, `vec3 P(float u,vec4 A,float st){float s=A.w,k=clamp((uT-s*.24)/.52,0.,1.),x=clamp(pw(k,1.7)*1.45-u*.45,0.,1.);vec3 a=vec3(A.y,1.05,A.z),b=vec3(0.,1.05,0.),d=b-a;vec3 sd=normalize(vec3(d.z,0.,-d.x)+1e-4);float t=A.x*2.4+x*5.,h=sin(3.14159*x);return mix(a,b,x)+(sd*cos(t)+vec3(0.,sin(t)*.8+.35,0.))*h*(.35+.55*s);}`, `.105*(.5+.7*A.w)*smoothstep(0.,.14,u)*(1.-u)*smoothstep(0.,.06,uT-A.w*.24)*(1.-smoothstep(.70,.80,uT-A.w*.24))`, { frag: BRUSH + `put(cl,bo*fade,.9);`, order: 10 });
      bills(K, F.flatMap((f) => many(K.n(8, 4), () => ({ k: 'spark', p: [f.x + (R() - 0.5) * 0.5, 0.7 + 0.8 * R(), f.z + (R() - 0.5) * 0.5], d: [-f.x * 0.8, 0.4 * R(), -f.z * 0.8], s: 0.045, t: 0.2 * R(), l: 0.5, b: R() < 0.5 }))), { g: 0, a: BL, b: RO, push: 0 }); });
    for (const f of F) stage(K, { x: f.x, z: f.z, L: 0.45 }, () => ring(K, 0.8, { life: 0.4, h: 0.3, w: 0.35, seg: 32 }));
    stage(K, { t0: TA, L: 1.0 }, () => { snowF(K, 1.35, { grow: 0.14, beat: -1, end: 0.55, plate: 0.80, power: 1.4 }); shaftW(K, 0.55, 1.05, 2.3, { dens: 1.3, n: 4, order: 9 }); wallF(K, 0.72, 2.2, { order: 5, n: 3, end: 0.70, al: 0.88 });
      ribbon(K, many(K.n(7, 5), (i) => [i, i / 7, R(), i % 2]).flat(), 20, `vec3 P(float u,vec4 A,float st){float h=clamp(uP*1.7-u*.35,0.,1.),a=A.y*6.28318+h*6.5;float d=.78-.22*h;return vec3(sin(a)*d,.05+h*(1.7+.5*A.z),cos(a)*d);}`, `.10*sin(3.14159*u)*(1.-smoothstep(.55,.9,uP))`, { frag: BRUSH + `put(cl,bo*.95,.85);`, order: 11 });
      bills(K, many(K.n(18, 9), () => ({ k: 'spark', p: pol(R() * 6.283, 0.55, 0.2 + 0.9 * R()), d: [0, 1.2 + 0.7 * R(), 0], s: 0.045, t: 0.25 * R(), l: 0.65, b: R() < 0.5 })), { g: 0, a: BL, b: RO }); });
    return fin(K, [{ t: TA, kind: 'heal' }]);
  },
};
function dustStage(K, t0, L) { stage(K, { t0, L }, () => dust(K, 16, 1.1, L * 0.7, { dir: Math.PI, s: 1.2 })); }
function solo2(K, L, fn) { return stage(K, { L }, fn); }

/* 순보 잔상: 그 순간의 모델 모양을 푸른 투기로 찍어 남긴다. 뼈대 모델도 된다
   const g = afterimage(THREE, 하쿠모델, { life: 0.35 }); scene.add(g.object); 매 프레임 g.update(t, dt), false면 g.dispose() */
export function afterimage(THREE, model, { life = 0.35, enemy = false, strength = 1.15 } = {}) {
  const c = enemy ? [[1.0, 0.10, 0.16], [1.0, 0.62, 0.66]] : [[0.05, 0.36, 1.0], [0.62, 0.90, 1.0]], g = new THREE.Group(), own = [], v = new THREE.Vector3();
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { k: { value: 0 }, a: { value: new THREE.Vector3(...c[0]) }, b: { value: new THREE.Vector3(...c[1]) }, s: { value: strength } }, vertexShader: `varying vec3 n,e;varying float h;void main(){vec4 w=modelMatrix*vec4(position,1.);h=w.y;vec4 m=viewMatrix*w;n=normalMatrix*normal;e=-m.xyz;gl_Position=projectionMatrix*m;}`, fragmentShader: `uniform float k,s;uniform vec3 a,b;varying vec3 n,e;varying float h;void main(){float f=1.-abs(dot(normalize(n),normalize(e)));float l=.5+.5*sin(h*46.-k*20.);float o=pow(1.-k,1.4)*s;vec3 c=mix(a*.75,b,smoothstep(.25,.85,f)+l*.12);gl_FragColor=vec4(c,(.34+.62*smoothstep(.15,.9,f))*o*step(k*1.15-.15,.5+.5*sin(h*19.+k*9.)));}` });
  model.updateWorldMatrix(true, true);
  model.traverseVisible((o) => { if (!o.isMesh || !o.geometry || o.isInstancedMesh || (o.material && o.material.side === THREE.BackSide)) return; let G = o.geometry; if (o.isSkinnedMesh || (o.morphTargetInfluences && o.morphTargetInfluences.length)) { const p = G.getAttribute('position'), P = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { o.getVertexPosition(i, v); v.toArray(P, i * 3); } const H = new THREE.BufferGeometry(); H.setAttribute('position', new THREE.BufferAttribute(P, 3)); if (G.index) H.setIndex(G.index.clone()); H.computeVertexNormals(); G = H; own.push(H); } const m = new THREE.Mesh(G, mat); m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); m.renderOrder = 6; m.frustumCulled = false; g.add(m); });
  return { object: g, life, update(t) { mat.uniforms.k.value = Math.min(1, t / life); return t < life; }, dispose() { g.removeFromParent(); g.clear(); mat.dispose(); own.forEach((x) => x.dispose()); } };
}
