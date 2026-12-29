// 블랙재규어 스킬 이펙트 (three.js 0.170). 다른 *_vfx3d.js와 쓰는 방법이 같습니다. 이 파일 하나만 있으면 됩니다.
// const fx = EFFECTS.이름(THREE, { r, life, enemy, low, ... }); scene.add(fx.object);  매 프레임 if (!fx.update(t, dt)) fx.dispose();
// 1 = 바닥 한 칸, 앞 = +Z, 원점 = 발밑. [반복]은 끝낼 때 dispose(). 공통 옵션: enemy(상대 팀 색), low(가벼운 버전)
//
//   jag_dash         { len:2.6, dash:0.2, dir:1|-1, r:1.9 }  일반 공격 돌진. dir과 r은 jag_claw와 같은 값. 출발한 자리에 두고 움직이지 않기. +Z = 돌진 방향
//   jag_claw         { r:1.9, dir:1|-1 }   일반 공격 할퀴기. 돌진과 동시에 부르고 재규어 몸을 따라다님. dir은 번갈아
//   jag_hit          { big, dir }           맞은 상대. 참격에 맞으면 big:true
//   jag_meter        .setAmount(0~1) .gain()  [반복] 패시브 데미지 미터. 발밑에서 몸을 따라다님(회전 X). 쌓일 때마다 gain()
//   jag_absorb       { power:0~1 }          맞아서 미터가 쌓이는 순간. 재규어 몸에서
//   jag_full                                미터가 100%가 된 순간
//   jag_ult          { power:0~1 }          궁극기. 반경 = 2.2 + 1.4×power (fx.hits[0].r). fx.hits[0].t(0.2초)에 피해
//   jag_heal         { power:0~1 }          궁극기 회복. jag_ult와 동시에 부르고 몸을 따라다님. fx.hits[0].t초에 회복
//   jag_stealth_in                          1가젯 은신 시작 (모두에게 보임)
//   jag_stealth      { life:3 }             은신 중. 나와 우리 팀 화면에만. 몸을 따라다님
//   jag_stealth_out                         은신이 풀리는 순간 (모두에게 보임)
//   jag_rush         { life:4 }             2가젯 질주. 몸을 따라다니고 같은 방향으로 회전
//   jag_slash        { r:1.15 }             [반복] 2가젯 동안 날아가는 참격. +Z = 진행 방향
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

// 블랙재규어: 흑요석 + 보랏빛. 데미지 미터가 찰수록 진보라 → 밝은 보라로 달아오른다
const JD = [[0.075, 0.008, 0.28], [0.56, 0.08, 1.75], [1.5, 0.75, 2.7]], AM = [[0.22, 0.0, 0.34], [1.32, 0.10, 2.2], [2.35, 1.0, 2.85]], SM = [0.062, 0.048, 0.085];
const mixP = (p0) => ((p) => JD.map((c, i) => c.map((v, j) => v + (AM[i][j] - v) * p)))(((x) => x * x * (3 - 2 * x))(Math.max(0, Math.min(1, (p0 - 0.42) / 0.42))));
const solo = (K, L, fn, t0 = 0, g = 0) => stage(K, { g, t0, L }, fn), FACE = `transpose(mat3(modelViewMatrix)/length(modelViewMatrix[0].xyz))`;
// 재규어 장미무늬: 끊어진 고리 + 가운데 점
const ROSF = `float ROS(vec2 p){vec2 i=floor(p),f=fract(p);float m=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(float(x),float(y)),c=i+g;float h=hh(c.x*1.7+c.y*9.3),h2=hh(c.x*5.1-c.y*3.7);vec2 d=g+.5+.42*(vec2(h,h2)-.5)-f;d*=1.+.18*vec2(h-.5,h2-.5);float l=length(d),an=atan(d.y,d.x),R=.29+.022*sin(an*3.+h*6.)+.016*sin(an*5.+h2*9.);float gp=smoothstep(.10,.20,abs(fract((an+h*6.28)/6.28318*(1.+step(.5,h2)))-.5)*(2.-step(.5,h2)));float ri=(1.-smoothstep(.070,.105,abs(l-R)))*gp;float dt=1.-smoothstep(.075,.11,length(d-.08*vec2(h2-.5,h-.5)));m=max(m,max(ri,dt*step(.25,h)));}return m;}`;
const addF = (m, fn, vs) => { m.material.fragmentShader = m.material.fragmentShader.replace('void main()', fn + 'void main()'); if (vs) m.material.vertexShader = m.material.vertexShader.replace('void main()', vs + 'void main()'); return m; };
// 흑요석 조각 (위 = +Y, 바닥이 원점)
const shard = (T) => { const g = new T.CylinderGeometry(0.03, 0.42, 1.5, 5, 2).translate(0, 0.75, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 1.5; p.setX(i, p.getX(i) * (1 + 0.25 * Math.sin(y * 9 + i)) + y * y * 0.22); p.setZ(i, p.getZ(i) * 0.72); } const h = g.toNonIndexed(); h.computeVertexNormals(); g.dispose(); return parts(T, [[h, 0xffffff]]); };
const OBS = `vec3 N_=normalize(vN),V_=normalize(vV);float ri=pw(1.-abs(dot(N_,V_)),2.6);float n=texture2D(tN,vO.xy*.8+vA.xy).a,n2=texture2D(tN,vO.xy*1.6+vA.zw).r;b=vec3(0.0187,0.0112,0.0324)*(.6+.9*n);float vein=1.-smoothstep(.0,.05,abs(n2-.5));`;
// 네 발톱 할퀴기: 겹친 초승달 n개. 몸통은 검고 날 끝만 뜨겁다. dir = 휘두르는 방향
function claws(K, { r, n = 4, span = 2.3, dir = 1, y0 = 1.45, y1 = 0.35, z = 0, w = 0.2, gap = 0.17, a, b, order = 12, sp = 2.3, spi = 0 }) {
  return ribbon(K, many(n, (i) => [i, n > 1 ? i / (n - 1) : 0, K.rnd(), 0]).flat(), K.n(30, 18), `vec3 P(float u,vec4 A,float st){float c=A.y,th=(u-.5)*${f3(span)}*(1.-.16*abs(c-.45))*${f3(dir)}+${f3(dir * 0.10)}*(c-.5);float R=${f3(r)}*(1.-c*${f3(gap * (n - 1))})*(1.-${f3(spi)}*(1.-u));return vec3(-sin(th)*R,mix(${f3(y0)},${f3(y1)},u)+(.5-c)*.12,${f3(z)}+cos(th)*R);}`, `${f3(w)}*(1.-.22*abs(A.y-.4))*pw(sin(3.14159*pw(u,.75)),.8)`, { a, b, order, frag: `float hd=ez(uP*${f3(sp)})*1.12-vI*.035,d=hd-q.x-.07*abs(q.y+.2);if(d<0.)discard;float e=q.y*.5+.5;float n1=texture2D(tN,vec2(q.x*1.4-uT*2.2,e*.5+vI*.23)).a,n2=texture2D(tN,vec2(q.x*2.6-uT*1.2,e*.9+vI*.4)).r;float er=smoothstep(.36,1.,uP)*1.25-.12+d*.12;float k=smoothstep(er,er+.14,n1*.6+n2*.4+.10*e);float bn=(1.-smoothstep(er+.10,er+.26,n1*.6+n2*.4+.10*e))*step(.05,er);float hot=exp(-(1.-e)*5.2),st=smoothstep(.5,.75,n1)*smoothstep(.0,.6,e);float hh_=exp(-pw(d*14.,2.));vec3 col=vec3(0.0153,0.0070,0.0257)*(1.+n2)+c1*(st*.28+hot*1.3+bn*.8)+c2*(hot*hot*1.5+hh_*.9);put(col,k*smoothstep(0.,.16,e)*(.92),.95);` });
}
// 몸을 감싸는 흑요석 갑옷 무늬 껍질
function armor(K, { al, col = `mix(c1,c2,ro*.4)`, grow = '1.', cut = '0.', order = 9 }) {
  return addF(K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;vec3 p=position*vec3(.56,1.02,.56)*(${grow})+vec3(0.,.98,0.);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){float a=atan(vO.x,vO.z),h=vO.y;float n=texture2D(tN,vec2(a*.4775,h*.5)).a;float ct=${cut};if(n+h*.35<ct)discard;float ro=ROS(vec2(a*1.592,h*3.2+3.));float f=pw(1.-max(dot(normalize(vN),normalize(vV)),0.),2.4);float ed=1.-smoothstep(ct,ct+.12,n+h*.35);put(${col}*(.6+ro*.8+f)+c2*(ed*.6+f*f*.4),(ro*.85+f*.75+ed*.8)*(${al}),.55);}`, { side: K.THREE.FrontSide }), null, order), ROSF);
}

// 휘어진 발톱 (끝 = +Z)
const talonGeo = (T) => { const g = new T.ConeGeometry(0.17, 1.0, 7, 8).rotateX(Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) + 0.5; p.setY(i, p.getY(i) * 1.25 - z * z * 0.10); p.setX(i, p.getX(i) * 0.72 + z * z * 0.34); } const h = g.toNonIndexed(); h.computeVertexNormals(); g.dispose(); return parts(T, [[h, 0xffffff]]); };
/* 거대한 발톱 후리기. rows = [반지름 비율, 폭 비율, 높이, 늦음]. 바깥 날은 하얗게 타고, 몸통은 보라 결, 안쪽은 검게 찢어진다 */
const ROWS = [[1, 0.27, 0.95, 0], [0.705, 0.235, 0.78, 0.05], [0.445, 0.19, 0.60, 0.10]];
function sweep(K, { r, dir = 1, span = 2.75, rows = ROWS, tf = 0.17, tilt = 0.55, order = 12, a }) {
  const inst = { iA: rows.flat() }, HD = `(1.-pw(1.-clamp(uT/${f3(tf)}-iA.w,0.,1.),2.4))`;
  for (const sh of [0, 1]) K.add(grid(K.THREE, K.n(54, 30), K.n(8, 5)), K.mat(`attribute vec4 iA;varying vec2 q;varying float vH,vI;void main(){q=position.xy;float u=q.x,v=q.y;vH=${HD}*1.10;vI=iA.x;float a=((u-.5)*${f3(span)}+(1.-iA.x)*.22)*${f3(dir)};float tp=pw(sin(3.14159*pw(clamp(u,0.,1.),.72)),.85);float gr=1.+.07*ez(uP*1.3);float R=${f3(r)}*iA.x*gr-v*${f3(r)}*iA.y*tp;float y=iA.z+(.5-u)*${f3(tilt)}+${sh ? '-.16*(.4+v)*tp' : '.13*sin(3.14159*v)*tp'};gl_Position=projectionMatrix*modelViewMatrix*vec4(-sin(a)*R,max(y,.06),cos(a)*R,1.);}`,
    `varying vec2 q;varying float vH,vI;void main(){float d=vH-q.x-.05*q.y;if(d<0.)discard;float v=q.y;float n1=texture2D(tN,vec2(q.x*.9-uT*1.1+vI*3.,v*.55)).a,n2=texture2D(tN,vec2(q.x*2.1-uT*.7,v*.9+vI*5.)).r,n3=texture2D(tN,vec2(q.x*.55-uT*1.9,v*2.3+vI)).g;float st=smoothstep(.42,.78,n1*.45+n3*.65);float dk=smoothstep(.34,1.,uP);float er=dk*1.35-.18+d*.10*dk;float m=(1.-v)*.62+n2*.42+n1*.18;float k=smoothstep(er+.10*v,er+.10*v+.13,m)*(1.-smoothstep(.84,1.02,v+(n3-.5)*.42));float bn=(1.-smoothstep(er+.10*v+.10,er+.10*v+.28,m))*step(.03,dk);float e=exp(-v*3.6),wh=1.-smoothstep(.17,.36,v+(n2-.5)*.14),hd=exp(-d*d*60.);${sh ? 'put(c0*.5+c1*st*.25,k*.7,.8);' : `vec3 col=mix(c1*(.26+.95*st*st),${VC(K, [0.02, 0.006, 0.05])}+c1*st*st*.22,smoothstep(.44,.66,v+(n1-.5)*.18));col+=c1*(e*.55+bn*1.2)+c2*(e*.45+hd*1.4*(1.-v)+bn*.5+st*st*(1.-v)*.30)+vec3(2.2,1.9,2.4)*(wh*2.1+hd*(1.-v)*.8)*(1.-.85*dk);put(col,k*(.94+e),.93);`}}`, { a }), { iA: inst.iA.slice() }, order - sh);
  // 궤적 끝을 달리는 진짜 발톱
  toy(K, talonGeo(K.THREE), { iA: inst.iA.slice() }, `float h=(1.-pw(1.-clamp(t/${f3(tf)}-A.w,0.,1.),2.4));float a=((h-.5)*${f3(span * 0.96)}+(1.-A.x)*.22)*${f3(dir)};float R_=${f3(r)}*A.x*.965;c=vec3(-sin(a)*R_,A.z+(.5-h)*${f3(tilt)}+.05,cos(a)*R_);s=${f3(r * 0.68)}*(.7+.3*A.x)*smoothstep(0.,.03,t)*(1.-smoothstep(${f3(tf * 1.05)},${f3(tf * 1.7)},t));P.x*=${f3(-dir)};R=rotAx(vec3(0.,1.,0.),atan(-cos(a)*${f3(dir)},-sin(a)*${f3(dir)}));`, { gl: 50, sp: 0.5, glow: 0.5, order: 14, fs: OBS + `b+=c1*(ri*1.1+.15+smoothstep(-.1,.5,vO.z)*1.4)+c2*smoothstep(.1,.5,vO.z)*1.1;` });
}
function VC(K, c) { return `vec3(${K.base(c).map(f3).join(',')})`; }
// 잔상용 고양이 실루엣
const catGeo = (T) => { const q = []; for (let i = 0; i <= 8; i++) { const a = i / 8; q.push(new T.Vector3(0.12 * Math.sin(a * 5), 0.55 + a * 0.55, -0.3 - a * 0.75)); } return parts(T, [[new T.CapsuleGeometry(0.31, 0.46, 5, 12).translate(0, 0.8, 0), 0xffffff], [new T.SphereGeometry(0.36, 16, 12).translate(0, 1.5, 0.05), 0xffffff], ...[-1, 1].flatMap((s) => [[new T.ConeGeometry(0.13, 0.26, 5).rotateZ(-s * 0.3).translate(s * 0.23, 1.86, 0.02), 0xffffff], [new T.CapsuleGeometry(0.12, 0.2, 4, 8).translate(s * 0.2, 0.25, 0), 0xffffff]]), [new T.TubeGeometry(new T.CatmullRomCurve3(q), 12, 0.06, 6), 0xffffff]]); };

export const EFFECTS = {
  // ═════ 일반 공격: 돌진 (돌진을 시작한 자리에 두고 +Z가 돌진 방향. len = 돌진 거리, dash = 돌진 시간) ═════
  jag_dash: (THREE, opt) => {
    const K = make(THREE, opt, { len: 2.6, dash: 0.2, dir: 1, r: 1.9, life: 1.0, seed: 5 }, JD, AM), { len: D, dash: tf, dir, r } = K.o, R = K.rnd, X = `(1.-pw(1.-clamp(uT/${f3(tf)},0.,1.),2.))`;
    // 1) 박차기: 땅이 별 모양으로 터진다
    stage(K, { L: 0.6 }, () => {
      floor(K, 1.15, 1.15, `float n=texture2D(tN,q*.6+.2).r,m=texture2D(tN,q*1.5).a;float sec=6.28318/9.,id=floor(a/sec+.5),da=abs(a-id*sec+(n-.5)*.6*r);float sp=(1.-smoothstep(.0,.13*(1.-r)+.015,da*r))*step(r,.55+.42*hh(id+2.));float g=step(r,ez(uP*8.)),ht=pw(1.-uP,2.);col=mix(vec3(.012,.008,.02),c1*1.3*ht+c2*.8*ht,sp);al=max((1.-smoothstep(.2,.75,r+(n-.5)*.5))*.7,sp)*g*(1.-smoothstep(.55,1.,uP));oc=.95;`);
      ring(K, 1.35, { life: 0.36, h: 0.5, w: 0.7, seg: 44 });
      ribbon(K, many(K.n(11, 6), (i) => [i, i / K.n(11, 6), R(), i % 3 === 0 ? 1 : 0]).flat(), 6, `vec3 P(float u,vec4 A,float st){float a=3.14159+(A.y-.5)*3.6,x=ez(uP*2.4),d=mix(.12+smoothstep(.2,.6,uP)*.7,.3+x*(.75+.45*A.z),u);return vec3(sin(a)*d,.08+u*(.35+.8*A.z)*x,cos(a)*d);}`, `.10*(1.-u)*(1.-smoothstep(.15,.5,uP))`, { frag: `float c=1.-smoothstep(.05,.6,y),e=1.-smoothstep(.55,1.,y);put(a1*1.15+a2*c*.7,e,.6);` });
      bills(K, many(K.n(16, 8), () => { const a = Math.PI * (1.05 + 0.9 * R()); return { k: 'smoke', p: [(R() - 0.5) * 0.5, 0.15, 0], d: pol(a, 0.8 + 0.8 * R(), 0.35 * R()), s: [0.2, 0.55], l: 0.42 + 0.16 * R() }; }), { smoke: [0.20, 0.17, 0.25] });
      debris(K, rockGeo(THREE), fling(K, K.n(9, 5), 1.3, { v: 4.5, s: 0.09, life: 0.6, hot: 0.7 }), { base: [0.13, 0.11, 0.15], y: 0.1, g: 17 });
    });
    // 2) 돌진: 두꺼운 그림자 불길 + 잔상
    solo(K, 0.62, () => {
      for (const v of [0, 1]) K.add(grid(THREE, K.n(12, 8), K.n(26, 14)), K.mat(`varying vec2 q;void main(){q=vec2(position.x*2.-1.,position.y);float h=${X}*${f3(D)},tl=h*smoothstep(.22,.95,uP)*.92;float z=mix(h+.35,tl-.35,q.y);float w=${v ? '.62' : '.80'}*pw(sin(3.14159*pw(q.y*.96+.03,.42)),.8)*(1.-.35*uP);gl_Position=projectionMatrix*modelViewMatrix*vec4(${v ? 'q.x*w*.25,.85+q.x*w*1.15' : 'q.x*w,.30+.22*(1.-q.x*q.x)'},z,1.);}`, `varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*.35+.3,q.y*.9-uT*2.6)).a,m=texture2D(tN,vec2(q.x*.8,q.y*1.7-uT*4.)).r;float x=abs(q.x);float ed=.96-.55*q.y*(.35+n)-.25*(m-.5);float bd=1.-smoothstep(ed-.12,ed,x);float rim=exp(-pw((x-ed+.10)*8.,2.));float st=smoothstep(.5,.75,n*.6+m*.45);float f=(1.-smoothstep(.45,1.,uP))*smoothstep(0.,.05,q.y)*(1.-smoothstep(.75,1.,q.y+(m-.5)*.3));vec3 col=${VC(K, [0.016, 0.005, 0.035])}+c1*(rim*1.25+st*.65*(1.-q.y*.5))+c2*(rim*rim*.9*(1.-q.y)+exp(-q.y*12.)*.9);put(col,max(bd*.90,rim*.9)*f,.93);}`), null, 4 + v);
      const cat = toy(K, catGeo(THREE), { iA: many(3, (i) => [(i + 0.2) / 3, i, R(), R()]).flat() }, `float at=1.-sqrt(1.-A.x);c=vec3(0.,.02,A.x*${f3(D)});s=step(at*${f3(tf)},t)*(1.03+.12*max(t-at*${f3(tf)},0.));R=rotAx(vec3(1.,0.,0.),.38);`, { gl: 40, sp: 0, glow: 0.4, order: 5, fs: `float at=(1.-sqrt(1.-vA.x))*${f3(tf)},g=clamp((uT-at)/.36,0.,1.),n=texture2D(tN,vO.xy*.8+vA.zw).a;float cut=g*1.15-.1;if(n*.7+vO.y*.18<cut)discard;float ri=pw(1.-abs(dot(normalize(vN),normalize(vV))),4.);float sk=smoothstep(.55,.72,texture2D(tN,vec2(vO.x*.7+vA.z,vO.y*.35-uT*1.5)).a);b=${VC(K, [0.010, 0.004, 0.022])}+c1*(ri*1.1+sk*.10)*(1.-g*.5)+(c1*1.2+c2*.9)*(1.-smoothstep(cut,cut+.12,n*.7+vO.y*.18))*step(.02,g);` }); void cat;
      bills(K, many(K.n(26, 13), () => { const z = R(); return { k: 'spark', p: [(R() - 0.5) * 0.9, 0.2 + 0.9 * R(), z * D], d: [(R() - 0.5) * 1.1, 0.5 * R(), -0.5 - 0.6 * R()], s: 0.036, t: z * tf, l: 0.26 + 0.22 * R(), b: R() < 0.35 }; }), { g: 2 });
    });
    // 3) 도착한 자리에 남는 거대한 발톱 상처
    stage(K, { z: D, t0: 0.09, L: 0.9 }, () => floor(K, r * 1.06, r * 1.06, `float n=texture2D(tN,q*.9+.3).a,m=texture2D(tN,q*2.1).r,n2=texture2D(tN,q*.45).r;float u=-a*${f3(dir)}/2.75+.5;float g=0.,gl=0.,ck=0.;for(int i=0;i<3;i++){float f=float(i),R_=(1.-f*.235)*.86,u_=u-(f*.235)*.08;float hd=1.-pw(1.-clamp(uT/.16-f*.05,0.,1.),2.4);float tp=pw(max(sin(3.14159*clamp(u_*1.06-.03,0.,1.)),0.),.6);float d=abs(r-R_+(m-.5)*.022+(n-.5)*.03);float on=step(u_,hd)*step(0.,u_)*step(u_,1.);g=max(g,(1.-smoothstep(.030*tp,.030*tp+.012,d))*on*step(.02,tp));gl=max(gl,exp(-d*17.)*on*tp);ck=max(ck,(1.-smoothstep(.0,.045,abs(n2+m*.25-.62)))*exp(-d*11.)*on*tp);}float ht=pw(1.-uP,1.6);col=mix(vec3(.010,.007,.018),c1*(1.8*ht+.22)+c2*(1.7*ht*ht)+vec3(1.6)*pw(ht,4.),smoothstep(.25,.8,g)*(.55+.6*n));col+=c1*(gl*.75+ck*1.1)*ht;al=max(max(g,gl*.62),ck*.8)*(1.-smoothstep(.62,1.,uP+(m-.5)*.25));oc=.93;`, { y: 0.035, order: 2 }));
    return fin(K, [{ t: 0, kind: 'move', len: D, time: tf }]);
  },
  // 할퀴기 (돌진하는 재규어 몸을 따라다님, +Z가 앞). dir = 1 | -1 번갈아. r = 닿는 거리
  jag_claw: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.9, dir: 1, delay: 0.06, life: 0.66, seed: 7 }, JD, AM), { r, dir, delay } = K.o, R = K.rnd;
    stage(K, { t0: delay, L: 0.58 }, () => {
      sweep(K, { r, dir });
      // 칼날이 가른 공기: 바깥으로 튀는 부채꼴 파동
      K.add(grid(THREE, K.n(40, 22), 4), K.mat(`varying vec2 q;void main(){q=position.xy;float a=(q.x-.5)*2.9,g=ez(uP*1.7),R=${f3(r)}*(.92+.34*g)-q.y*${f3(r * 0.30)}*(1.-g*.6);gl_Position=projectionMatrix*modelViewMatrix*vec4(-sin(a)*R,.35+.30*(1.-q.y),cos(a)*R,1.);}`, `varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*2.2,q.y*.5-uT*1.5)).a;float e=exp(-q.y*7.);put(c1*(.7+n*.6)+c2*e*.5,(e*.7+smoothstep(.5,.75,n)*.4*(1.-q.y))*smoothstep(0.,.15,q.x)*smoothstep(1.,.85,q.x)*pw(1.-uP,1.4)*smoothstep(.06,.16,uP),.4);}`), null, 9);
      bills(K, [...many(K.n(30, 14), (i) => { const u = i / 30, a = (u - 0.5) * 2.6 * dir, q = r * (0.55 + 0.45 * R()); return { k: 'spark', p: [-Math.sin(a) * q, 1.15 - 0.5 * u, Math.cos(a) * q], d: [-Math.sin(a) * 0.6 - Math.cos(a) * 0.9 * dir, 0.6 * R(), Math.cos(a) * 0.6 - Math.sin(a) * 0.9 * dir], s: 0.042, t: 0.15 * u, l: 0.22 + 0.2 * R(), b: R() < 0.4 }; }), { k: 'star', p: [-Math.sin(1.25 * dir) * r * 0.9, 0.7, Math.cos(1.25 * dir) * r * 0.9], s: [0.4, 1.0], t: 0.13, l: 0.16 }], { g: 4 });
    });
    return fin(K, [{ t: delay + 0.06, kind: 'damage', r }]);
  },
  // 맞은 상대: 몸을 가르는 발톱 자국. big = 참격에 맞았을 때
  jag_hit: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.12, big: false, dir: 1, life: 0.62, seed: 9 }, JD, AM), r = K.o.r * (K.o.big ? 1.15 : 1), R = K.rnd, d = K.o.dir;
    solo(K, 0.62, () => {
      // 충격 순간의 바늘 햇살
      ribbon(K, many(K.n(16, 9), (i) => [i, (i + 0.5 * R()) / K.n(16, 9), R(), i % 3 === 0 ? 1 : 0]).flat(), 4, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283,x=ez(uP*4.5),k=mix(.30+x*.25,.55+x*(.55+.6*A.z),u)*${f3(r)};return ${FACE}*vec3(cos(a)*k,sin(a)*k,.35)+vec3(0.,1.,0.);}`, `${f3(r * 0.085)}*(1.-u)*(1.-smoothstep(.12,.42,uP))`, { order: 11, frag: `float c=1.-smoothstep(.05,.55,y),e=1.-smoothstep(.55,1.,y);put(a1*1.1+a2*c*.8,e,.6);` });
      // 몸을 찢는 굵은 발톱 자국 셋: 하얗게 → 보라 → 검은 상처
      ribbon(K, [0, 0, 0.2, 0, 1, 0.5, 0.6, 0, 2, 1, 0.4, 0], 16, `vec3 P(float u,vec4 A,float st){float o=(A.y-.5)*1.05,t_=(u-.5)*2.;vec2 p=vec2(o*.80+t_*.50,t_*-.92+o*.42+.16*t_*t_)*${f3(r)}*(1.+.08*uP);return ${FACE}*vec3(p.x*${f3(d)},p.y,.60)+vec3(0.,1.,0.);}`, `${f3(r * 0.155)}*pw(sin(3.14159*pw(u,.8)),.8)*(1.-.25*abs(A.y-.5))*(1.-smoothstep(.55,1.,uP))`, { order: 15, frag: `float hd=ez(uP*5.)*1.2-floor(vI+.5)*.07;if(q.x>hd)discard;float n=texture2D(tN,vec2(q.x*1.3+vI*.3,q.y*.35)).a;float e=1.-smoothstep(.72,1.,y+(n-.5)*.35);float in_=1.-smoothstep(.10,.55,y+(n-.5)*.25),cool=smoothstep(.10,.30,uP);vec3 hot=mix(c2*1.1+vec3(2.6,2.3,2.8)*exp(-y*y*7.)*1.6,c1*1.35,smoothstep(.30,.85,y)),cl=mix(c1*1.35+c2*.5*(1.-cool),vec3(.008,.004,.016),in_);put(mix(hot,cl,cool),e,.95);` });
      bills(K, [{ k: 'star', p: [0, 1, 0], s: [0.6, 1.7 * r], l: 0.17 }, { k: 'glow', p: [0, 1, 0], s: [0.6, 1.2 * r], l: 0.28 }, ...many(K.n(28, 13), () => ({ k: 'spark', p: [0, 1, 0], d: pol(R() * 6.283, r * (0.5 + 0.8 * R()), 1.1 * (R() - 0.2)), s: 0.042, l: 0.24 + 0.24 * R(), b: R() < 0.4 })), ...many(K.n(8, 4), (i) => ({ k: 'smoke', p: [0, 0.9, 0], d: pol(i * 0.8, r * 0.6, 0.3 * R()), s: [0.2, 0.45], t: 0.04, l: 0.4 }))], { g: 5, smoke: SM });
      debris(K, shard(THREE), fling(K, K.n(12, 6), r * 1.2, { v: 4.5, s: 0.15, life: 0.6, hot: 1 }), { base: [0.026, 0.02, 0.036], y: 0.9, g: 15, gloss: 60, spec: 1.4 });
      ring(K, r * 1.05, { life: 0.36, h: 0.35, w: 0.6, seg: 44 });
    });
    return fin(K);
  },
  // ═════ 패시브: 데미지 미터 (발밑, 몸을 따라다님). setAmount(0~1), gain() = 방금 쌓였을 때 번쩍 ═════
  jag_meter: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.92, seed: 13 }, JD, AM), { r } = K.o, R = K.rnd, U = { uA: { value: 0 }, uG: { value: -9 } }; let want = 0, now = 0; const N = 12;
    const H = `uniform float uA,uG;`, bind = (m) => { Object.assign(m.material.uniforms, U); return m; };
    solo(K, 1, () => {
      // 장미무늬가 미터만큼 차오르는 바닥 문장
      const fl = bind(addF(floor(K, r * 1.02, r * 1.02, `float aa=fract(a/6.28318+1.),on=smoothstep(uA+.004,uA-.004,aa)*step(.001,uA);float hot=smoothstep(.45,1.,uA);vec3 mc=mix(c1,d1,hot),mh=mix(c2,d2,hot);float gn=exp(-max(uT-uG,0.)*6.)*step(uG,uT),pu=hot*(.5+.5*sin(uT*(5.+uA*9.)));float ro=ROS(q*3.4+7.);float in_=1.-smoothstep(.66,.70,r);float rm=1.-smoothstep(.012,.03,abs(r-.70)),bd=step(.76,r)*step(r,.97);float tick_=smoothstep(.02,.05,abs(fract(aa*12.)-.0)*(1.-0.))*smoothstep(.02,.05,1.-fract(aa*12.));float lit=bd*on*tick_;col=vec3(0.0102,0.0042,0.0162);col=mix(col,mc*(.25+.75*uA+gn+pu*.5)+mh*gn*.4,ro*in_);col=mix(col,mc*(.8+pu*.5+gn)+mh*(.15+gn*.5+pu*.25),lit);col=mix(col,mc*.16,bd*(1.-on)*tick_);col=mix(col,mc+mh*(.2+gn),rm);al=max(.62*(1.-smoothstep(.97,1.,r)),max(ro*in_*.9,max(lit,rm)));oc=.95;`), H + ROSF)); void fl;
      // 테두리에 박힌 흑요석 송곳니 12개. 찬 만큼 달아올라 일어선다
      const t = bind(toy(K, shard(THREE), { iA: many(N, (i) => [(i + 0.5) / N, R(), R(), R()]).flat() }, `float on=smoothstep(A.x-.045,A.x+.02,uA),a=A.x*6.28318;float pu=smoothstep(.95,1.,uA)*sin(t*16.+A.y*9.)*.10;c=vec3(sin(a)*${f3(r * 1.06)},.0,cos(a)*${f3(r * 1.06)});s=.17+.09*on+pu*.3;P.y*=.8+.5*on;R=rotAx(vec3(0.,1.,0.),a)*rotAx(vec3(1.,0.,0.),mix(1.25,.45,on)+pu);`, { gl: 60, sp: 1.6, glow: 0, fs: OBS + `float on=smoothstep(vA.x-.045,vA.x+.02,uA),hot=smoothstep(.45,1.,uA),gn=exp(-max(uT-uG,0.)*6.)*step(uG,uT);vec3 mc=mix(c1,d1,hot);b+=mc*(ri*.35+on*(vein*.9+smoothstep(.3,1.5,vO.y)*.9+gn*.8));` }));
      t.material.vertexShader = H + t.material.vertexShader; t.material.fragmentShader = H + t.material.fragmentShader;
      // 절반을 넘기면 몸에서 기운이 새고, 가득 차면 번개가 튄다
      ribbon(K, many(K.n(7, 4), (i) => [i, i / K.n(7, 4), R(), i % 2]).flat(), 14, `vec3 P(float u,vec4 A,float st){float f=fract(uT*(.7+.5*A.z)+A.y),a=A.y*6.283+u*1.3+uT*1.6;float w=${f3(r * 0.62)}*(1.-.35*u);return vec3(cos(a)*w,.05+(u*.7+f*.8)*1.35,sin(a)*w);}`, `.10*sin(3.14159*u)*smoothstep(.30,.8,uA)*sin(3.14159*fract(uT*(.7+.5*A.z)+A.y))`, { u: U, frag: `float hot=smoothstep(.45,1.,uA),n=texture2D(tN,vec2(q.x*1.6-uT*2.4,y*.4+vI*.2)).a,e=1.-smoothstep(.2,1.,y);put(mix(c1,d1,hot)*(.7+n)+mix(c2,d2,hot)*e*n*.6,e*(.25+.8*n),.5);` });
      ribbon(K, many(K.n(4, 3), (i) => [i, i / K.n(4, 3), R(), 1]).flat(), 12, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+floor(st*.5)*2.1;return vec3(cos(a)*.42,.15+u*1.5,sin(a)*.42)+jit(u,A.x,st,7.)*.34;}`, `.045*smoothstep(.88,1.,uA)`, { u: U });
      for (const m of K.group.children) if (m.material.uniforms.uA && !m.material.fragmentShader.includes('uniform float uA')) m.material.fragmentShader = H + m.material.fragmentShader;
    });
    const e = fin(K, [], true), up = e.update; e.setAmount = (v) => { want = Math.max(0, Math.min(1, v)); }; e.gain = () => { U.uG.value = now; }; e.update = (t, d = 0.016) => { U.uA.value += (want - U.uA.value) * (1 - Math.exp(-12 * d)); return up((now = t), d); }; return e;
  },
  // 맞는 순간: 갑옷이 충격을 빨아들인다 (몸에서). power 0~1 = 미터가 찬 정도
  jag_absorb: (THREE, opt) => {
    const p = (opt && opt.power) || 0, A = mixP(p), K = make(THREE, opt, { r: 1.25, life: 0.4, seed: 17 }, A, AM), r = K.o.r, R = K.rnd;
    solo(K, 0.4, () => {
      armor(K, { al: `pw(1.-uP,1.3)*1.1`, grow: `1.12-.12*ez(uP*2.)` });
      ribbon(K, many(K.n(14, 8), (i) => [i, i / K.n(14, 8), R(), i % 4 === 3 ? 1 : 0]).flat(), 9, `vec3 P(float u,vec4 A,float st){float x=clamp(uT/.24-A.z*.25+u*.4,0.,1.);x*=x;float a=A.y*6.283+x*1.6,d=mix(${f3(r)},.30,x);return vec3(cos(a)*d,mix(.3+A.z*1.7,.8+A.z*.4,x),sin(a)*d);}`, `.075*sin(3.14159*u)*(1.-smoothstep(.45,.75,uP))`, { frag: `float c=exp(-y*y*10.),e=1.-smoothstep(.3,1.,y);put(a1*1.2+a2*c*.6,e*.95,.5);` });
      ring(K, 0.4, { life: 0.3, h: 0.3, w: 0.4, seg: 40, from: r * 2.6 });
    });
    return fin(K);
  },
  // 미터가 가득 찬 순간
  jag_full: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.5, life: 0.7, seed: 19 }, AM, JD), r = K.o.r, R = K.rnd;
    solo(K, 0.7, () => {
      armor(K, { al: `pw(1.-uP,1.2)*1.3`, grow: `1.+.10*ez(uP*2.)` });
      ring(K, r, { life: 0.45, h: 0.5, w: 0.8 }); ring(K, r * 0.8, { t0: 0.08, life: 0.4, h: 0.3, w: 0.5, a: JD });
      ribbon(K, many(K.n(6, 4), (i) => [i, i / K.n(6, 4), R(), i % 2]).flat(), K.n(20, 12), `vec3 P(float u,vec4 A,float st){float x=clamp(ez(uP*1.5)*1.25-u*.5,0.,1.),a=A.y*6.283+x*4.5;return vec3(sin(a)*.72,.05+x*2.1,cos(a)*.72);}`, `.14*sin(3.14159*u)*(1.-uP*.7)`, { frag: `float n=texture2D(tN,vec2(q.x*2.-uT*3.,y*.4)).a,e=1.-smoothstep(.25,1.,y);put(a1*(.8+n*.7)+a2*e*n*.7,e*(.4+.7*n)*(1.-smoothstep(.6,1.,uP)),.55);` });
      bills(K, [{ k: 'star', p: [0, 1.1, 0], s: [0.6, 1.8], l: 0.22 }, ...many(K.n(26, 12), () => ({ k: 'spark', p: pol(R() * 6.283, 0.5, 0.2), d: pol(R() * 6.283, r * 0.5 * R(), 0.9 + 1.2 * R()), s: 0.034, l: 0.35 + 0.3 * R(), b: R() < 0.3 }))], { g: 2 });
    });
    return fin(K);
  },
  // ═════ 궁극기: 충격 방출. power 0~1 = 데미지 미터. r을 안 주면 2.2 + 1.4×power ═════
  jag_ult: (THREE, opt) => {
    const o = opt || {}, p = o.power === undefined ? 1 : Math.max(0, Math.min(1, o.power)), A = mixP(p * 0.95), B = p > 0.5 ? JD : AM;
    const K = make(THREE, { ...o, r: o.r || 2.2 + 1.4 * p }, { life: 1.3, seed: 23 }, A, B), { r } = K.o, R = K.rnd, T0 = 0.2, L = K.o.life - T0, H = 0.7 + 0.75 * p, q = (a) => K.n(Math.round(a * (0.55 + 0.45 * p)), Math.round(a * (0.3 + 0.2 * p)));
    // 0~0.2초: 쌓인 충격이 몸으로 응축된다
    solo(K, T0 + 0.03, () => {
      armor(K, { al: `smoothstep(0.,.5,uP)*1.4`, grow: `1.22-.22*uP` });
      ring(K, 0.3, { life: T0, h: 0.5, w: 0.7, from: r * 2.6 });
      ribbon(K, many(q(26), (i) => [i, i / q(26), R(), i % 4 === 3 ? 1 : 0]).flat(), 9, `vec3 P(float u,vec4 A,float st){float x=clamp(uP*1.25-A.z*.2+u*.35,0.,1.);x*=x*x;float a=A.y*6.283+x*1.9,d=mix(${f3(r * 0.85)},.15,x);return vec3(cos(a)*d,mix(.1+A.z*1.5,1.,x),sin(a)*d);}`, `.085*sin(3.14159*u)`, { frag: `float c=exp(-y*y*10.),e=1.-smoothstep(.3,1.,y);put(a1*1.2+a2*c*.7,e*.95*smoothstep(0.,.2,uP),.5);` });
      floor(K, r, r, `float e=abs(r-(1.-uP));al=(exp(-e*14.)*.7+(1.-r)*.5*uP);col=mix(vec3(0.0085,0.0028,0.0135),c1*1.2,exp(-e*16.));oc=.9;`);
    });
    stage(K, { t0: T0, L }, () => {
      // 바닥: 갈라지며 번지는 재규어 장미무늬
      addF(floor(K, r * 1.02, r * 1.02, `float n=texture2D(tN,q*.6+.2).r,m=texture2D(tN,q*1.3).a,g=ez(uP*6.);if(r>g)discard;float sec=6.28318/9.,id=floor(a/sec+.5),da=abs(a-id*sec+(n-.5)*.7*r+(m-.5)*.10);float wd=.045*(1.-r)+.010,re=step(r,.70+.28*hh(id+3.));float cr=(1.-smoothstep(wd,wd+.014,da*r))*re;float gl=exp(-max(da*r-wd,0.)*14.)*re;float ro=ROS(q*${f3(r * 1.35)}+11.)*smoothstep(.10,.2,r)*(1.-smoothstep(.86,.97,r+(n-.5)*.2));float ht=pw(1.-uP,1.5),wv=exp(-pw((r-ez(uP*3.2)*1.05)*7.,2.));float dk=(1.-smoothstep(.72,1.,r+(n-.5)*.35))*.88;float er=smoothstep(.45,1.,uP)*1.2;float kp=smoothstep(er-.1,er+.1,m*.6+n*.4+.22*(1.-r));col=vec3(0.0102,0.0042,0.0175)*(1.+n);col=mix(col,c1*(.25+ht*1.1+wv*.8)+c2*(wv*.5+ht*.25),ro);col=mix(col,c1*1.3*ht+c2*(.2+.9*ht)*ht,cr)+c1*gl*ht*.3;al=max(dk,max(ro,cr)*.96)*kp;oc=.97;`, { y: 0.03 }), ROSF);
      // 땅을 뚫고 솟는 흑요석 송곳니: 안에서 밖으로 세 줄
      const rows = p > 0.55 ? 3 : 2, fangs = []; for (let k = 0; k < rows; k++) { const c = K.n(9 + k * 6, 6 + k * 3), d = [0.34, 0.60, 0.84][k + (3 - rows) * (k > 0 ? 0 : 0)]; for (let i = 0; i < c; i++) fangs.push((i + 0.5 * (k % 2) + 0.3 * (R() - 0.5)) / c, d + 0.06 * (R() - 0.5), R(), k / 3); }
      toy(K, shard(THREE), { iA: fangs }, `float a=A.x*6.28318,x=clamp((t-.01-A.w*.16)/.12,0.,1.),up=1.-pw(1.-x,3.);up+=.16*sin(3.14159*x);float dn=smoothstep(.62,.98,k+A.z*.10);float z=${f3(0.36 * H)}*(.75+.65*A.z)*(1.25-.45*A.w);float d=A.y*${f3(r)};s=1.;P*=vec3(z*1.05,z*1.2*(1.+.6*A.z),z*1.05);c=vec3(sin(a)*d,-1.9*z*(1.-up)-2.*z*dn,cos(a)*d);R=rotAx(vec3(0.,1.,0.),a)*rotAx(vec3(1.,0.,0.),.30+.45*A.z*A.w+.12)*rotAx(vec3(0.,1.,0.),A.z*6.);`, { gl: 70, sp: 1.9, glow: 0, fs: OBS + `float ht=pw(1.-uP,1.5);b+=c1*(ri*.16+vein*(.06+.75*ht)*smoothstep(1.4,.3,vO.y)+exp(-vO.y*5.)*1.1*ht+smoothstep(1.25,1.5,vO.y)*.5*ht);` });
      // 세 방향으로 후려치는 거대한 발톱
    });
    for (let k = 0; k < 3; k++) solo(K, 0.46, () => claws(K, { r: r * 1.0, n: 3, span: 1.75, dir: 1, y0: 0.9 + 0.7 * p, y1: 0.25, w: r * 0.055, gap: 0.15, sp: 2.8, spi: 0.55 }), T0 + 0.02 + k * 0.03, k * 2.094 + 0.5);
    stage(K, { t0: T0, L: 0.5 }, () => {
      ring(K, r * 1.04, { life: 0.42, h: 0.6 + 0.5 * p, w: 1.2, seg: 72 }); ring(K, r * 0.9, { t0: 0.07, life: 0.38, h: 0.4, w: 0.8, a: B });
      K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;float g=ez(uP*1.5);vec3 p=vec3(position.x,max(position.y,0.)*.72,position.z)*${f3(r)}*(.12+.88*g);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){if(vO.y<0.)discard;float f=pw(1.-abs(dot(normalize(vN),normalize(vV))),2.3),n=texture2D(tN,vec2(atan(vO.x,vO.z)*.955,vO.y*.7-uT*2.)).a;put(c1*(.6+n)+c2*f*.6,(f*.9+smoothstep(.58,.8,n)*.22+exp(-vO.y*9.)*.5)*pw(1.-uP,1.4),.35);}`, { side: THREE.FrontSide }), null, 13);
      // 하늘로 치솟는 기둥
      ribbon(K, many(q(16), (i) => [i, i / q(16), R(), i % 3 === 2 ? 1 : 0]).flat(), K.n(14, 9), `vec3 P(float u,vec4 A,float st){float x=ez(uP*2.2),a=A.y*6.283+u*1.1+uT*3.,w=.16+.42*A.z*(1.+u*.5);return vec3(cos(a)*w,u*${f3(1.7 + 2.2 * p)}*x*(.6+.4*A.z),sin(a)*w);}`, `.15*(1.-u)*(1.-uP)`, { frag: `float n=texture2D(tN,vec2(q.x*1.2-uT*4.,y*.4+vI*.2)).a,e=1.-smoothstep(.15,1.,y);put(a1*(.7+.7*n)+a2*e*n*.8,e*(.35+.8*n),.45);` });
    });
    stage(K, { t0: T0, L: 0.9 }, () => {
      const X = boom(K, r * 0.72, 0.9, { n: Math.round(8 + 10 * p), core: Math.round(5 + 7 * p), sparks: Math.round(22 + 26 * p), b: 0.2, hi: 1 + 0.5 * p }); for (let i = 0; i < q(20); i++) { const a = R() * 6.283; X.push({ k: 'smoke', p: pol(a, r * 0.6, 0.12), d: pol(a, r * 0.38, 0.3 * R()), s: [0.2, 0.55], l: 0.6 + 0.3 * R() }); } bills(K, X, { g: 6, smoke: SM });
      debris(K, shard(THREE), fling(K, q(26), r * 1.05, { v: 6 + 3 * p, s: 0.15, life: 0.9, hot: 1 }), { base: [0.026, 0.02, 0.036], y: 0.5, g: 17, gloss: 60, spec: 1.5 });
    });
    return fin(K, [{ t: T0, kind: 'damage', r }, { t: T0 + 0.15, kind: 'heal' }]);
  },
  // 미터만큼 회복 (몸을 따라다님). jag_ult와 동시에 부르면 0.35초부터 빨려든다
  jag_heal: (THREE, opt) => {
    const p = opt && opt.power !== undefined ? Math.max(0, Math.min(1, opt.power)) : 1, K = make(THREE, opt, { r: 1.7 + 0.8 * p, delay: 0.35, life: 1.35, seed: 29 }, GREEN, JD), { r, delay } = K.o, R = K.rnd, n = K.n(Math.round(6 + 10 * p), Math.round(4 + 4 * p));
    stage(K, { t0: delay, L: 1 }, () => {
      ribbon(K, many(n, (i) => [i, i / n, R(), i % 3 === 2 ? 1 : 0]).flat(), K.n(20, 12), `vec3 P(float u,vec4 A,float st){float x=clamp(uP*1.7-A.z*.35-u*.28,0.,1.);x=x*x*(3.-2.*x);float a=A.y*6.283+x*3.2,d=mix(${f3(r)},.12,x);return vec3(cos(a)*d,.15+sin(3.14159*x)*(.6+.8*A.z)+x*.85,sin(a)*d);}`, `.13*sin(3.14159*pw(u+.02,.7))*(1.-smoothstep(.6,.85,uP))*smoothstep(0.,.05,uP)`, { frag: `float nn=texture2D(tN,vec2(q.x*2.-uT*3.,y*.4)).a,c=exp(-y*y*12.),e=1.-smoothstep(.3,1.,y);put(a1*(.8+nn*.6)+a2*c*.7,e*(.45+.65*nn),.5);` });
    });
    stage(K, { t0: delay + 0.3, L: 0.7 }, () => {
      armor(K, { al: `smoothstep(0.,.15,uP)*pw(1.-uP,1.3)*1.1`, grow: `1.02` }); ring(K, 1.0 + 0.4 * p, { life: 0.5, h: 0.25, w: 0.5, seg: 40 });
      drift(K, plusGeo(THREE), K.n(Math.round(4 + 5 * p), 3), `float k=clamp(t/uL*1.3-A.x*.3,0.,1.);gS=smoothstep(0.,.16,k)*(1.-smoothstep(.7,1.,k));float g=A.y*6.283+k;return vec3(cos(g)*.62,.5+k*1.7,sin(g)*.62);`, 0.15, 'vec3(.18,.80,.22)', GREEN, 1);
      bills(K, many(K.n(18, 9), () => ({ k: 'spark', p: pol(R() * 6.283, 0.55, 0.1), d: [0, 1.3 + 0.8 * R(), 0], s: 0.03, t: 0.2 * R(), l: 0.45 })), { g: 0 });
    });
    return fin(K, [{ t: delay + 0.35, kind: 'heal' }]);
  },
  // ═════ 1가젯: 은신 ═════
  jag_stealth_in: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.1, life: 0.6, seed: 31 }, JD, AM), r = K.o.r, R = K.rnd;
    solo(K, 0.6, () => {
      armor(K, { al: `1.-uP*.3`, cut: `-.4+uP*1.9`, col: `mix(c1*.7,c2,ro*.3)`, grow: `1.03` });
      ribbon(K, many(K.n(9, 5), (i) => [i, i / K.n(9, 5), R(), 0]).flat(), K.n(18, 11), `vec3 P(float u,vec4 A,float st){float x=ez(uP*1.5),a=A.y*6.283+u*2.2+x*2.4,w=${f3(r)}*(.42+.35*x*A.z);return vec3(cos(a)*w,.1+A.z*1.4*(1.-x*.5)+u*.35,sin(a)*w);}`, `.24*sin(3.14159*u)*(1.-uP*.5)`, { frag: `float n=texture2D(tN,vec2(q.x*1.2-uT*1.3,y*.4+vI*.2)).a,n2=texture2D(tN,vec2(q.x*2.4,y*.6-uT)).r,e=1.-smoothstep(.1,1.,y+(n2-.5)*.8);float ed=(1.-smoothstep(.0,.12,abs(e-.35)));put(vec3(0.0136,0.0056,0.0216)+c1*ed*.45*n,e*(.6+.5*n)*(1.-smoothstep(.45,1.,uP)),.95);` });
      bills(K, [...many(K.n(18, 9), (i) => ({ k: 'smoke', p: pol(i * 2.4, 0.25, 0.3 + 1.2 * R()), d: pol(i * 2.4, r * (0.3 + 0.4 * R()), 0.2), s: [0.25, 0.55], l: 0.4 + 0.2 * R() })), ...many(K.n(16, 8), () => ({ k: 'spark', p: pol(R() * 6.283, 0.4, 0.4 + R()), d: pol(R() * 6.283, r * 0.7 * R(), 0.6 * R()), s: 0.026, l: 0.3 + 0.25 * R() }))], { smoke: SM, g: 0 });
    });
    return fin(K);
  },
  // 은신 중 (나와 우리 팀에게만 보여주기). life = 은신 시간, 바닥 고리가 남은 시간
  jag_stealth: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.85, life: 3, seed: 37 }, JD, AM), { r, life: L } = K.o, R = K.rnd, O = `smoothstep(0.,.3,uT)*(1.-smoothstep(uL-.25,uL,uT))`;
    solo(K, L, () => {
      armor(K, { al: `(.16+.10*sin(uT*3.))*${O}`, grow: `1.0+.015*sin(uT*4.)` });
      addF(floor(K, r * 1.05, r * 1.05, `float aa=fract(a/6.28318+1.),on=step(aa,1.-uP);float ro=ROS(q*3.2+vec2(3.,uT*.15))*(1.-smoothstep(.5,.75,r));float rm=1.-smoothstep(.014,.032,abs(r-.88)),bl=uP>.75?.6+.4*sin(uT*18.):1.;float n=texture2D(tN,q*.5+uT*.05).a;col=mix(vec3(0.0110,0.0042,0.0175),c1*.45,ro);col=mix(col,mix(c1*.18,c1*1.1+c2*.2,on),rm);al=max(.45*(1.-smoothstep(.4,.95,r+(n-.5)*.4)),max(ro*.5,rm*bl))*${O};oc=.9;`), ROSF);
      bills(K, many(K.n(9, 5), (i) => ({ k: 'smoke', p: pol(i * 2.4, r * 0.55, 0.12), d: pol(i * 2.4 + 0.8, 0.3, 0.35), s: [0.2, 0.42], t: R(), l: 1.1 })), { loop: 1, g: 0, smoke: SM });
    });
    return fin(K);
  },
  jag_stealth_out: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.1, life: 0.45, seed: 41 }, JD, AM), r = K.o.r, R = K.rnd;
    solo(K, 0.45, () => { armor(K, { al: `pw(1.-uP,1.2)*1.2`, cut: `.95-ez(uP*2.)*1.4` }); ring(K, r, { life: 0.36, h: 0.35, w: 0.6, seg: 40 });
      bills(K, [{ k: 'star', p: [0, 1.1, 0], s: [0.4, 1.3], l: 0.18 }, ...many(K.n(12, 6), (i) => ({ k: 'smoke', p: pol(i * 2.4, 0.3, 0.3 + R()), d: pol(i * 2.4, r * 0.6, 0.2), s: [0.2, 0.42], l: 0.35 })), ...many(K.n(16, 8), () => ({ k: 'spark', p: [0, 1, 0], d: pol(R() * 6.283, r * (0.5 + 0.5 * R()), 0.7 * R()), s: 0.03, l: 0.3 }))], { smoke: SM, g: 3 }); });
    return fin(K);
  },
  // ═════ 2가젯: 질주 (몸을 따라다니고 같은 방향으로 회전). life = 지속 시간 ═════
  jag_rush: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.95, life: 4, seed: 43 }, JD, AM), { r, life: L } = K.o, R = K.rnd, O = `smoothstep(0.,.25,uT)*(1.-smoothstep(uL-.25,uL,uT))`;
    solo(K, L, () => {
      // 양손에 돋은 흑요석 발톱 날
      toy(K, shard(THREE), { iA: many(8, (i) => [i < 4 ? -1 : 1, (i % 4) / 3, R(), R()]).flat() }, `float g=${O},f=A.y-.5;c=vec3(A.x*(.60+f*.26),.86+.05*sin(t*7.+A.x)-abs(f)*.06,.30-.08*abs(f));s=.34*g*(1.-.25*abs(f));P*=vec3(.55,1.15,.5);R=rotAx(vec3(0.,1.,0.),A.x*-.10+f*.55*A.x)*rotAx(vec3(1.,0.,0.),1.42)*rotAx(vec3(0.,1.,0.),A.x>0.?0.:3.14159);`, { gl: 70, sp: 1.9, glow: 0, fs: OBS + `b+=c1*(ri*.6+vein*.5+smoothstep(.5,1.5,vO.y)*(1.1+.4*sin(uT*14.)));` });
      // 몸 뒤로 흐르는 바람과 그림자
      ribbon(K, many(K.n(14, 8), (i) => [i, i / K.n(14, 8), R(), i % 5 === 4 ? 1 : 0]).flat(), 12, `vec3 P(float u,vec4 A,float st){float f=fract(uT*(1.5+.8*A.z)+A.x*.37),a=A.y*6.283,w=.36+.26*A.z;return vec3(cos(a)*w,max(.88+sin(a)*w*1.7,.06),.55-f*1.3-u*(.5+.8*A.z));}`, `(.03+.07*A.z)*sin(3.14159*u)*sin(3.14159*fract(uT*(1.5+.8*A.z)+A.x*.37))*${O}`, { frag: `float g=step(.45,hh(floor(vI+.5)+4.)),n=texture2D(tN,vec2(q.x*1.5+uT*3.,y*.4+vI*.3)).a,e=1.-smoothstep(.25,1.,y);put(mix(vec3(0.0170,0.0070,0.0270),a1*(.9+.5*n)+a2*e*.4,g),e*(.5+.5*n),mix(.9,.5,g));` });
      bills(K, [...many(K.n(12, 6), (i) => ({ k: 'flame', p: [(i % 2 ? 1 : -1) * 0.2, 0.12, 0], d: [(R() - 0.5) * 0.3, 0.12, -0.8 - 0.4 * R()], s: [0.2, 0.1], t: R(), l: 0.24 + 0.1 * R() })), ...many(K.n(12, 6), () => ({ k: 'spark', p: [(R() - 0.5) * 0.7, 0.1, 0], d: [(R() - 0.5) * 0.5, 0.5 * R(), -1.2], s: 0.026, t: R(), l: 0.4, b: R() < 0.2 }))], { loop: 1, g: 1 });
      addF(floor(K, r * 1.2, r * 1.2, `float aa=fract(a/6.28318+1.),on=step(aa,1.-uP);float ro=ROS(q*3.2+vec2(3.,-uT*1.6))*(1.-smoothstep(.55,.72,r));float bl=uP>.8?.6+.4*sin(uT*18.):1.;float w=abs(fract(a*12./6.28318+uT*.5)-.5)*2.,bd=step(.76,r)*(1.-smoothstep(.70,.82,w+(r-.76)*3.6));float rm=1.-smoothstep(.012,.028,abs(r-.755));col=mix(vec3(0.0110,0.0042,0.0175),c1*.55,ro);col=mix(col,mix(c1*.18,c1*1.15+c2*.25,on),max(bd,rm));al=max(.5*(1.-smoothstep(.6,.8,r)),max(ro*.6,max(bd,rm)*bl))*${O};oc=.93;`), ROSF);
    });
    stage(K, { L: 0.45 }, () => { ring(K, r * 1.7, { life: 0.4, h: 0.4, w: 0.7 }); bills(K, [{ k: 'star', p: [0, 1, 0], s: [0.5, 1.5], l: 0.2 }], {}); });
    return fin(K);
  },
  // 날아가는 참격 [반복, +Z가 진행 방향]
  jag_slash: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.15, seed: 47 }, JD, AM), r = K.o.r, R = K.rnd;
    solo(K, 1, () => {
      // 겹쳐 날아가는 거대한 초승달 셋
      for (const sh of [0, 1]) K.add(grid(THREE, K.n(44, 24), K.n(7, 5)), K.mat(`attribute vec4 iA;varying vec2 q;varying float vI;void main(){q=position.xy;vI=iA.x;float g=min(1.,uT*9.),a=(q.x-.5)*iA.y*g,tp=pw(sin(3.14159*q.x),.8),R=${f3(r)}*iA.z-q.y*${f3(r * 0.31)}*tp;float y=.80-iA.x*.13+(q.x-.5)*.55+${sh ? '-.15*tp*(.4+q.y)' : '.12*sin(3.14159*q.y)*tp'};gl_Position=projectionMatrix*modelViewMatrix*vec4(-sin(a)*R,y,cos(a)*R*.80-.32-iA.x*.33+.02*sin(uT*34.+iA.x*2.),1.);}`, `varying vec2 q;varying float vI;void main(){float v=q.y,n1=texture2D(tN,vec2(q.x*.9+vI*.3,v*.5-uT*2.4)).a,n2=texture2D(tN,vec2(q.x*2.2,v*.8-uT*3.2+vI*.4)).r;float st=smoothstep(.45,.75,n1*.6+n2*.45),e=exp(-v*8.);float k=1.-smoothstep(.82,1.02,v+(n2-.5)*.4);${sh ? 'put(c0*.5+c1*st*.25,k*.65,.8);' : `vec3 col=mix(c1*(.28+.95*st*st),${VC(K, [0.02, 0.006, 0.05])}+c1*st*.4,smoothstep(.44,.66,v+(n1-.5)*.18));put(col+c1*e*.55+c2*(e*.45+st*st*(1.-v)*.3)+vec3(2.2,1.9,2.4)*(1.-smoothstep(.17,.36,v+(n2-.5)*.14))*2.,k*(.94+e),.92);`}}`), { iA: [0, 2.7, 0.96, 0, 1, 2.35, 0.84, 0, 2, 2.0, 0.72, 0] }, 12 - sh);
      ribbon(K, many(K.n(12, 7), (i) => [i, (i + 0.5) / K.n(12, 7), R(), i % 4 === 3 ? 1 : 0]).flat(), 9, `vec3 P(float u,vec4 A,float st){float x=(A.y-.5)*2.;return vec3(x*${f3(r * 0.85)},.75-x*.25+.1*sin(uT*20.+A.x),-.45+(1.-x*x)*.1-u*(.8+1.1*A.z)*min(1.,uT*7.));}`, `(.04+.09*A.z)*(1.-u)`, { frag: `float n=texture2D(tN,vec2(q.x*1.4-uT*4.,vI*.3)).a,e=1.-smoothstep(.2,1.,y);put(a1*(.7+n*.6)+a2*e*.35,e*(.35+.7*n)*(1.-q.x),.45);` });
      bills(K, many(K.n(18, 9), () => ({ k: 'spark', p: [(R() - 0.5) * 1.7 * r, 0.75, 0], d: [(R() - 0.5) * 0.6, 0.5 * (R() - 0.3), -1.5 * R() - 0.3], s: 0.036, t: R(), l: 0.26, b: R() < 0.35 })), { loop: 1, g: 2 });
      floor(K, r * 1.05, r * 0.95, `col=mix(vec3(.010,.005,.02),c1*.9,exp(-pw((r-.7)*6.,2.))*step(0.,q.y));al=(1.-smoothstep(.3,1.,r))*.5;oc=.7;`);
    });
    return fin(K, [], true);
  },
};
// 다른 이펙트 파일(cyborg_vfx3d.js)도 같이 쓰는 도구
export const TOOLS = { C, make, stage, fin, bills, boom, ring, floor, debris, fling, rockGeo, ribbon, plasma, toy, parts, rod, rbox, many, f3, pol, pop, addF, SCORCH };
