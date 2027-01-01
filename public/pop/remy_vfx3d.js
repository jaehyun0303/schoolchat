// 디톡 팡팡 "레미" 스킬 이펙트 (three.js 0.170, 외부 파일 없음. 카드 그림은 코드로 직접 그린다)
// 사용: import { EFFECTS } from './pop/remy_vfx3d.js';
//   const fx = EFFECTS.rmy_boom(THREE, { size: 1 }); scene.add(fx.object); 매 프레임 if (!fx.update(t, dt)) { scene.remove(fx.object); fx.dispose(); }
// 공통 옵션: enemy(적 팀 = 빨강), low(디벗용 가볍게)
// 기준: 1 = 바닥 1칸, 원점 = 발밑, +Z = 공격 방향. 방향은 fx.object.rotation.y. [반복]은 update가 계속 true라서 끝낼 때 직접 dispose()
//
// 평타   rmy_throw {ace}          던지는 순간, 레미 자리
//        rmy_card {ace, spin 1|-1} [반복] 날아가는 카드. 투사체 위치(바닥 좌표)에 매 프레임 맞추기. 속도 13칸/초 기준
//        rmy_boom {size, y}       터지는 순간. size = 폭발 반지름. 평타 0.95
// 궁극기 rmy_deal {dist}          시전, 레미 자리. 0.42초 뒤에 떨어지는 자리에 rmy_ult
//        rmy_ult {r 3}            떨어지는 자리. 카드 폭풍 0초~, 다섯 장 내리꽂힘 1.02초, 대폭발 1.60초, 끝 3.3초. fx.hits에 part 'slam' / 'boom'
// 1가젯  rmy_vault {dist, height} 레미 위치는 fx.hero(t) → {z, y}. fx.T = { jump .10, land .55 }. 피해는 앞 dist + 1.15칸, 반경 1.8. 게임 모델의 봉은 1초 동안 숨기기
// 2가젯  rmy_trap {r} [반복]      깔아 둔 카드. 밟으면 지우고 rmy_boom { size: 1.8, y: .6 }
// 1스타  rmy_mark {count} [반복]  적 발밑, fx.set(0~3). 3이 되고 0.22초 뒤 지우고 rmy_chain (피해 0.24초)
// 2스타  rmy_ace [반복]           에이스가 준비된 동안 레미 자리. 던질 때 지우고 rmy_throw / rmy_card / rmy_boom { size: 1.5 } 에 ace: true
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

// 레미: 자홍빛 힘 + 폭발의 주황·노랑. [짙은, 중간, 뜨거운]
const BL = [[0.13, 0.0, 0.26], [1.62, 0.05, 1.75], [2.65, 0.88, 2.70]], RO = [[0.50, 0.03, 0.12], [2.70, 0.62, 0.05], [2.95, 2.25, 0.70]];
const GD = [[0.26, 0.03, 0.05], [2.45, 0.80, 0.08], [2.95, 2.15, 0.85]], clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
const BRUSH = `float n=texture2D(tN,vec2(q.x*1.3-uT*2.2,y*.35+vI*.29)).a,m=texture2D(tN,vec2(q.x*3.1-uT*3.4,q.y*.45+vI*.17)).r;float w=y+(n-.5)*.55+(m-.5)*.25;float bo=1.-smoothstep(.62,.80,w),mi=1.-smoothstep(.34,.50,w),co=1.-smoothstep(.10,.24,w);vec3 cl=mix(mix(c0,d0,step(.5,vB))*1.2,a1*1.05,mi);cl=mix(cl,a2*.95+vec3(.35),co*(1.-q.x*.5));float fade=smoothstep(1.,.55,q.x+(n-.5)*.6);`;
function drive(K, e, names, fn) {
  const U = {}, T = K.THREE; for (const [k, n] of Object.entries(names)) U[k] = { value: n === 3 ? new T.Vector3() : 0 };
  const D = Object.entries(names).map(([k, n]) => `uniform ${n === 3 ? 'vec3' : 'float'} ${k};`).join('');
  for (const o of K.group.children) { const m = o.material; Object.assign(m.uniforms, U); m.vertexShader = D + m.vertexShader; m.fragmentShader = D + m.fragmentShader; }
  const set = (t) => { const v = fn(t); for (const k in names) if (names[k] === 3) U[k].value.set(...v[k]); else U[k].value = v[k]; }, up = e.update; set(0); e.update = (t, dt) => { set(t); return up(t, dt); }; return e;
}
/* 힘 폭발: 충격파 껍질 + 휘감는 붓결 + 불길. list = [{p, s 크기, t, l, b, f 불길 수}] */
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

const sparks = (K, n, p, r, { t = 0, l = 0.34, fwd = 0, s = 0.036 } = {}) => bills(K, many(K.n(n, Math.ceil(n / 2)), () => { const a = K.rnd() * 6.283, d = r * (0.5 + 0.6 * K.rnd()); return { k: 'spark', p, d: [Math.cos(a) * d, Math.sin(a) * d * 0.8, fwd * K.rnd()], s, t, l: l * (0.7 + 0.5 * K.rnd()), b: K.rnd() < 0.4 }; }), { g: 4, a: BL, b: RO });
const dust = (K, n, r, L, { p = [0, 0.12, 0], dir = null, s = 1, t0 = 0 } = {}) => { const R = K.rnd; bills(K, many(K.n(n, Math.ceil(n / 2)), (i) => { const a = dir === null ? i / n * 6.283 + R() * 0.4 : dir + (R() - 0.5) * 1.4; return { k: 'smoke', p, d: [Math.sin(a) * r * (0.5 + 0.6 * R()), 0.35 * R(), Math.cos(a) * r * (0.5 + 0.6 * R())], s: [0.18 * s, 0.5 * s], t: t0 + 0.05 * R(), l: L * (0.65 + 0.35 * R()) }; }), { g: 0, smoke: [0.50, 0.51, 0.58] }); };

/* 허공이 뚫리는 원형 충격파. 주먹이 나간 방향을 바라보고 눕는다. list = [{p, s, t, l, b}] */
function shocks(K, list, { order = 13, face = 0.35 } = {}) {
  K.add(new K.THREE.PlaneGeometry(2, 2), K.mat(`attribute vec4 iA,iB;varying vec2 q;varying float vK,vB,vS;void main(){vK=(uT-iB.x)/iB.y;vB=iB.z;vS=iB.w;q=position.xy;if(vK<0.||vK>1.){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 d=normalize(iA.xyz-vec3(0.,1.15,-1.2)),r=normalize(cross(vec3(0.,1.,0.),d)),u=cross(d,r);vec3 lp=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;vec3 cv=normalize(iA.xyz-lp),r2=normalize(cross(vec3(0.,1.,0.),cv)),u2=cross(cv,r2);r=normalize(mix(r,r2,${f3(face)}));u=normalize(mix(u,u2,${f3(face)}));vec4 m=modelViewMatrix*vec4(iA.xyz+(r*q.x+u*q.y)*iA.w-d*.10+d*vK*.35*iA.w,1.);m.xyz*=.97;gl_Position=projectionMatrix*m;}`,
    `varying vec2 q;varying float vK,vB,vS;void main(){float r=length(q);if(r>1.)discard;float a=atan(q.y,q.x),k=vK,g=mix(.22,.96,ez(k*1.7));float n=texture2D(tN,vec2(a*.6366+vS,r*.35-k*.5)).a,m=texture2D(tN,vec2(a*2.5465+vS*3.,r*.30-k*.7)).r,w0=texture2D(tN,vec2(a*.3183+vS*2.,k*.4)).a;float R_=g*(.88+.12*w0);float th=mix(.42,.10,smoothstep(0.,.8,k));float d=(R_-r)/th;if(d<0.)discard;float bd=1.-smoothstep(.0,1.,d);float st=smoothstep(.42,.66,n*.5+m*.55);float rim=(1.-smoothstep(.06,.20,d))*(.55+.45*smoothstep(.30,.60,m));float al=max(rim,bd*(.25+.95*st));float co=1.-smoothstep(.0,.38+.10*(m-.5),r/max(1.-k*3.2,.02));vec3 a1=mix(c1,d1,vB),a2=mix(c2,d2,vB);vec3 c=mix(mix(c0,d0,vB)*1.2,a1*1.1,smoothstep(.15,.7,bd*(.5+st)));c=mix(c,a2+.35,rim*(1.-.5*k));c=mix(c,vec3(2.3,2.7,3.),co*step(k,.31));al=max(al,co*step(k,.31));al*=1.-smoothstep(.50,1.,k+(n-.5)*.35);put(c,al,.80);}`, { a: BL, b: RO }),
    { iA: list.flatMap((e) => [...e.p, e.s]), iB: list.flatMap((e) => [e.t || 0, e.l || 0.3, e.b ? 1 : 0, K.rnd()]) }, order);
}

// 바닥에서 솟는 불길 벽. grow = 퍼지는 시간(0이면 제자리)
const wallF = (K, r, h, { grow = 0, order = 4, end = 0.84, n = 7, al = 0.88 } = {}) => K.add(grid(K.THREE, K.n(80, 44), 9), K.mat(`varying vec2 q;void main(){q=position.xy;float a=q.x*6.28318,n=texture2D(tN,vec2(q.x*4.,q.y*.5-uT*.8)).a,g=${grow ? `ez(uT/${f3(grow)})` : '1.'};float r=${f3(r)}*mix(.15,1.,g)*(1.+${grow ? '.22' : '-.14'}*q.y*n);gl_Position=projectionMatrix*modelViewMatrix*vec4(sin(a)*r,.03+q.y*${f3(h)}*${grow ? '(1.-.55*uP)*min(1.,uT*12.)' : '1.'},cos(a)*r,1.);}`, `varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*${n}.,q.y*.45-uT*1.3)).a,m=texture2D(tN,vec2(q.x*${n * 2 - 1}.,q.y*.9-uT*2.3)).r;float h=n*.75+m*.40-q.y*.95-.12;float al=smoothstep(.02,.16,h),ho=smoothstep(.18,.44,h);float f=smoothstep(0.,.08,uP)*(1.-smoothstep(${f3(end)},1.,uP+(n-.5)*.2));put(mix(c0*1.4+c1*.5,d1,ho)+c2*pw(ho,3.)*.8,al*f*${f3(al)},.78);}`, { a: BL, b: RO }), null, order);

/* 바닥 틈에서 솟는 빛기둥. 바깥으로 벌어지며 위로 흩어진다 */
const shaftW = (K, r0, r1, h, { order = 4, dens = 1, n = 5, a = BL, b = RO } = {}) => K.add(grid(K.THREE, K.n(84, 48), 8), K.mat(`varying vec2 q;varying float vW;void main(){q=position.xy;float a=q.x*6.28318,m=texture2D(tN,vec2(q.x*${n}.,.31)).a;float r=mix(${f3(r0)},${f3(r1)},q.y);vec3 p=vec3(sin(a)*r,.03+q.y*${f3(h)}*(.55+.75*m),cos(a)*r);vec4 v=modelViewMatrix*vec4(p,1.);vec3 N=normalize(normalMatrix*vec3(sin(a),.2,cos(a)));vW=abs(dot(N,normalize(v.xyz)));gl_Position=projectionMatrix*v;}`, `varying vec2 q;varying float vW;void main(){float s=texture2D(tN,vec2(q.x*${n}.+uT*.05,.31)).a,t=texture2D(tN,vec2(q.x*${n * 3}.-uT*.10,.62)).r,u=texture2D(tN,vec2(q.x*${n * 2}.,q.y*.35-uT*.45)).g;float k=smoothstep(.42,.80,s*.6+t*.5),y=q.y;float f=smoothstep(0.,.14,uP)*(1.-smoothstep(.82,1.,uP));float al=k*.95*smoothstep(0.,.16,y)*pw(1.-y,1.5)*(.55+.75*u)*(.35+.65*vW);float ho=k*k*pw(1.-y,3.);put(c1*1.0+d1*.5*k+d2*ho*.9,al*f*${f3(dens)},.62);}`, { a, b }), null, order);

/* 카드 그림 (왼쪽 앞면, 오른쪽 뒷면). 빨강 = 선, 초록 = 폭발 무늬, 파랑 = 폭발의 심 */
let CTEX = null;
function cardTex(T) {
  if (CTEX) return CTEX; const W = 512, H = 736, c = document.createElement('canvas'); c.width = W * 2; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, W * 2, H); x.globalCompositeOperation = 'lighter'; x.lineJoin = 'round';
  let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647, P = (pts) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); }, RR = (a, b, w, h, k) => { x.beginPath(); x.roundRect(a, b, w, h, k); }, dia = (cx, cy, w, h) => P([[cx, cy - h], [cx + w * 0.34, cy - h * 0.34], [cx + w, cy], [cx + w * 0.34, cy + h * 0.34], [cx, cy + h], [cx - w * 0.34, cy + h * 0.34], [cx - w, cy], [cx - w * 0.34, cy - h * 0.34]]);
  const star = (cx, cy, R0, R1, n) => P(Array.from({ length: n * 2 }, (_, i) => { const a = i / (n * 2) * 6.28318 - 1.57, q = i % 2 ? R1 * (0.8 + 0.3 * r()) : R0 * (0.72 + 0.42 * r()); return [cx + Math.cos(a) * q, cy + Math.sin(a) * q * 1.12]; }));
  for (const o of [0, W]) { x.strokeStyle = '#ff0000'; x.lineWidth = 15; RR(o + 30, 30, W - 60, H - 60, 38); x.stroke(); x.lineWidth = 5; RR(o + 56, 56, W - 112, H - 112, 24); x.stroke(); }
  // 앞면: 가운데 폭발, 모서리 불꽃 무늬
  x.fillStyle = '#00ff00'; star(W / 2, H / 2, 178, 82, 11); x.fill(); x.fillStyle = '#0000ff'; star(W / 2, H / 2, 108, 50, 10); x.fill();
  x.fillStyle = '#ff0000'; for (const [a, b, k] of [[104, 118, 1], [W - 104, H - 118, -1]]) { dia(a, b, 27, 40); x.fill(); dia(a, b + 78 * k, 13, 20); x.fill(); }
  x.lineWidth = 6; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + 0.3; x.beginPath(); x.moveTo(W / 2 + Math.cos(a) * 196, H / 2 + Math.sin(a) * 222); x.lineTo(W / 2 + Math.cos(a) * (232 - 20 * (i % 2)), H / 2 + Math.sin(a) * (300 - 40 * (i % 2))); x.stroke(); }
  // 뒷면: 겹친 마름모 격자
  x.save(); RR(W + 60, 60, W - 120, H - 120, 20); x.clip(); x.lineWidth = 5; for (let i = -12; i < 24; i++) { x.beginPath(); x.moveTo(W + i * 56, 0); x.lineTo(W + i * 56 + H * 0.72, H); x.moveTo(W + i * 56 + H * 0.72, 0); x.lineTo(W + i * 56, H); x.stroke(); } x.restore(); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; dia(W * 1.5, H / 2, 165, 225); x.fill(); x.globalCompositeOperation = 'lighter'; x.lineWidth = 9; dia(W * 1.5, H / 2, 150, 208); x.stroke(); x.fillStyle = '#ff0000'; dia(W * 1.5, H / 2, 74, 104); x.fill(); x.fillStyle = '#0000ff'; dia(W * 1.5, H / 2, 34, 48); x.fill();
  CTEX = new T.CanvasTexture(c); CTEX.anisotropy = 8; CTEX.generateMipmaps = true; CTEX.minFilter = T.LinearMipmapLinearFilter; return CTEX;
}
/* 카드 여러 장. path = 'void CP(out vec3 c,out mat3 M,out float s,out float e,out float d)' — 중심, 방향, 크기, 달아오른 정도(0~1.5), 타서 사라진 정도(0~1)
   카드 면은 XY, 앞면이 +Z. inst = {iA, iB} */
function cards(K, inst, path, { order = 10, decl = '', solid = 0.96, halo = 1, a = BL, b = RO } = {}) {
  const T = K.THREE, at = Object.keys(inst).map((k) => `attribute vec4 ${k};`).join('');
  return K.add(new T.PlaneGeometry(2.5, 3.0), K.mat(`${at}varying vec2 q;varying float vE,vD,vR,vF;${decl}${path}void main(){vec3 c;mat3 M;float s,e,d;CP(c,M,s,e,d);q=position.xy;vE=e;vD=d;vR=fract(iA.x*.37+iA.y*.71+iB.x*1.3);if(s<=.001||d>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 p=c+M*vec3(q*s,0.);vec4 m=modelViewMatrix*vec4(p,1.);vec3 n=normalMatrix*(M*vec3(0.,0.,1.));vF=dot(normalize(n),normalize(-m.xyz));gl_Position=projectionMatrix*m;}`,
    `uniform sampler2D tC;varying vec2 q;varying float vE,vD,vR,vF;void main(){vec2 h=vec2(.50,.72),p=q;vec2 w=abs(p)-h+.075;float sd=length(max(w,0.))+min(max(w.x,w.y),0.)-.075;float n=texture2D(tN,p*.55+vec2(vR,-uT*.55+vR*3.)).a,m=texture2D(tN,p*1.5+vec2(vR*5.,-uT*1.3)).r;float dz=n*.6+m*.45-vD*1.25+.06;if(dz<0.)discard;float E=vE,edge=1.-smoothstep(0.,.10,dz);vec3 col;float al,oc;
if(sd<0.){vec2 uv=vec2((vF>0.?p.x:-p.x)/h.x*.5+.5,p.y/h.y*.5+.5);vec3 t=texture2D(tC,vec2(uv.x*.5+(vF>0.?0.:.5),uv.y)).rgb;float neb=smoothstep(.35,.75,n*.65+m*.4);vec3 bg=mix(vec3(.018,.003,.045),c0*1.3+c1*.10,neb)+c1*(.05+.16*E)*neb;bg+=c1*exp(sd*13.)*(.16+.22*E);float pu=.85+.15*sin(uT*17.+vR*20.);
 col=bg;col=mix(col,c1*(.72+.35*E)+c2*.30*E,t.r);col=mix(col,d1*(.95+.35*E)*pu,t.g);col=mix(col,(d2*1.0+vec3(.3)*E)*pu,t.b);col+=c2*(1.-smoothstep(.0,.030,abs(sd+.014)))*(.35+.5*E);float gl=pw(1.-abs(fract((p.x*.6+p.y)*.42-uT*.55+vR)-.5)*2.,14.);col+=(c2*.35)*gl;al=1.;oc=${f3(solid)};}
else{float f=exp(-sd*mix(17.,8.,n))*(.35+.9*n);float lick=smoothstep(.0,.55,m*.9+.25-sd*2.6);col=c1*1.05+c2*smoothstep(.55,1.,f+lick*.3)*.6;al=f*lick*(.45+.75*E)*${f3(halo)}*smoothstep(.50,.30,sd);oc=.35;}
col=mix(col,d1*1.2+d2*.6,edge*step(.01,vD));put(col,al,oc);}`, { a, b, u: { tC: { value: cardTex(T) } } }), inst, order);
}
const EUL = `mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}`;
/* 뾰족하게 터져 나가는 폭발 가시. list = [{p, s, t, l, n}] */
function spikes(K, list, { order = 13 } = {}) {
  const A = [], C = [], D = [], R = K.rnd; for (const e of list) for (let i = 0; i < K.n(e.n || 13, Math.ceil((e.n || 13) * 0.6)); i++) { const a = i / (e.n || 13) * 6.283 + R() * 0.35; A.push(a, R(), R(), R() < 0.62 ? 1 : 0); C.push(...e.p, e.s); D.push(e.t || 0, (e.l || 0.32) * (0.75 + 0.35 * R()), 0, 0); }
  const m = ribbon(K, A, 9, `attribute vec4 iB,iC;vec3 P(float u,vec4 A,float st){float k=clamp((uT-iC.x)/iC.y,0.,1.),y=mix(-.15,.95,A.y),q=sqrt(max(1.-y*y,.05));vec3 d=vec3(sin(A.x)*q,y,cos(A.x)*q);float L_=iB.w*(.65+.75*A.z);return iB.xyz+d*L_*mix(max(k*1.5-.5,.06),1.,u)*ez(k*3.2);}`, `min(iB.w*.15,.26)*(.5+.7*A.z)*pw(1.-u,.8)*smoothstep(0.,.05,u+.03)*step(iC.x,uT)*(1.-pw(clamp((uT-iC.x)/iC.y,0.,1.),1.5))`, { a: BL, b: RO, frag: `float w=y+q.x*.22;float bo=1.-smoothstep(.82,.94,w),mi=1.-smoothstep(.50,.62,w),co=1.-smoothstep(.20,.34,w);vec3 c=mix(mix(c0,d0,step(.5,vB))*1.1,a1*1.12,mi);c=mix(c,mix(d2,vec3(2.8,2.6,2.4),.4),co);put(c,bo,.92);`, order });
  m.geometry.setAttribute('iB', new K.THREE.InstancedBufferAttribute(new Float32Array(C), 4)); m.geometry.setAttribute('iC', new K.THREE.InstancedBufferAttribute(new Float32Array(D), 4));
}
/* 타면서 흩날리는 카드 조각 */
function scraps(K, list, { order = 11, up = 1 } = {}) {
  const A = [], B = [], C = [], R = K.rnd; for (const e of list) for (let i = 0; i < K.n(e.n || 8, Math.ceil((e.n || 8) * 0.5)); i++) { const a = R() * 6.283, v = e.s * (1.2 + 1.8 * R()); A.push(...e.p, e.t || 0); B.push(Math.sin(a) * v, (1.6 + 2.6 * R()) * up * Math.sqrt(e.s), Math.cos(a) * v, R()); C.push((e.c || 0.17) * (0.7 + 0.6 * R()), (e.l || 0.8) * (0.7 + 0.5 * R()), R(), R()); }
  cards(K, { iA: A, iB: B, iC: C }, `void CP(out vec3 c,out mat3 M,out float s,out float e,out float d){float t=uT-iA.w,k=clamp(t/iC.y,0.,1.);float dr=(1.-exp(-t*2.6))/2.6;c=iA.xyz+iB.xyz*dr*1.6+vec3(sin(t*6.+iC.z*9.)*.10,-1.9*t*t*.6,0.);c.y=max(c.y,.04);M=ry(iC.z*6.28+t*3.*(iC.w-.5))*rx(t*(7.+6.*iC.w)+iC.z*9.)*rz(iC.w*6.);s=t<0.?0.:iC.x*min(1.,t*18.);e=1.2*(1.-k);d=smoothstep(.45,1.,k);}`, { order, decl: EUL, halo: 0.6 });
}
/* 카드 폭발 묶음 */
function blast(K, list, { order = 12, dirt = 1 } = {}) {
  const R = K.rnd, F = [];
  burst(K, list.map((e) => ({ ...e, s: e.s * 0.82, l: (e.l || 0.42) * 0.95, f: 0, arcs: e.arcs ?? 2 })), { order });
  spikes(K, list.map((e) => ({ ...e, s: e.s * (e.s > 2 ? 0.92 : 1.05), l: (e.l || 0.42) * (e.s > 2 ? 0.36 : 0.52), n: Math.round((e.n || 13) * 0.72) })), { order: order + 2 });
  for (const e of list) { const n = K.n(e.f || 12, Math.ceil((e.f || 12) * 0.5)), t = e.t || 0, l = e.l || 0.42; F.push({ k: 'glow', p: e.p, s: [e.s * 0.6, e.s * 1.15], t, l: l * 0.45, b: 1 }, { k: 'flame', p: e.p, s: [e.s * 0.30, e.s * (e.s > 2 ? 0.62 : 0.80)], t, l: l * 0.36, b: 1 }); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R(), d = e.s * (0.45 + 0.55 * R()), hot = i % 2; F.push({ k: hot ? 'fire' : 'flame', p: e.p, d: [Math.sin(a) * d, 0.25 * e.s + 0.65 * e.s * R(), Math.cos(a) * d], s: [e.s * 0.24, e.s * (0.42 + 0.26 * R())], t: t + 0.035 * R(), l: l * (0.75 + 0.6 * R()), b: hot }); } if (dirt) for (let i = 0; i < K.n(5, 2); i++) { const a = R() * 6.283; F.push({ k: 'smoke', p: e.p, d: [Math.sin(a) * e.s * 0.9, e.s * (0.5 + 0.5 * R()), Math.cos(a) * e.s * 0.9], s: [e.s * 0.3, e.s * 0.75], t: t + 0.08, l: l * (e.s > 2 ? 1.35 : 1.7) }); } }
  bills(K, F, { g: 0, a: BL, b: RO, smoke: [0.115, 0.012, 0.17], order: order + 1, push: 0.35 });
  shocks(K, list.map((e) => ({ p: e.p, s: e.s * 1.35, t: e.t || 0, l: (e.l || 0.42) * 0.85 })), { order: order - 1, face: 1 });
}
const scorch = (K, R, { order = 1, hot = 1 } = {}) => floor(K, R, R, `float n=texture2D(tN,q*.9).a,m=texture2D(tN,q*2.1+.4).r;float w=.62+.16*sin(a*5.+n*5.)+.14*hh(floor(a*2.546)+3.);float g=smoothstep(0.,.05,uP),f=1.-smoothstep(.62,1.,uP),h=pw(1.-uP,2.2)*${f3(hot)};float bd=1.-smoothstep(w-.12,w+.14,r+(m-.5)*.18);float cr=1.-smoothstep(.0,.07,abs(m-.5+(n-.5)*.3));float rg=1.-smoothstep(.0,.05,abs(r-ez(uP*3.5)*.96));col=vec3(.012,.004,.022)+(d1*1.0+d2*.4*h)*cr*bd*h*1.5+c1*.55*h*(1.-r)+c2*rg*(1.-smoothstep(.12,.34,uP))*.9;al=max(bd*.82*g*f,rg*(1.-smoothstep(.12,.34,uP)));oc=.96;`, { order });
const GLOWP = (K, R, y = 0.03) => floor(K, R, R, `float n=texture2D(tN,vec2(a*.9549,r*.8-uT*.8)).a;float f=min(1.,uT*6.);al=(1.-smoothstep(.1,1.,r))*(.35+.35*n)*f;col=c1*.65*(1.-r)+vec3(.02,.0,.04);oc=.55;`, { y, order: 1 });
// 꼬리: 카드 뒤로 길게 타는 힘
const cTail = (K, len, w, { y = 1, order = 7 } = {}) => { ribbon(K, many(5, (i) => [i, (i - 2) / 2, i === 2 ? 0.95 : 0.15 + 0.5 * K.rnd(), i % 4 === 1 ? 1 : 0]).flat(), 20, `vec3 P(float u,vec4 A,float st){float f=sin(u*9.-uT*26.+A.x*2.)*.10*u;return vec3(A.y*${f3(w * 0.55)}*(1.-u*.55)+f,${f3(y)}+(A.z-.5)*${f3(w * 0.7)}+f*.6,-.10-u*${f3(len)}*(.55+.6*A.z));}`, `${f3(w * 0.36)}*(1.-u*.95)*(.5+.6*A.z)*smoothstep(0.,.10,u+.04)`, { a: BL, b: RO, frag: BRUSH.replace('float fade=', 'float fade_=') + `put(cl,bo*(1.-smoothstep(.45,1.,q.x+(n-.5)*.5)),.72);`, order });
  ribbon(K, many(K.n(12, 6), (i) => [i, K.rnd(), K.rnd(), i % 2]).flat(), 5, `vec3 P(float u,vec4 A,float st){float f=fract(uT*(2.2+A.z*1.6)+A.y*7.);return vec3((A.y-.5)*${f3(w * 1.6)}*(1.+f),${f3(y)}+(A.z-.5)*${f3(w * 1.5)}*(1.+f),-f*${f3(len * 1.25)}-u*.22);}`, `.030*(1.-u)*(1.-fract(uT*(2.2+A.z*1.6)+A.y*7.))`, { a: BL, b: RO, frag: `float c=1.-smoothstep(.1,.6,y);put(mix(a1,a2,c),1.-smoothstep(.6,1.,y),.5);`, order: order + 1 }); };

export const EFFECTS = {
  /* ═════ 평타 ═════ 던지는 순간 (손 앞) */
  rmy_throw: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.42, seed: 3, ace: false }, BL, RO), R = K.rnd, S = K.o.ace ? 1.5 : 1;
    stage(K, { L: 0.42 }, () => { ribbon(K, many(3, (i) => [i, i * 0.5, R(), i % 2]).flat(), 26, `vec3 P(float u,vec4 A,float st){float h=ez(uT/.16),a=mix(-1.9,1.5,h)-u*1.7*(1.-.3*A.y)+A.y*.12,d=(.62+.22*A.y)*${f3(S)};return vec3(-sin(a)*d,1.12+.10*A.y-.12*sin(a),.20+cos(a)*d*.85);}`, `.17*${f3(S)}*smoothstep(0.,.14,u)*(1.-u)*(1.-smoothstep(.45,1.,uP))`, { a: BL, b: RO, frag: BRUSH + `put(cl,bo*fade,.88);`, order: 9 });
      bills(K, [{ k: 'glow', p: [0, 1.1, 0.75], s: [0.35 * S, 0.8 * S], l: 0.18 }, ...many(K.n(8, 4), (i) => ({ k: 'flame', p: [0, 1.1, 0.6], d: [(R() - 0.5) * 0.9, 0.3 * R(), 0.6 * R()], s: [0.12, 0.30 * S], l: 0.26, b: i % 2 }))], { g: 0, a: BL, b: RO }); sparks(K, 12, [0, 1.1, 0.7], 0.6, { fwd: 1.4 }); });
    return fin(K);
  },
  /* 날아가는 카드 [반복]. 앞 = +Z. ace = 에이스(크고 황금빛 테두리) */
  rmy_card: (THREE, opt) => {
    const K = make(THREE, opt, { ace: false, spin: 1, seed: 5 }, BL, RO), ace = K.o.ace, S = ace ? 1.15 : 0.56;
    stage(K, { L: 1 }, () => { cTail(K, ace ? 2.9 : 1.9, S * 0.80, { y: 1 }); GLOWP(K, S * 1.5);
      if (ace) { ribbon(K, many(K.n(4, 3), (i) => [i, i / 4, 0, i % 2]).flat(), 26, `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+uT*15.-u*2.4,d=.95+u*.35;return vec3(sin(a)*d,1.+cos(a)*d*.75,-u*1.5);}`, `.12*smoothstep(0.,.14,u)*(1.-u)`, { a: BL, b: RO, frag: BRUSH + `put(cl,bo*fade,.8);`, order: 8 }); }
      cards(K, { iA: [0, 1, 0, 0], iB: [K.o.spin, 0, 0, 0] }, `void CP(out vec3 c,out mat3 M,out float s,out float e,out float d){c=vec3(0.,1.+.03*sin(uT*20.),0.);M=rx(-2.24+.16*sin(uT*9.))*ry(.26*sin(uT*7.))*rz(iB.x*uT*${ace ? '5.' : '9.'}+.6);s=${f3(S)}*min(1.,.4+uT*9.);e=.75+.25*sin(uT*24.);d=0.;}`, { order: 11, decl: EUL, ...(ace ? { a: GD, b: BL, halo: 1.2 } : {}) }); });
    return fin(K, [], true);
  },
  /* 카드가 터지는 순간. size = 폭발 반지름(칸), 맞은 자리 발밑 */
  rmy_boom: (THREE, opt) => {
    const K = make(THREE, opt, { size: 1, y: 0.95, life: 1.0, seed: 1 + Math.floor(Math.random() * 9000) }, BL, RO), s = K.o.size, y = K.o.y;
    stage(K, { L: 1.0 }, () => { blast(K, [{ p: [0, y, 0], s, l: 0.44, f: s > 1.3 ? 20 : 11, n: s > 1.3 ? 18 : 12 }]); scraps(K, [{ p: [0, y, 0], s: s * 0.9, n: s > 1.3 ? 14 : 7, c: 0.15 + 0.05 * s }]); sparks(K, s > 1.3 ? 26 : 14, [0, y, 0], s * 1.3, { l: 0.42 }); });
    stage(K, { L: 0.95 }, () => scorch(K, s * 1.15)); return fin(K, [{ t: 0.02, kind: 'damage', r: s }]);
  },
  /* ═════ 궁극기: 로열 플러시. 시전 순간 (레미 자리) ═════ */
  rmy_deal: (THREE, opt) => {
    const K = make(THREE, opt, { dist: 5, life: 0.95, seed: 9 }, BL, RO), R = K.rnd, D = K.o.dist, n = K.n(30, 16);
    stage(K, { L: 0.95 }, () => { cards(K, { iA: many(n, (i) => [i / n, R(), R(), 0.10 + 0.30 * i / n]).flat(), iB: many(n, () => [R(), R(), R(), R()]).flat() }, `void CP(out vec3 c,out mat3 M,out float s,out float e,out float d){float k=clamp((uT-iA.w)/.46,0.,1.),a=(iA.y-.5)*2.4;vec3 b=vec3(0.,1.15,.45),t=vec3((iA.y-.5)*3.4,3.4+1.2*iA.z,${f3(D)}*.80);vec3 m=vec3(sin(a)*1.3,2.6+iA.z,1.0);c=mix(mix(b,m,k),mix(m,t,k),k);M=ry(k*9.+iB.x*6.)*rx(k*12.+iB.y*6.)*rz(iB.z*6.);s=uT<iA.w?0.:.26*min(1.,k*8.);e=1.;d=smoothstep(.82,1.,k);}`, { order: 11, decl: EUL });
      // 손에서 펼쳐지는 다섯 장
      cards(K, { iA: many(5, (i) => [i, (i - 2), 0, 0]).flat(), iB: many(5, () => [R(), 0, 0, 0]).flat() }, `void CP(out vec3 c,out mat3 M,out float s,out float e,out float d){float g=ez(uT/.12);float a=iA.y*.36*g;c=vec3(-sin(a)*.62,1.25+cos(a)*.50,.62+iA.x*.012);M=rx(-2.32)*rz(-a);s=.46*g;e=.8+.7*smoothstep(.05,.3,uT);d=smoothstep(.30,.48,uT);}`, { order: 12, decl: EUL });
      bills(K, many(K.n(14, 7), (i) => ({ k: 'flame', p: [(R() - 0.5) * 0.9, 1.2, 0.55], d: [(R() - 0.5) * 0.6, 0.9 + 0.7 * R(), 0.2], s: [0.16, 0.42], t: 0.28 * R(), l: 0.34, b: i % 3 === 0 })), { g: 0, a: BL, b: RO, order: 9 }); ring(K, 1.5, { life: 0.4, h: 0.2, w: 0.5 }); });
    return fin(K);
  },
  /* 떨어지는 자리. r = 반경. 소용돌이 0~, 다섯 장 떠 있음 .30, 내리꽂힘 .86~1.02, 별 이어짐 1.05~1.45, 대폭발 1.55, 끝 3.3 */
  rmy_ult: (THREE, opt) => {
    const K = make(THREE, opt, { r: 3, life: 3.3, seed: 21 }, BL, RO), r = K.o.r, R = K.rnd, TS = 0.86, TB = 1.55, n = K.n(64, 30), RC = r * 0.74, P5 = many(5, (i) => { const a = i / 5 * 6.28318; return [Math.sin(a) * RC, Math.cos(a) * RC]; });
    stage(K, { L: TB + 0.25 }, () => floor(K, r * 1.06, r * 1.06, `float n=texture2D(tN,vec2(a*.6366,r*.8-uT*.6)).a,m=texture2D(tN,q*1.7+uT*.06).r;float g=ez(uT/.35),f=1.-smoothstep(.90,1.,uP),ch=smoothstep(1.0,1.5,uT);vec2 p=q;float d=9.,pr=clamp((uT-1.03)/.34,0.,1.);for(int i=0;i<5;i++){float a1_=float(i)*1.256637,a2_=a1_+2.513274;vec2 A=vec2(sin(a1_),cos(a1_))*.698,B=vec2(sin(a2_),cos(a2_))*.698;B=mix(A,B,pr);vec2 e=B-A,w=p-A;float h=clamp(dot(w,e)/max(dot(e,e),1e-4),0.,1.);d=min(d,length(w-e*h));}d=mix(9.,d,step(.001,pr));d+=(m-.5)*.018;float ln=1.-smoothstep(.006,.020,d),gl=exp(-d*24.)*step(.001,pr);float r1=1.-smoothstep(.006,.016,abs(r-.965*g)),r2=(1.-smoothstep(.004,.012,abs(r-.90*g)))*step(.4,fract(a*3.8197+uT*.8));float tk=fract(a/6.28318*20.-uT*.12)-.5,dm=1.-smoothstep(.020,.030,abs(tk*6.28318/20.*r)*1.35+abs(r-.80*g)*.8);float sw=smoothstep(.50,.74,texture2D(tN,vec2(a*.9549+log(max(r,.03))*.9-uT*.8,log(max(r,.03))*.5+uT*.5)).a);float pu=pw(.5+.5*sin(uT*mix(9.,34.,ch)),3.);col=vec3(.012,.002,.030)*(1.+n)+c1*(.16+.25*ch)*sw*(1.-r*.5)+c1*exp(-r*3.)*ch*(.3+.4*pu);col+=(c1*1.0+c2*.45)*max(r1,r2*.8)+(c1*.8+c2*.3)*dm;col=mix(col,d1*1.1+d2*(.4+.6*pu),max(ln,0.));col+=(d1*.7+c1*.6)*gl*(.6+.6*pu);al=max(max(.76*(1.-smoothstep(.94,1.,r/max(g,.02))),r1),max(ln,gl*.8))*f;oc=.94;`));
    // 카드 폭풍
    stage(K, { L: TB + 0.05 }, () => { cards(K, { iA: many(n, (i) => [i / n + 0.02 * R(), R(), R(), R()]).flat(), iB: many(n, () => [R(), R(), R(), R()]).flat() }, `void CP(out vec3 c,out mat3 M,out float s,out float e,out float d){float ch=smoothstep(1.05,1.52,uT),in_=smoothstep(0.,.35,uT-iA.w*.22);float w=2.6+2.2*iA.y,a=iA.x*6.28318*3.+uT*w+ch*ch*7.*(.6+.6*iA.y),h=mix(.25,3.4,iA.z);float R_=${f3(r)}*(.42+.55*iA.y)*(.75+.10*h)*mix(1.7,1.,in_)*(1.-.80*ch*ch);h=mix(h+2.5*(1.-in_),1.3+(h-1.3)*.35,ch*ch);c=vec3(sin(a)*R_,h+.14*sin(uT*5.+iB.x*9.),cos(a)*R_);M=ry(a+1.57+iB.y*.8)*rx(-.5+iB.x*1.4+uT*(2.+5.*iB.z))*rz(iB.w*6.+uT*3.);s=.27*(.75+.5*iB.x)*in_;e=.35+1.1*ch;d=0.;}`, { order: 9, decl: EUL, halo: 0.75 });
      ribbon(K, many(K.n(16, 9), (i) => [i, i / 16, R(), i % 4 === 0 ? 1 : 0]).flat(), 26, `vec3 P(float u,vec4 A,float st){float ch=smoothstep(1.05,1.52,uT),a=A.y*6.28318+uT*(4.2+2.*A.z)+ch*ch*8.-u*(1.5+.8*A.z),h=.15+3.0*fract(A.z*5.7);float R_=${f3(r)}*(.60+.42*A.z)*(.8+.08*h)*(1.-.78*ch*ch);return vec3(sin(a)*R_,h*mix(1.,.6,ch)+.10*sin(a*3.),cos(a)*R_);}`, `.15*(.5+.7*A.z)*smoothstep(0.,.16,u)*(1.-u)*smoothstep(0.,.12,uP)`, { a: BL, b: RO, frag: BRUSH + `put(cl,bo*fade*.9,.7);`, order: 8 }); });
    // 거대한 다섯 장: 멈칫 떠 있다가 내리꽂힌다
    stage(K, { L: TB + 0.06 }, () => cards(K, { iA: P5.flatMap(([x, z], i) => [x, z, i / 5 * 6.28318, i]), iB: many(5, (i) => [i * 0.21, 0.30 + i * 0.035, TS + i * 0.035, R()]).flat() }, `void CP(out vec3 c,out mat3 M,out float s,out float e,out float d){float g=ez((uT-iB.y)/.20),k=clamp((uT-iB.z)/.085,0.,1.),k2=k*k,wb=exp(-max(uT-iB.z-.085,0.)*13.)*sin((uT-iB.z)*60.)*step(1.,k);float ch=smoothstep(1.05,1.50,uT);float y=mix(3.55+.10*sin(uT*5.+iA.w)+.45*smoothstep(iB.z-.16,iB.z-.02,uT),.98,k2);c=vec3(iA.x,y,iA.y)*vec3(1.);float yaw=mix((1.-g)*9.+iA.w*.3+sin(uT*3.+iA.w)*.25,0.,smoothstep(iB.z-.16,iB.z,uT));M=ry(yaw)*rx(-2.42+.14*wb)*rz(.12*sin(iA.z*3.)+.08*wb);s=uT<iB.y?0.:1.28*g*(1.+.10*ch*sin(uT*52.));e=.55+.35*k+.85*ch;d=0.;}`, { order: 13, decl: EUL, halo: 1.1 }));
    P5.forEach(([x, z], i) => stage(K, { x, z, t0: TS + i * 0.035 + 0.075, L: 0.55 }, () => { shocks(K, [{ p: [0, 0.25, 0.05], s: 1.0, l: 0.28 }]); dust(K, 7, 1.0, 0.42); if (i % 2 === 0 || !K.low) ring(K, 1.15, { life: 0.34, h: 0.2, w: 0.45, seg: 32 }); }));
    stage(K, { t0: TS, L: 0.6 }, () => sparks(K, 40, [0, 0.3, 0], r * 1.1, { l: 0.5 }));
    // 힘이 가운데로 모인다
    stage(K, { t0: 1.08, L: TB - 1.08 }, () => { ribbon(K, many(K.n(20, 10), (i) => [i, i % 5, R(), i % 3 === 0 ? 0 : 1]).flat(), 14, `vec3 P(float u,vec4 A,float st){float a=A.y*1.256637;vec3 s_=vec3(sin(a)*${f3(RC)},1.0+.7*A.z,cos(a)*${f3(RC)});float k=clamp(uP*1.6-A.z*.6,0.,1.),x=clamp(k*1.4-u*.4,0.,1.);vec3 c=mix(s_,vec3(0.,1.25,0.),x*x);c.y+=sin(3.14159*x)*.5*(A.z-.3);return c+vec3(cos(a),0.,-sin(a))*sin(3.14159*x)*(A.z-.5)*1.4;}`, `.09*smoothstep(0.,.15,u)*(1.-u)*smoothstep(0.,.1,uP)`, { a: BL, b: RO, frag: BRUSH + `put(cl,bo*fade,.75);`, order: 12 }); bills(K, [{ k: 'glow', p: [0, 1.25, 0], s: [0.1, 1.25], l: TB - 1.08, b: 1 }, { k: 'flame', p: [0, 1.25, 0], s: [0.08, 0.62], l: TB - 1.08, b: 1 }], { g: 0, a: BL, b: RO, order: 14 }); });
    // 대폭발: 다섯 장이 먼저, 가운데가 크게
    stage(K, { t0: TB, L: 1.35 }, () => { blast(K, P5.map(([x, z], i) => ({ p: [x, 1.0, z], s: r * 0.42, t: i * 0.022, l: 0.50, f: 9, n: 10, arcs: 1 })), { order: 12 }); });
    stage(K, { t0: TB + 0.07, L: 1.45 }, () => { blast(K, [{ p: [0, 1.25, 0], s: r * 0.98, l: 0.72, f: 40, n: 26, arcs: 6 }], { order: 16 }); scraps(K, [{ p: [0, 1.4, 0], s: r * 0.85, n: 54, c: 0.25, l: 1.35 }], { up: 1.55 }); sparks(K, 60, [0, 1.2, 0], r * 1.25, { l: 0.75, s: 0.048 }); });
    stage(K, { t0: TB + 0.05, L: 0.95 }, () => { wallF(K, r * 1.02, 2.2, { grow: 0.28, order: 13, end: 0.52 }); wallF(K, r * 0.42, 4.2, { grow: 0.18, order: 14, end: 0.42, n: 4 }); shaftW(K, r * 0.5, r * 1.15, 4.0, { dens: 1.1, order: 11 }); ring(K, r * 1.12, { life: 0.6, h: 0.45, w: 1.0 }); debris(K, rockGeo(THREE), fling(K, K.n(22, 11), r, { v: 6, s: 0.14, life: 0.9, hot: 0.5 }), { base: [0.36, 0.25, 0.20], g: 15 }); dust(K, 24, r * 1.05, 0.8, { s: 1.6 }); });
    stage(K, { t0: TB + 0.05, L: 1.68 }, () => scorch(K, r * 1.05, { hot: 1.3 }));
    return fin(K, [{ t: TS + 0.16, kind: 'damage', part: 'slam' }, { t: TB + 0.05, kind: 'damage', part: 'boom', last: true }]);
  },
  /* ═════ 1가젯: 봉 도약. dist = 뛰는 거리. 레미 위치 fx.hero(t) → {z, y, spin} ═════ */
  rmy_vault: (THREE, opt) => {
    const K = make(THREE, opt, { dist: 3.2, height: 1.9, life: 1.55, seed: 31 }, BL, RO), D = K.o.dist, H = K.o.height, R = K.rnd, T0 = 0.10, T1 = 0.55, IZ = D + 1.15;
    const HG = `vec3 hro(float t){float k=clamp((t-${f3(T0)})/${f3(T1 - T0)},0.,1.);return vec3(0.,4.*${f3(H)}*k*(1.-k),k*${f3(D)});}`;
    // 봉: 짚고 → 넘고 → 내려찍는다
    const ST = `${HG}void stf(out vec3 a,out vec3 b){vec3 h=hro(uT)+vec3(-.32,1.15,.20);float k=clamp((uT-${f3(T0)})/${f3(T1 - T0)},0.,1.);vec3 g=vec3(-.32,.02,${f3(D * 0.36)});vec3 ax=normalize(h-g);vec3 a1=h-ax*1.25,b1=h+ax*1.0;if(uT<${f3(T0)}){float j=uT/${f3(T0)};vec3 x2=normalize(mix(vec3(0.,.9,-.5),g-h,j));a1=h+x2*1.3;b1=h-x2*.95;}float q=smoothstep(.45,.72,k);float th=mix(2.6,-.52,pw(clamp((uT-${f3(T0 + 0.30)})/${f3(T1 - T0 - 0.28)},0.,1.),2.));vec3 x3=vec3(0.,sin(th),cos(th));vec3 a2=h+x3*1.55,b2=h-x3*.75;a=mix(a1,a2,q);b=mix(b1,b2,q);}`;
    stage(K, { L: 0.95 }, () => { const cyl = new THREE.CylinderGeometry(1, 1, 1, 12, 1), vs = (rad) => `varying vec3 vN,vV;varying float vY;${ST}void main(){vec3 a,b;stf(a,b);vec3 y=b-a,yn=normalize(y),x=normalize(cross(yn,vec3(1.,.02,.03))),z=cross(x,yn);vec3 p=(a+b)*.5+y*position.y*${f3(1 + rad * 0.4)}+(x*position.x+z*position.z)*${f3(rad)};vN=normalMatrix*(x*normal.x+yn*normal.y+z*normal.z);vY=position.y+.5;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`;
      K.add(cyl, K.mat(vs(0.062), `varying vec3 vN,vV;varying float vY;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));float n=texture2D(tN,vec2(vY*2.-uT*2.,.3)).a;vec3 b=mix(c0*1.5,c1*.55,smoothstep(.4,.7,n));float bd=step(abs(vY-.5),.10)+step(vY,.05)+step(.95,vY);b=mix(b,vec3(.06,.02,.10),min(bd,1.)*.8);vec3 c=b+c1*f*.8+c2*pw(1.-abs(vY-.0),6.)*.9+c2*smoothstep(.5,1.,f)*.5;gl_FragColor=vec4(tm(c),1.-smoothstep(.80,1.,uP));}`), null, 10);
      K.add(cyl.clone(), K.mat(vs(0.17), `varying vec3 vN,vV;varying float vY;void main(){float f=abs(dot(normalize(vN),normalize(vV)));float n=texture2D(tN,vec2(vY*1.6-uT*2.6,f*.6+uT)).a;float al=pw(f,1.6)*smoothstep(.30,.75,n+.25*(1.-vY));put(c1+c2*al*.4,al*.75*(1.-smoothstep(.75,.95,uP)),.25);}`, { side: THREE.FrontSide }), null, 9); });
    stage(K, { L: 0.5 }, () => { dust(K, 12, 1.0, 0.4, { dir: Math.PI }); ring(K, 1.0, { life: 0.35, h: 0.2, w: 0.4, seg: 32 }); }); stage(K, { z: D * 0.36, t0: 0.09, L: 0.5 }, () => { shocks(K, [{ p: [-0.32, 0.12, 0], s: 0.7, l: 0.3 }]); sparks(K, 10, [-0.32, 0.1, 0], 0.7); });
    // 넘어가는 궤적
    stage(K, { t0: T0, L: T1 - T0 + 0.25 }, () => ribbon(K, many(K.n(7, 4), (i) => [i, (i - 3) / 3, R(), i % 3 === 0 ? 1 : 0]).flat(), 26, `${HG}vec3 P(float u,vec4 A,float st){vec3 c=hro(uT+${f3(T0)}-u*.24*(.7+.6*A.z));return c+vec3(A.y*.38,.35+1.1*A.z,0.);}`, `.13*(.5+.7*A.z)*smoothstep(0.,.14,u)*(1.-u)*(1.-smoothstep(.60,1.,uP))`, { a: BL, b: RO, frag: BRUSH + `put(cl,bo*fade,.8);`, order: 7 }));
    // 내려찍는 궤적
    stage(K, { t0: T1 - 0.16, L: 0.40 }, () => ribbon(K, many(3, (i) => [i, i / 2, R(), i % 2]).flat(), 30, `${HG}vec3 P(float u,vec4 A,float st){float h=clamp(uT/.15,0.,1.),th=mix(2.5,-.55,h*h)+u*(1.6-.4*A.y);th=min(th,2.5);float d=1.60-.22*A.y;return hro(uT+${f3(T1 - 0.16)})+vec3(-.32+.03*A.y,1.15+sin(th)*d,.20+cos(th)*d);}`, `.30*(1.-.3*A.y)*smoothstep(0.,.12,u)*(1.-u)*(1.-smoothstep(.55,1.,uP))`, { a: BL, b: RO, frag: BRUSH + `put(cl,bo*fade,.9);`, order: 11 }));
    stage(K, { z: IZ, t0: T1, L: 1.0 }, () => { blast(K, [{ p: [-0.2, 0.55, 0], s: 1.35, l: 0.48, f: 18, n: 16, arcs: 3 }]); scraps(K, [{ p: [0, 0.6, 0], s: 1.1, n: 10, c: 0.19 }]); wallF(K, 1.75, 1.0, { grow: 0.24, order: 11, end: 0.45 }); debris(K, rockGeo(THREE), fling(K, K.n(12, 6), 1.6, { v: 4.5, s: 0.10, life: 0.7, hot: 0.4 }), { base: [0.36, 0.25, 0.20], g: 15 }); dust(K, 14, 1.7, 0.6, { s: 1.3 }); }); stage(K, { z: IZ, t0: T1, L: 1.0 }, () => scorch(K, 1.85, { hot: 1.2 }));
    const e = fin(K, [{ t: T0, kind: 'jump' }, { t: T1, kind: 'damage', z: IZ, r: 1.8 }]); e.T = { jump: T0, land: T1 }; e.hero = (t) => { const k = clamp((t - T0) / (T1 - T0)); return { z: k * D, y: 4 * H * k * (1 - k), k }; }; return e;
  },
  /* ═════ 2가젯: 조커 함정 [반복]. 밟으면 지우고 rmy_boom {size 1.8} ═════ */
  rmy_trap: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.0, seed: 41 }, BL, RO), r = K.o.r, R = K.rnd;
    stage(K, { L: 1 }, () => { floor(K, r, r, `float g=ez(uT/.3),n=texture2D(tN,q*1.2+uT*.08).a;float b=.5+.5*sin(uT*6.);float r1=1.-smoothstep(.012,.030,abs(r-.93*g)),tk=fract(a/6.28318*12.+uT*.12)-.5,dm=1.-smoothstep(.030,.046,abs(tk*6.28318/12.*r)*1.3+abs(r-.76*g)*.8);float pu=1.-smoothstep(0.,.08,abs(r-(1.-fract(uT*.8))));col=vec3(.012,.002,.03)+c1*(.12+.14*n)*(1.-r)+c1*pu*.35*r+(c1*.95+c2*.35*b)*r1+(d1*.95+d2*.3*b)*dm;al=max(max(.58*(1.-smoothstep(.80,.96,r/max(g,.02))),r1),max(dm,pu*.3*step(r,.93)));oc=.92;`, { order: 2 });
      cards(K, { iA: [0, 0, 0, 0], iB: [0.3, 0, 0, 0] }, `void CP(out vec3 c,out mat3 M,out float s,out float e,out float d){float g=ez(uT/.28);c=vec3(0.,.42+.07*sin(uT*2.6)+1.2*(1.-g),0.);M=ry(uT*.9+(1.-g)*8.)*rx(-1.42+.12*sin(uT*2.));s=.62*g;e=.45+.45*pw(.5+.5*sin(uT*6.),2.);d=0.;}`, { order: 9, decl: EUL });
      ribbon(K, many(K.n(9, 5), (i) => [i, i / 9, R(), i % 3 === 0 ? 1 : 0]).flat(), 7, `vec3 P(float u,vec4 A,float st){float f=fract(uT*(.6+.4*A.z)+A.z*7.),a=A.y*6.28318+f*1.6;return vec3(sin(a)*${f3(r * 0.72)}*(1.-.5*f),f*1.1+u*.18,cos(a)*${f3(r * 0.72)}*(1.-.5*f));}`, `.032*sin(3.14159*u)*sin(3.14159*fract(uT*(.6+.4*A.z)+A.z*7.))`, { a: BL, b: RO, frag: `float c=1.-smoothstep(.1,.6,y);put(mix(a1,a2,c),1.-smoothstep(.6,1.,y),.5);`, order: 8 }); });
    return fin(K, [], true);
  },
  /* ═════ 1스타파워: 연쇄 폭발. 적을 도는 카드 [반복] fx.set(0~3) ═════ */
  rmy_mark: (THREE, opt) => {
    const K = make(THREE, opt, { count: 1, seed: 51 }, BL, RO); let v = K.o.count, s = 0, lt = 0;
    stage(K, { L: 1 }, () => { cards(K, { iA: [0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0], iB: [0.1, 0, 0, 0, 0.5, 0, 0, 0, 0.8, 0, 0, 0] }, `void CP(out vec3 c,out mat3 M,out float s,out float e,out float d){float on=clamp(zC-iA.x,0.,1.),a=iA.x*2.0944+uT*(2.4+zC*.9);float R_=mix(1.7,.82,on);c=vec3(sin(a)*R_,1.12+.12*sin(uT*3.+iA.x*2.),cos(a)*R_);M=ry(a)*rx(-.98)*rz(.12*sin(uT*4.+iA.x));s=.34*on*(1.+.10*step(2.5,zC)*sin(uT*30.));e=.35+.3*zC;d=0.;}`, { order: 9, decl: EUL });
      ribbon(K, many(3, (i) => [i, 0, 0, 0]).flat(), 24, `vec3 P(float u,vec4 A,float st){float a=A.x*2.0944+uT*(2.4+zC*.9)-.25-u*1.35;return vec3(sin(a)*.82,1.12+.12*sin(uT*3.+A.x*2.),cos(a)*.82);}`, `.15*(1.-u)*smoothstep(0.,.10,u)*clamp(zC-A.x,0.,1.)`, { a: BL, b: RO, frag: BRUSH + `put(cl,bo*fade*.9,.65);`, order: 7 }); GLOWP(K, 1.15); });
    const e = fin(K, [], true); e.set = (x) => { v = clamp(x, 0, 3); }; return drive(K, e, { zC: 1 }, (t) => { const d = Math.min(0.05, Math.max(0, t - lt)); lt = t; s += (v - s) * (1 - Math.exp(-d * 13)); return { zC: s }; });
  },
  // 세 장이 모여 터진다. 적 발밑
  rmy_chain: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.35, seed: 57 }, BL, RO), TB = 0.24;
    stage(K, { L: TB + 0.02 }, () => cards(K, { iA: [0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0], iB: [0.1, 0, 0, 0, 0.5, 0, 0, 0, 0.8, 0, 0, 0] }, `void CP(out vec3 c,out mat3 M,out float s,out float e,out float d){float k=clamp(uT/${f3(TB)},0.,1.),o=sin(3.14159*min(k*1.6,1.))*.5,a=iA.x*2.0944+k*k*7.;float R_=(.82+o)*(1.-pw(k,5.));c=vec3(sin(a)*R_,1.12+o*.5,cos(a)*R_);M=ry(a)*rx(-.98)*rz(k*k*6.);s=.36*(1.+.5*o);e=1.+k*.5;d=0.;}`, { order: 12, decl: EUL }));
    stage(K, { t0: TB, L: 1.05 }, () => { blast(K, [{ p: [0, 1.05, 0], s: 1.35, l: 0.50, f: 18, n: 18, arcs: 3 }]); scraps(K, [{ p: [0, 1.1, 0], s: 1.15, n: 14, c: 0.21 }]); sparks(K, 24, [0, 1.1, 0], 1.6, { l: 0.5 }); ring(K, 1.7, { life: 0.42, h: 0.25, w: 0.5 }); }); stage(K, { t0: TB, L: 1.05 }, () => scorch(K, 1.55, { hot: 1.2 }));
    return fin(K, [{ t: TB, kind: 'damage', r: 1.3 }]);
  },
  /* ═════ 2스타파워: 에이스 준비됨 [반복]. 레미 자리 ═════ */
  rmy_ace: (THREE, opt) => {
    const K = make(THREE, opt, { seed: 61 }, BL, RO), R = K.rnd;
    stage(K, { L: 1 }, () => { floor(K, 1.15, 1.15, `float g=ez(uT/.25);float n=texture2D(tN,vec2(a*.9549,r*.7-uT*.9)).a;float r1=1.-smoothstep(.010,.028,abs(r-.90*g)),tk=fract(a/6.28318*16.+uT*.25)-.5,dm=1.-smoothstep(.022,.036,abs(tk*6.28318/16.*r)*1.3+abs(r-.74*g)*.8);float fl=smoothstep(.45,.75,n)*smoothstep(.2,.8,r)*step(r,.9);col=vec3(.015,.002,.03)+c1*.45*fl+(d1*1.0+d2*.35)*r1+(c1+c2*.3)*dm;al=max(max(.55*(1.-smoothstep(.86,.95,r/max(g,.02))),r1),dm);oc=.9;`, { order: 2 });
      cards(K, { iA: [0, 0, 0, 0], iB: [0.6, 0, 0, 0] }, `void CP(out vec3 c,out mat3 M,out float s,out float e,out float d){float g=ez(uT/.3);c=vec3(-.95,1.75+.08*sin(uT*3.),.10);M=rx(-2.30)*ry(.45*sin(uT*1.7)+(1.-g)*9.)*rz(.14);s=.62*g;e=.85+.4*sin(uT*8.);d=0.;}`, { order: 10, decl: EUL, a: GD, b: BL });
      ribbon(K, many(K.n(6, 4), (i) => [i, i / 6, R(), i % 2]).flat(), 18, `vec3 P(float u,vec4 A,float st){float f=fract(uT*.8+A.y),a=A.y*6.28318+uT*3.-u*1.2;float d=1.0-.25*f;return vec3(sin(a)*d,.05+f*1.7,cos(a)*d);}`, `.075*sin(3.14159*u)*sin(3.14159*fract(uT*.8+A.y))`, { a: BL, b: RO, frag: BRUSH + `put(cl,bo*.9,.7);`, order: 7 }); });
    return fin(K, [], true);
  },
};
