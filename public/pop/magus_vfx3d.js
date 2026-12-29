// MAGUS 스킬 이펙트 (three.js 0.170). 다른 *_vfx3d.js와 쓰는 방법이 같습니다. 이 파일 하나만 있으면 됩니다.
// const fx = EFFECTS.이름(THREE, { ... }); scene.add(fx.object);  매 프레임 if (!fx.update(t, dt)) fx.dispose();
// 1 = 바닥 한 칸, 앞 = +Z, 원점 = 발밑. [반복]은 끝낼 때 dispose(). 공통 옵션: enemy(상대 팀 색), low(가벼운 버전)
// 게임 로딩 때 preload(THREE)를 한 번 불러 주세요. 마법진 문양을 미리 그려서 첫 사용 때 끊기지 않습니다.
//
//   mgs_palm    { len:4.2, tier:1|3 }   평타. tier:3 = 세 번째 공격(마법진 세 겹). fx.hits[0].t(0.15초)에 앞쪽 직선 피해. 관통
//   mgs_hit     { big:false }           맞은 상대
//   mgs_ult     { r:3.1 }               궁극기. 겨눈 자리에 두기. 0.5초부터 끌어당기고 1.9초에 폭발 (fx.hits: pull, damage)
//   mgs_gate    { r:1.15, life:4.5 }    1가젯 차원문. 문마다 하나씩, 두 개. 문은 +Z를 바라봄. 0.45초부터 지나갈 수 있음
//   mgs_blink                           문을 지나는 순간 (들어가는 쪽, 나오는 쪽)
//   mgs_shield  { r:1.45, life:2.6 }    2가젯 방패. 캐릭터에 붙이고 보는 방향으로 돌리기
//   mgs_absorb  { y:1.3 }               방패가 총알을 삼킨 자리
//   mgs_bolt    { r:1 }                 [반복] 되돌려 쏘는 룬 탄환. 위치와 방향은 게임이 움직임
//   mgs_rune    { r:1.25, delay:1.1 }   1스타파워. 평타 끝자리에 남았다가 delay초 뒤 폭발
//   mgs_orbit   { count:1~3 }           [반복] 2스타파워. 몸 주위를 도는 룬. 개수가 바뀌면 다시 만들기
//   mgs_hand    { r:0.3 }               [반복] 손바닥 앞 마법진. 손에 붙이기. fx.flare(0~1)로 기술을 쓸 때 커지고 밝아짐
//   mgs_guard                           룬 하나가 깨지며 피해를 막는 순간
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

// MAGUS: 금빛 룬 + 푸른 마력 + 보랏빛 우주. [짙은, 중간, 뜨거운]
const GD = [[0.62, 0.17, 0.0], [2.5, 1.12, 0.13], [2.9, 2.35, 1.05]], CY = [[0.0, 0.10, 0.50], [0.04, 0.80, 2.3], [0.75, 2.2, 2.9]], VI = [[0.13, 0.02, 0.42], [0.85, 0.22, 2.2], [1.8, 1.1, 2.8]];
const solo = (K, L, fn, t0 = 0, g = 0) => stage(K, { g, t0, L }, fn);
// ═════ 마법진 문양: 실행할 때 한 번 직접 그린다. R = 바깥 룬 띠, G = 일곱 꼭짓점 별, B = 안쪽 문양 ═════
let _ct = null;
function circTex(THREE) {
  if (_ct) return _ct;
  const N = 1024, h = N / 2, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; }, out = mk(), O = out.getContext('2d'); O.fillStyle = '#000'; O.fillRect(0, 0, N, N); O.globalCompositeOperation = 'lighter';
  let s = 41; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647), TAU = Math.PI * 2, U = h * 0.985;
  const layer = (col, fn) => { const c = mk(), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.strokeStyle = g.fillStyle = col; g.lineCap = g.lineJoin = 'round'; g.translate(h, h); const ring = (r, w) => { g.lineWidth = w * U; g.beginPath(); g.arc(0, 0, r * U, 0, TAU); g.stroke(); }, line = (w, ...p) => { g.lineWidth = w * U; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * U, y * U)); g.stroke(); }, hole = (x, y, r) => { g.fillStyle = '#000'; g.beginPath(); g.arc(x * U, y * U, r * U, 0, TAU); g.fill(); g.fillStyle = col; }, dot = (x, y, r) => { g.beginPath(); g.arc(x * U, y * U, r * U, 0, TAU); g.fill(); }, arc = (x, y, r, a, b, w) => { g.lineWidth = w * U; g.beginPath(); g.arc(x * U, y * U, r * U, a, b); g.stroke(); }; fn({ g, ring, line, hole, dot, arc }); O.drawImage(c, 0, 0); };
  // 지어낸 룬 글자: 기둥 하나에 가지, 고리, 점을 붙인다
  const glyph = (q, x, y, rot, z, w) => { const { g, line, arc, dot } = q; g.save(); g.translate(x * U, y * U); g.rotate(rot); const k = Math.floor(R() * 6), P = (a, b) => [a * z, b * z]; line(w, P(0, k === 2 ? 0 : -1), P(0, 1)); if (k === 0) { line(w, P(0, -1), P(0.62, -0.45), P(0, 0.1)); dot(-0.4 * z, 0.45 * z, w * 0.75); } if (k === 1) { line(w, P(-0.6, -0.55), P(0, 0), P(0.6, -0.55)); line(w, P(-0.4, 1), P(0.4, 1)); } if (k === 2) { arc(0, -0.45 * z, 0.45 * z, 0, TAU, w); line(w, P(-0.55, 0.55), P(0.55, 0.55)); } if (k === 3) { line(w, P(0, -1), P(0.6, -0.7)); line(w, P(0, -0.35), P(0.6, -0.05)); arc(-0.38 * z, 0.62 * z, 0.26 * z, 0, TAU, w * 0.8); } if (k === 4) { arc(0, 0.1 * z, 0.6 * z, 0.2, Math.PI - 0.2, w); dot(0.5 * z, -0.6 * z, w * 0.75); dot(-0.5 * z, -0.6 * z, w * 0.75); } if (k === 5) { line(w, P(-0.6, -0.75), P(0, -0.35)); line(w, P(0.6, 0.0), P(0, 0.4)); line(w, P(-0.35, 1), P(0.35, 1)); } g.restore(); };
  layer('#f00', (q) => { q.ring(0.982, 0.020); q.ring(0.945, 0.007); q.ring(0.800, 0.014); q.ring(0.772, 0.005); for (let i = 0; i < 24; i++) { const a = (i + 0.5) / 24 * TAU, x = Math.sin(a), y = Math.cos(a); if (i % 6 === 5) { const p = (r, d) => [Math.sin(a + d) * r, Math.cos(a + d) * r]; q.line(0.011, p(0.93, 0), p(0.872, 0.055), p(0.815, 0), p(0.872, -0.055), p(0.93, 0)); q.dot(...p(0.872, 0), 0.015); } else glyph(q, x * 0.872, y * 0.872, -a, 0.046, 0.0115); } for (let i = 0; i < 96; i++) { const a = i / 96 * TAU, l = i % 4 ? 0.014 : 0.03; q.line(i % 4 ? 0.004 : 0.008, [Math.sin(a) * 0.768, Math.cos(a) * 0.768], [Math.sin(a) * (0.768 - l), Math.cos(a) * (0.768 - l)]); } });
  layer('#0f0', (q) => { const V = many(7, (i) => { const a = i / 7 * TAU; return [Math.sin(a), Math.cos(a)]; }), at = (i, r) => V[((i % 7) + 7) % 7].map((v) => v * r); for (let i = 0; i < 7; i++) { q.line(0.013, at(i, 0.70), at(i + 3, 0.70)); q.line(0.0045, at(i, 0.635), at(i + 3, 0.635)); q.line(0.006, at(i, 0.70), at(i + 1, 0.70)); } q.ring(0.72, 0.006); for (let i = 0; i < 7; i++) { const [x, y] = at(i, 0.655); q.hole(x, y, 0.092); q.arc(x, y, 0.088, 0, TAU, 0.012); q.arc(x, y, 0.068, 0, TAU, 0.0045); glyph(q, x, y, -i / 7 * TAU, 0.036, 0.0105); const a = (i + 0.5) / 7 * TAU; q.arc(Math.sin(a) * 0.60, Math.cos(a) * 0.60, 0.05, -a + 0.35, -a + Math.PI - 0.35, 0.010); q.dot(Math.sin(a) * 0.575, Math.cos(a) * 0.575, 0.012); } q.hole(0, 0, 0.44); q.ring(0.452, 0.013); });
  layer('#00f', (q) => { q.ring(0.418, 0.006); q.ring(0.300, 0.012); q.ring(0.115, 0.012); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; q.arc(Math.sin(a) * 0.30, Math.cos(a) * 0.30, 0.112, -a - 0.1, -a + Math.PI + 0.1, 0.0055); } q.hole(0, 0, 0.292); for (let t = 0; t < 2; t++) q.line(0.011, ...many(4, (i) => { const a = (i / 3 + t / 6) * TAU; return [Math.sin(a) * 0.286, Math.cos(a) * 0.286]; })); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, l = i % 2 ? 0.075 : 0.108, b = 0.028; q.g.beginPath(); [[0, 0.115 + l], [b, 0.14], [0, 0.118], [-b, 0.14]].forEach(([x, y], k) => { const X = x * Math.cos(a) + y * Math.sin(a), Y = -x * Math.sin(a) + y * Math.cos(a); q.g[k ? 'lineTo' : 'moveTo'](X * U, Y * U); }); q.g.fill(); } q.hole(0, 0, 0.108); q.ring(0.115, 0.012); for (let i = 0; i < 3; i++) q.arc(Math.sin(i * 2.094) * 0.032, Math.cos(i * 2.094) * 0.032, 0.036, -i * 2.094 - 1.9, -i * 2.094 + 1.2, 0.010); });
  _ct = new THREE.CanvasTexture(out); _ct.wrapS = _ct.wrapT = THREE.ClampToEdgeWrapping; _ct.generateMipmaps = true; _ct.minFilter = THREE.LinearMipmapLinearFilter; _ct.magFilter = THREE.LinearFilter; _ct.anisotropy = 8; _ct.colorSpace = THREE.NoColorSpace; return _ct;
}
const TC = (K) => ({ tC: { value: circTex(K.THREE) } });
const SPIN = `vec2 rt(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(p.x*c-p.y*s,p.x*s+p.y*c);}`;
// 선 하나하나: 흰 심 → 금빛/푸른빛 몸통 → 짙은 테두리 → 번지는 빛
const INK = `vec3 inkC;float inkA;void ink(float v,float g1,float g2,vec3 a0,vec3 a1,vec3 a2,float hot){float ln=smoothstep(.30,.58,v),co=smoothstep(.62,.95,v);inkC=mix(a0*.9+a1*.25,a1*1.05,ln)+a2*(co*(.55+hot*.8))+vec3(1.)*co*hot*.6;inkA=max(ln,max(smoothstep(.02,.30,g1)*.62,g2*1.5*.55));}`;
/* 마법진 한 벌. 세 겹이 앞뒤로 떨어져 서로 다른 속도로 돈다.
   c 중심, tilt 뒤로 기운 각도(null = 바닥), rev 그려지는 정도(0~1 식), gone 흩어지는 정도, sc 크기 식, gap 겹 사이 거리, thick 빛의 두께 겹 수 */
function circ(K, { r, c = [0, 1, 0], tilt = 0.45, rev = '1.', gone = '0.', sc = '1.', spin = 1, gap = 0.1, thick = 3, dz = 0.035, order = 9, a = GD, b = CY, hot = '0.', flip = 1, cz = '0.', cy = '0.', bg = 0 } = {}) {
  thick = K.n(thick, 1); const iA = []; for (let t = thick - 1; t >= 0; t--) for (let q = 0; q < 3; q++) iA.push(q, t, K.rnd(), 0);
  const fl = tilt === null, U = fl ? 'vec3(0.,0.,1.)' : `vec3(0.,${f3(Math.cos(tilt))},${f3(Math.sin(tilt))})`, N = fl ? `vec3(0.,${f3(flip)},0.)` : `vec3(0.,${f3(-Math.sin(tilt))},${f3(Math.cos(tilt))})`;
  return K.add(new K.THREE.PlaneGeometry(2.1, 2.1), K.mat(`attribute vec4 iA;varying vec2 q;varying vec4 vA;void main(){q=position.xy;vA=iA;float S=${f3(r)}*(${sc});vec3 n=${N};vec3 p=vec3(${c.map(f3).join(',')})+vec3(0.,${cy},${cz})+(vec3(1.,0.,0.)*q.x+${U}*q.y)*S*(1.-iA.y*.012)+n*(iA.x*${f3(gap)}+iA.y*${f3(-dz)});gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    `uniform sampler2D tC;varying vec2 q;varying vec4 vA;${SPIN}${INK}void main(){float r=length(q);if(r>1.04)discard;float ch=vA.x,sp=ch<.5?.55:ch<1.5?-.9:1.7;vec2 p=rt(q,uT*sp*${f3(spin)}+ch*1.3),uv=p*.5*.985+.5;vec3 m=vec3(1.-step(.5,ch),step(.5,ch)*step(ch,1.5),step(1.5,ch));float v=dot(texture2D(tC,uv,-.6).rgb,m),g1=dot(texture2D(tC,uv,2.2).rgb,m),g2=dot(texture2D(tC,uv,4.6).rgb,m);
 float an=fract(atan(p.x,p.y)/6.28318+.5+ch*.21),rv=(${rev})*1.25-ch*.12;float on=smoothstep(0.,.02,rv-an),hd=exp(-max(rv-an,0.)*22.)*on*step(rv,1.02);float sec=floor(an*24.),go=${gone};float dis=go<=0.?1.:smoothstep(0.,.10,hh(sec*1.7+ch*5.)*.75+r*.2-go*1.05);
 float ht=max(${hot},hd*1.4);bool in_=ch>1.5;ink(v,g1,g2,in_?d0:c0,in_?d1:c1,in_?d2:c2,ht);float sh=vA.y<.5?1.:.30/vA.y;float bk=${f3(bg)}*step(ch,.5)*step(vA.y,.5)*(1.-smoothstep(.95,.99,r));vec3 col=inkC*(1.+hd*1.2);float al=inkA*sh*on*dis;put(mix(d0*.25+vec3(.006,.008,.02),col,clamp(al/max(al+bk*on*dis,1e-3),0.,1.)),max(al,bk*on*dis),vA.y<.5?.9:.35);}`, { u: TC(K), a, b }), { iA }, order);
}
// 마법진이 조각나 흩어진다: 24조각 × 3겹
function shatter(K, { r, y = 0.1, L = 0.9, fly = 1.0, up = 1.2, order = 9, a = GD, b = CY } = {}) {
  const R = K.rnd, iA = [], iB = []; for (const [ch, lo, hi, n] of [[0, 0.74, 1.0, 20], [1, 0.44, 0.74, 14], [2, 0.0, 0.44, 7]]) for (let i = 0; i < n; i++) { iA.push(i / n, 1 / n, lo, hi); iB.push(ch, R(), R(), R()); }
  K.add(grid(K.THREE, 6, 3), K.mat(`attribute vec4 iA,iB;varying vec2 q;varying float vC,vR;void main(){float a=(iA.x+position.x*iA.y)*6.28318,r=mix(iA.z,iA.w,position.y),am=(iA.x+.5*iA.y)*6.28318,rm=.5*(iA.z+iA.w);q=vec2(sin(a),cos(a))*r;vC=iB.x;vR=iB.y;vec2 cm=vec2(sin(am),cos(am))*rm;float e=1.-pw(1.-uP,2.4);vec3 d=vec3(q.x-cm.x,0.,q.y-cm.y)*${f3(r)};d=rotAx(normalize(vec3(cos(am),iB.z-.5,-sin(am))),e*(2.+5.*iB.y))*d*(1.-.45*uP);vec3 c=vec3(cm.x,0.,cm.y)*${f3(r)}*(1.+e*${f3(fly)}*(.5+.8*iB.w));c.y=${f3(y)}+e*${f3(up)}*(.4+iB.z)-uP*uP*.8*iB.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(c+d,1.);}`,
    `uniform sampler2D tC;varying vec2 q;varying float vC,vR;${INK}void main(){vec2 uv=q*.5*.985+.5;vec3 m=vec3(1.-step(.5,vC),step(.5,vC)*step(vC,1.5),step(1.5,vC));float v=dot(texture2D(tC,uv,-.4).rgb,m),g1=dot(texture2D(tC,uv,2.2).rgb,m),g2=dot(texture2D(tC,uv,4.6).rgb,m);bool in_=vC>1.5;ink(v,g1,g2,in_?d0:c0,in_?d1:c1,in_?d2:c2,pw(1.-uP,3.));put(inkC,inkA*(1.-smoothstep(.45+.3*vR,.75+.25*vR,uP)),.8);}`, { u: TC(K), a, b }), { iA, iB }, order);
}
// 떠다니는 룬 글자: { p, d 이동, s, t, l, b(푸른색) }
function glyphs(K, list, { loop = 0, order = 12, a = GD, b = CY } = {}) {
  const A = [], B = [], D = []; for (const e of list) { A.push(...e.p, e.s); B.push(...(e.d || [0, 0.6, 0]), e.t || 0); D.push(e.l, Math.floor(K.rnd() * 24), K.rnd(), e.b ? 1 : 0); }
  K.add(new K.THREE.PlaneGeometry(2, 2), K.mat(`attribute vec4 iA,iB,iC;varying vec2 q;varying float vK,vG,vB;void main(){float t=${loop ? 'mod(uT+iB.w,iC.x)' : 'uT-iB.w'},k=t/iC.x;vK=k;vG=iC.y;vB=iC.w;q=position.xy;if(k<0.||k>1.){gl_Position=vec4(2.,2.,2.,1.);return;}float e=1.-pw(1.-k,2.);vec4 c=modelViewMatrix*vec4(iA.xyz+iB.xyz*e,1.);float an=(iC.z-.5)*(1.+k*1.5);c.xy+=mat2(cos(an),sin(an),-sin(an),cos(an))*q*iA.w*min(1.,k*9.);c.z+=.2;gl_Position=projectionMatrix*c;}`,
    `uniform sampler2D tC;varying vec2 q;varying float vK,vG,vB;${INK}void main(){if(length(q)>1.)discard;float a=(vG+.5)/24.*6.28318;vec2 u=vec2(sin(a),cos(a)),w=vec2(cos(a),-sin(a)),uv=(u*(.872+q.y*.075)+w*q.x*.075)*.5*.985+.5;float v=texture2D(tC,uv,-.5).r,g1=texture2D(tC,uv,2.).r;ink(v,g1,0.,mix(c0,d0,vB),mix(c1,d1,vB),mix(c2,d2,vB),.5*(1.-vK));put(inkC,inkA*(1.-smoothstep(.7,1.,length(q)))*(1.-smoothstep(.55,1.,vK)),.7);}`, { u: TC(K), a, b }), { iA: A, iB: B, iC: D }, order);
}
// 우주가 들여다보이는 깊은 구멍. q(-1~1), e(보는 방향 기울기)로 깊이감을 만든다
const VOID = `${SPIN}vec3 voidc(vec2 q,vec2 e,float t){float r=length(q);vec3 c=vec3(.004,.004,.016);for(int i=0;i<4;i++){float f=float(i),z=.35+f*.45;vec2 p=q+e*z*(1.-r*.45);float rr=length(p);p=rt(p,t*(.55-.10*f)+1.9*log(rr+.10));float n=texture2D(tN,p*(.42+.10*f)+f*.37).r,m=texture2D(tN,p*(.95+.1*f)-f*.21).a;float arm=smoothstep(.50,.80,n*.65+m*.42);c+=mix(d1,c1,step(1.5,f))*arm*(.42-.07*f)*(.35+.9*exp(-rr*1.6));vec2 g=(q+e*z*1.5)*(5.+f*3.);g=rt(g,t*.12*(1.+f)+f);vec2 id=floor(g);vec2 o=fract(g)-.5-(vec2(hh(id.x*3.1+id.y*7.7+f),hh(id.x*5.3+id.y*2.9+f))-.5)*.7;float s=hh(id.x*9.7+id.y*4.3+f);float st=exp(-dot(o,o)*(90.+200.*s))*step(.62,s)*(.6+.4*sin(uT*5.+s*50.));c+=vec3(1.7,1.8,2.2)*st;}vec2 p=q+e*1.7;float k=length(p);c+=(c1*.9+c2*.8)*exp(-k*k*26.)+c1*exp(-k*4.5)*.55;return c;}`;
function voidDisc(K, { r, y = 0.04, open = '1.', order = 2, a = CY, b = VI, rim = 1 } = {}) {
  return K.add(new K.THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), K.mat(`varying vec2 q,vE;void main(){q=position.xz;vec4 m=modelViewMatrix*vec4(q.x*${f3(r)},${f3(y)},q.y*${f3(r)},1.);vec3 v=normalize(transpose(mat3(modelViewMatrix))*normalize(m.xyz));vE=v.xz/max(-v.y,.25)*.55;gl_Position=projectionMatrix*m;}`,
    `varying vec2 q,vE;${VOID}void main(){float r=length(q),a=atan(q.x,q.y);float n=texture2D(tN,vec2(a*.955,uT*.35)).a,o=(${open});float R_=o*(.965+(n-.5)*.05*o);if(r>R_+.05||o<.01)discard;vec3 c=voidc(q/max(o,.05),vE,uT*1.6);float wl=smoothstep(R_-.20,R_,r);c=mix(c,c0*.25+c1*.10,wl*.6);float ed=exp(-pw(abs(r-R_)*34.,1.5));c+=(c1*1.3+c2*1.1)*ed*${f3(rim)};put(c,max(smoothstep(R_+.012,R_-.012,r),ed),1.);}`, { a, b }), null, order);
}
// 만화풍 소용돌이 줄기: 흰 가장자리 + 색 몸통 + 짙은 뒷면
const BRUSH = `float n=texture2D(tN,vec2(q.x*1.3-uT*2.2,y*.35+vI*.29)).a,m=texture2D(tN,vec2(q.x*3.1-uT*3.4,q.y*.45+vI*.17)).r;float w=y+(n-.5)*.55+(m-.5)*.25;float bo=1.-smoothstep(.62,.80,w),mi=1.-smoothstep(.34,.50,w),co=1.-smoothstep(.10,.24,w);vec3 cl=mix(mix(c0,d0,step(.5,vB))*1.2,a1*1.05,mi);cl=mix(cl,a2*.95+vec3(.35),co*(1.-q.x*.5));float fade=smoothstep(1.,.55,q.x+(n-.5)*.6);`;
// 유리처럼 깨진 공간 조각
function glass(K, n, { r, L, s = 0.34, y = 0.4, up = 1.6, a = VI, b = CY } = {}) {
  const R = K.rnd; n = K.n(n); const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute([0, 1, 0, -0.9, -0.55, 0, 0.8, -0.75, 0], 3)); g.setAttribute('bc', new K.THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1], 3));
  K.add(g, K.mat(`attribute vec4 iA,iB;attribute vec3 bc;varying vec3 vb,vP;varying float vS,vF;void main(){vb=bc;vS=iB.w;float a=iA.x*6.28318,e=1.-pw(1.-uP,2.6);mat3 R=rotAx(normalize(iB.xyz-.5),iB.w*6.28+uT*(2.+5.*iB.x));vec3 p=R*(position*vec3(1.,.6+.9*iB.y,1.))*${f3(s)}*(.4+1.1*iA.z)*min(1.,uP*12.);vec3 c=vec3(cos(a),0.,sin(a))*${f3(r)}*(.12+iA.y*e);c.y=${f3(y)}+e*${f3(up)}*iA.w-uP*uP*1.6*iB.z;vP=p+c;vF=abs((mat3(modelViewMatrix)*(R*vec3(0.,0.,1.))).z);gl_Position=projectionMatrix*modelViewMatrix*vec4(p+c,1.);}`,
    `varying vec3 vb,vP;varying float vS,vF;void main(){float e=min(vb.x,min(vb.y,vb.z)),ln=1.-smoothstep(.02,.06,e),gl=exp(-e*9.);float n=texture2D(tN,vP.xy*.35+vS).r,m=texture2D(tN,vP.zy*.8+vS*3.).a;float f=1.-smoothstep(.55,1.,uP+vS*.15);vec3 c=vec3(.01,.01,.03)+c1*smoothstep(.45,.8,n)*.6+d1*smoothstep(.6,.8,m)*.35;c+=(d1*1.0+d2*1.2)*ln+c1*gl*.8+vec3(2.)*pw(vF,18.)*.6;put(c,max(.80,ln)*f,.95);}`, { a, b }), { iA: many(n, (i) => [(i + R()) / n, 0.35 + 0.75 * R(), R(), R()]).flat(), iB: many(n * 4, () => R()) }, 11);
}
// 돌아가는 룬 띠 기둥
function band(K, { r, y0, y1, order = 8, rev = '1.', gone = '0.', a = GD, sp = 0.8, tw = 0 } = {}) {
  return K.add(grid(K.THREE, K.n(72, 40), 1), K.mat(`varying vec2 q;varying float vF;void main(){q=position.xy;float a=q.x*6.28318+uT*${f3(sp)};vec3 n=vec3(sin(a),0.,cos(a));vec4 m=modelViewMatrix*vec4(n.x*${f3(r)},mix(${y0},${y1},q.y),n.z*${f3(r)},1.);vF=dot(normalMatrix*n,-normalize(m.xyz));gl_Position=projectionMatrix*m;}`, `uniform sampler2D tC;varying vec2 q;varying float vF;${INK}void main(){float a=q.x*6.28318,rr=mix(.792,.955,q.y);vec2 uv=vec2(sin(a),cos(a))*rr*.5*.985+.5;float v=texture2D(tC,uv,-.6).r,g1=texture2D(tC,uv,2.).r;v=max(v,max(1.-smoothstep(.0,.05,q.y),smoothstep(.95,1.,q.y)));ink(v,g1,0.,c0,c1,c2,.1);float on=smoothstep(0.,.03,(${rev})*1.05-q.x);float dis=1.-smoothstep(0.,1.,${gone});put(inkC,max(inkA,.10)*on*dis*(vF<0.?.45:.95),.75);}`, { u: TC(K), a }), null, order);
}

export const EFFECTS = {
  // ═════ 평타: 마력 관통. 손 앞 마법진에서 소용돌이 창이 뻗는다. tier 1 | 3(세 번째 공격, 세 겹) ═════
  mgs_palm: (THREE, opt) => {
    const K = make(THREE, opt, { len: 4.2, w: 0.62, tier: 1, life: 0.95, seed: 5 }, CY, GD), { len: D, tier } = K.o, big = tier > 1, W = K.o.w * (big ? 1.35 : 1), R = K.rnd, T0 = 0.10, Z = 0.75, Y = 1.05, cr = 0.92 * (big ? 1.2 : 1);
    const layers = big ? [[0, cr * 1.18, 0], [0.55, cr * 0.86, 0.04], [1.05, cr * 0.60, 0.08]] : [[0, cr, 0]];
    for (const [dz, rr, t0] of layers) stage(K, { t0, L: 0.95 - t0 }, () => circ(K, { r: rr, c: [0, Math.max(Y, rr * 0.93 + 0.06), Z + dz], tilt: 0.42, gap: 0.09, rev: `min(1.,uT*8.5)`, sc: `(.55+.45*ez(uT*7.))*(1.+.10*exp(-pw(abs(uT-.13)*16.,2.)))*(1.+uP*uP*.25)`, gone: `smoothstep(.42,1.,uP)`, spin: 2.4, hot: `exp(-max(uT-.06,0.)*9.)*1.2`, bg: 0.34 }));
    // 마법진 안의 푸른 소용돌이
    stage(K, { L: 0.6 }, () => K.add(new THREE.PlaneGeometry(2, 2), K.mat(`varying vec2 q;void main(){q=position.xy;float S=${f3(cr * 0.80)}*(.5+.5*ez(uT*7.));gl_Position=projectionMatrix*modelViewMatrix*vec4(q.x*S,${f3(Math.max(Y, cr * (big ? 1.18 : 1) * 0.93 + 0.06))}+q.y*S*.91,${f3(Z - 0.03)}+q.y*S*.41,1.);}`, `varying vec2 q;${SPIN}void main(){float r=length(q);if(r>1.)discard;vec2 p=rt(q,uT*13.+2.6*log(r+.08));float n=texture2D(tN,p*.42).r,a=atan(p.x,p.y);float s=.5+.5*cos(a*3.+(n-.5)*4.);float mi=smoothstep(.42,.56,s),co=smoothstep(.74,.88,s);vec3 c=mix(c0*.9,c1,mi);c=mix(c,c2+vec3(.3),co)+(c2+vec3(.6))*exp(-r*r*14.);float f=1.-smoothstep(.45,1.,uP);put(c,(.55+.45*mi)*(1.-smoothstep(.80,1.,r))*f*smoothstep(0.,.05,uT),.85);}`), null, 8));
    // 소용돌이 창: 원뿔 두 겹 + 감아 도는 굵은 줄기
    const HD = `ez(clamp(uT*8.5,0.,1.))`, TL = `smoothstep(.20,.50,uT)`, FAT = `sin(3.14159*pw(clamp(u,0.,1.),.42))`;
    stage(K, { t0: T0, L: 0.6 }, () => {
      const PRO = `float u=mix(${TL},${HD},q.y);float a=q.x*6.28318;float cu=1.-u;float env=(cu*.62+.38*smoothstep(0.,.28,cu))*smoothstep(-.02,.10,u)*(1.-.35*smoothstep(.30,0.,u));`;
      // 몸통: 나사산이 파인 단단한 창날
      K.add(grid(THREE, K.n(60, 34), K.n(44, 26)), K.mat(`varying vec2 q;varying float vR,vU,vS;varying vec3 vN,vV;void main(){q=position.xy;${PRO}float sp=a*3.+u*15.-uT*26.;float rg=pw(.5+.5*cos(sp),1.5);vR=rg;vU=u;float w=${f3(W * 0.74)}*env*(.70+.42*rg);vec3 p=vec3(cos(a)*w,${f3(Y)}+sin(a)*w-u*.22,${f3(Z)}+u*${f3(D - Z + 0.25)});vN=normalMatrix*normalize(vec3(cos(a)-sin(a)*sin(sp)*.8,sin(a)+cos(a)*sin(sp)*.8,.35));vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
        `varying vec2 q;varying float vR,vU,vS;varying vec3 vN,vV;void main(){float n=texture2D(tN,vec2(q.x*3.,vU*2.-uT*4.)).a;float f=max(dot(normalize(vN),normalize(vV)),0.);float g=vR+(n-.5)*.22;vec3 c=mix(d0*1.1,d1*.95,smoothstep(.22,.34,g));c=mix(c,d1*1.25+d2*.25,smoothstep(.50,.60,g));c=mix(c,d2+vec3(.7),smoothstep(.80,.90,g));c=mix(c,c1*1.3+c2*.4,smoothstep(.22,.08,g)*.85);c*=.62+.5*f;c+=(d2+vec3(.6))*smoothstep(.82,1.,vU)*.8;float cut=uP*1.35-.55;if(n*.8+vU*.3<cut)discard;c+=c2*1.2*smoothstep(cut+.12,cut,n*.8+vU*.3)*step(0.,cut);gl_FragColor=vec4(tm(c),1.);}`, { solid: true, a: CY, b: GD, side: THREE.FrontSide }), null, 6);
      // 감싸는 푸른 바람막
      K.add(grid(THREE, K.n(34, 20), K.n(24, 14)), K.mat(`varying vec2 q;varying vec3 vN,vV;void main(){q=position.xy;${PRO}float w=${f3(W * 1.18)}*env*(1.+.07*sin(u*24.-uT*40.));vN=normalMatrix*vec3(cos(a),sin(a),.3);vec4 m=modelViewMatrix*vec4(cos(a)*w,${f3(Y)}+sin(a)*w-u*.22,${f3(Z)}+u*${f3(D - Z + 0.1)},1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying vec3 vN,vV;void main(){float f=1.-max(dot(normalize(vN),normalize(vV)),0.);float n=texture2D(tN,vec2(q.x*2.+q.y*1.2-uT*2.,q.y*.9-uT*5.)).a;float s=fract(q.x*2.+q.y*1.7-uT*5.+(n-.5)*.35);float st=smoothstep(0.,.08,s)*smoothstep(.42,.30,s),ed=smoothstep(.24,.29,s)*smoothstep(.42,.36,s);put(mix(c0*1.1,c1*1.1,st)+(c2+vec3(.4))*ed+c2*pw(f,3.)*.5,(st*.62+ed*.35+pw(f,2.)*.5)*(1.-smoothstep(.35,.8,uP))*smoothstep(0.,.08,q.y),.8);}`, { side: THREE.FrontSide }), null, 10);
      // 감아 도는 굵은 붓 줄기 (바깥) + 창날 (안쪽, 곧게)
      ribbon(K, many(big ? 6 : 4, (i) => [i, i / (big ? 6 : 4), R(), i % 3 === 2 ? 1 : 0]).flat(), K.n(34, 20), `vec3 P(float u0,vec4 A,float st){float u=mix(${HD},${TL}*.98,u0);float a=A.y*6.28318+u*(4.2+1.2*A.z)-uT*13.;float w=${f3(W * 1.30)}*pw(1.-u,1.15)*(.95+.25*A.z)*pw(min(u*6.+.35,1.),.6);return vec3(cos(a)*w,${f3(Y)}+sin(a)*w-u*.25,${f3(Z)}+u*${f3(D - Z)});}`, `${f3(0.17 * (big ? 1.25 : 1))}*(.55+.6*A.z)*sin(3.14159*pw(u,.45))*(1.-smoothstep(.5,1.,uP))`, { a: CY, b: GD, frag: BRUSH + `put(cl,bo*fade,.92);`, order: 11 });

      bills(K, [{ k: 'star', p: [0, Y, Z], s: [0.5, 1.3], l: 0.14, b: 1 }, ...many(K.n(30, 14), () => { const u = R(); return { k: 'spark', p: [(R() - 0.5) * W, Y - u * 0.2, Z + u * (D - Z) * 0.8], d: [(R() - 0.5) * 1.1, 0.5 * (R() - 0.2), 0.6 + 0.7 * R()], s: 0.036, t: u * 0.1, l: 0.28 + 0.2 * R(), b: R() < 0.55 }; })], { g: 2 });
      glyphs(K, many(K.n(9, 5), () => { const u = R(); return { p: [(R() - 0.5) * W * 1.4, Y, Z + u * (D - Z) * 0.8], d: [(R() - 0.5) * 0.9, 0.3 + 0.4 * R(), 0.3], s: 0.13 + 0.05 * R(), t: 0.05 + u * 0.1, l: 0.45, b: R() < 0.4 }; }));
    });
    // 창끝: 앞으로 터지는 금빛 화살촉
    stage(K, { z: D, t0: T0 + 0.11, L: 0.42 }, () => {
      ribbon(K, many(K.n(big ? 15 : 11, 7), (i) => [i, i / (big ? 15 : 11), R(), i % 3 === 2 ? 0 : 1]).flat(), 6, `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318,x=ez(uP*3.2),l=(.35+.75*A.z)*${f3(W * 1.5)}*x;float b=uP*uP*.8,k=mix(b,1.,u)*l;return vec3(cos(a)*k,.80+sin(a)*k*.75,-.10+k*(.55+.5*A.z));}`, `${f3(0.13)}*(1.-u)*(.5+.8*A.z)*(1.-smoothstep(.5,1.,uP))`, { a: CY, b: GD, frag: `float c=1.-smoothstep(.12,.40,y),e=1.-smoothstep(.55,.95,y);put(mix(mix(c0,d0,step(.5,vB))+a1*.6,a2+vec3(.4),c),e,.85);`, order: 12 });
      bills(K, [{ k: 'star', p: [0, 0.8, 0], s: [0.4, 1.35 * (big ? 1.3 : 1)], l: 0.17, b: 1 }, ...many(K.n(18, 9), () => ({ k: 'spark', p: [0, 0.8, 0], d: [(R() - 0.5) * 1.9, 1.0 * (R() - 0.25), 0.9 * (R() - 0.2)], s: 0.038, l: 0.26 + 0.2 * R(), b: R() < 0.6 }))], { g: 4 });
      ring(K, W * 1.6, { life: 0.36, h: 0.25, w: 0.5, seg: 44, a: GD });
    });
    // 바닥: 스쳐 간 자국
    stage(K, { z: Z + (D - Z) / 2, t0: T0, L: 0.8 }, () => floor(K, W * 1.25, (D - Z) / 2 + 0.2, `float y=q.y*.5+.5,x=q.x/(1.-y*.72);float g=step(y,ez(uT*8.)*1.02);float n=texture2D(tN,vec2(q.x*.7+y*2.,y*2.6-uT*.8)).a,m=texture2D(tN,vec2(q.x*1.7,y*3.)).r;float bd=1.-smoothstep(.55,1.,abs(x)+(n-.5)*.4);float s=1.-smoothstep(.0,.10,abs(fract(x*1.2+y*3.+(n-.5)*.7)-.5)*2.-.05);float ht=pw(1.-uP,1.8);col=mix(vec3(.008,.012,.030),c1*(.2+ht)+c2*ht*.5,s*.9)+d1*exp(-x*x*9.)*ht*.55;al=max(bd*.62,s*bd*.9)*g*(1.-smoothstep(.55,1.,uP+(m-.5)*.3))*smoothstep(0.,.1,y);oc=.92;`, { square: true, y: 0.03 }));
    return fin(K, [{ t: T0 + 0.05, kind: 'damage', len: D, w: W }]);
  },
  // 맞은 상대: 작은 마법진이 찍히며 금이 간다. big = 세 번째 공격, 폭발에 맞았을 때
  mgs_hit: (THREE, opt) => {
    const K = make(THREE, opt, { big: false, life: 0.55, seed: 11 }, GD, CY), z = K.o.big ? 1.35 : 1, R = K.rnd;
    solo(K, 0.55, () => {
      circ(K, { r: 0.50 * z, c: [0, 1.0, -0.42], tilt: 0.75, gap: 0.03, thick: 1, rev: `min(1.,uT*14.)`, sc: `.7+.5*ez(uP*2.)`, gone: `smoothstep(.35,1.,uP)`, spin: 4, hot: `1.-uP`, order: 14 });
      ribbon(K, many(K.n(11, 7), (i) => [i, (i + 0.6 * R()) / 11, R(), i % 3 === 0 ? 1 : 0]).flat(), 5, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283,l=(.35+.55*A.z)*${f3(z)},k=mix(max(uP*1.5-.5,.18),1.,u)*l*ez(uP*4.);return vec3(cos(a)*k,1.+sin(a)*k*.85,-.35-sin(a)*k*.4);}`, `.10*(1.-u)*(.5+.7*A.z)*(1.-smoothstep(.45,.9,uP))`, { a: GD, b: CY, frag: `float c=1.-smoothstep(.12,.40,y),e=1.-smoothstep(.55,.95,y);put(mix(mix(c0,d0,step(.5,vB))+a1*.6,a2+vec3(.4),c),e,.85);`, order: 13 });
      bills(K, [{ k: 'star', p: [0, 1, -0.3], s: [0.3, 0.9 * z], l: 0.13 }, ...many(K.n(16, 8), () => ({ k: 'spark', p: [0, 1, 0], d: pol(R() * 6.283, z * (0.4 + 0.6 * R()), 0.9 * (R() - 0.2)), s: 0.034, l: 0.25 + 0.2 * R(), b: R() < 0.45 }))], { g: 4 });
      glyphs(K, many(K.n(5, 3), () => ({ p: [0, 1, 0], d: pol(R() * 6.283, 0.8 * z, 0.5 * R()), s: 0.12, l: 0.42, b: R() < 0.5 })));
    });
    return fin(K);
  },
  // ═════ 1스타파워: 남겨진 룬. delay초 뒤 터진다 ═════
  mgs_rune: (THREE, opt) => {
    const TD = (opt && opt.delay) ?? 1.1, K = make(THREE, opt, { r: 1.25, delay: 1.1, life: TD + 0.85, seed: 13 }, GD, CY), r = K.o.r, R = K.rnd;
    solo(K, TD + 0.02, () => {
      floor(K, r * 1.02, r * 1.02, `float n=texture2D(tN,q*.6+uT*.1).r;float p=smoothstep(.6,1.,uP);col=vec3(.010,.010,.030)*(1.+n)+d1*exp(-r*3.)*(.25+p*.9);al=.66*(1.-smoothstep(.92,1.,r))*smoothstep(0.,.12,uP);oc=.95;`);
      circ(K, { r, c: [0, 0.06, 0], tilt: null, gap: 0.05, rev: `min(1.,uT*3.6)`, spin: 1.2, hot: `smoothstep(.7,1.,uP)*(.6+.4*sin(uT*45.))`, sc: `1.-.12*smoothstep(.8,1.,uP)` });
      band(K, { r: r * 0.86, y0: '.08', y1: `.08+.42*smoothstep(.25,.6,uP)`, rev: `smoothstep(.2,.55,uP)`, sp: 1.6 });
      glyphs(K, many(K.n(8, 5), (i) => ({ p: pol(i * 0.785, r * 0.6 * R() + 0.2, 0.1), d: [0, 0.9, 0], s: 0.11, t: TD * (0.25 + 0.5 * R()), l: 0.6, b: i % 2 })));
    });
    stage(K, { t0: TD, L: 0.8 }, () => burst(K, r, 0.8));
    return fin(K, [{ t: TD, kind: 'damage', r }]);
  },
  // ═════ 2스타파워: 수호 룬 [반복]. count 1~3개가 몸 주위를 돈다 ═════
  mgs_orbit: (THREE, opt) => {
    const K = make(THREE, opt, { count: 3, seed: 17 }, GD, CY), n = Math.max(1, Math.min(3, K.o.count)), R = K.rnd;
    solo(K, 1, () => {
      K.add(new THREE.PlaneGeometry(2.1, 2.1), K.mat(`attribute vec4 iA;varying vec2 q;varying vec4 vA;void main(){q=position.xy;vA=iA;float a=iA.x*2.0944+uT*2.3;vec3 c=vec3(sin(a)*.92,1.05+.10*sin(uT*2.6+iA.x*2.),cos(a)*.92);vec4 m=modelViewMatrix*vec4(c,1.);float t=sin(a)*.55;m.xyz+=vec3(q.x*cos(t),q.y,q.x*sin(t)*.6)*.30*(1.-iA.y*.04)+vec3(0.,0.,-iA.y*.035);gl_Position=projectionMatrix*m;}`, `uniform sampler2D tC;varying vec2 q;varying vec4 vA;${SPIN}${INK}void main(){float r=length(q);if(r>1.03)discard;vec2 u0=rt(q,uT*1.6),u1=rt(q,-uT*2.4);float o=texture2D(tC,u0*.5*.985+.5,-1.).r,i=texture2D(tC,u1*.44*.5+.5,-1.).b,g=texture2D(tC,u0*.5*.985+.5,1.8).r,gi=texture2D(tC,u1*.44*.5+.5,1.8).b;i*=step(r,.86);float br=.5+.5*sin(uT*4.+vA.x*2.);ink(max(o,i),max(g,gi*step(r,.9)),0.,c0,c1,c2,.25+.35*br);float bk=(1.-smoothstep(.93,.99,r));vec3 bg=d0*.45+d1*exp(-r*2.6)*.75;float al=vA.y<.5?inkA:inkA*.35;put(mix(bg,inkC,inkA),max(al,bk*(vA.y<.5?.72:0.)),.95);}`, { u: TC(K) }), { iA: many(n * K.n(3, 1), (i) => [i % n, K.n(3, 1) - 1 - Math.floor(i / n), 0, 0]).flat() }, 9);
      ribbon(K, many(n, (i) => [i, i, R(), 1]).flat(), K.n(22, 12), `vec3 P(float u,vec4 A,float st){float a=A.y*2.0944+uT*2.3-.28-u*1.35;return vec3(sin(a)*.92,1.05+.10*sin(uT*2.6+A.y*2.-u),cos(a)*.92);}`, `.11*(1.-u)`, { a: GD, b: CY, frag: BRUSH + `put(cl,bo*fade*.9,.8);`, order: 8 });
      floor(K, 0.95, 0.95, `float rg=1.-smoothstep(.015,.045,abs(r-.92)),s=6.28318/${f3(n)},x=abs(mod(a-uT*2.3+s*.5,s)-s*.5);float hd=exp(-x*3.);col=mix(vec3(.01,.01,.03),c1+c2*hd,rg);al=max(.32*(1.-smoothstep(.9,.95,r)),rg*(.30+.70*hd));oc=.85;`, { a: CY });
      bills(K, many(K.n(10, 5), () => ({ k: 'spark', p: pol(R() * 6.283, 0.85, 0.6 + 0.7 * R()), d: [0, 0.5, 0], s: 0.026, t: R(), l: 0.5, b: R() < 0.5 })), { loop: 1, g: 0 });
    });
    return fin(K, [], true);
  },
  // 손바닥 앞에 늘 떠 있는 작은 마법진. 원점 = 손바닥, 앞 = +Z. 세 겹이 따로 돌고 룬과 불똥이 흘러나온다
  mgs_hand: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.3, seed: 23 }, GD, CY), r = K.o.r, R = K.rnd, FL = { value: 0 };
    solo(K, 1, () => {
      circ(K, { r, c: [0, 0, 0], tilt: 0, gap: r * 0.16, dz: r * 0.07, thick: 2, spin: 1.3, sc: `1.+.03*sin(uT*2.6)+.32*uF`, hot: `.22+.12*sin(uT*3.1)+.75*uF`, order: 9 });
      glyphs(K, many(K.n(5, 2), (i) => { const a = (i + R() * 0.5) / 5 * 6.283; return { p: [Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, r * 0.2], d: [Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6 + r * 0.5, r * 0.7], s: r * 0.17, t: i * 0.36, l: 1.8, b: i % 2 }; }), { loop: 1 });
      bills(K, many(K.n(8, 3), () => { const a = R() * 6.283; return { k: 'spark', p: [Math.cos(a) * r, Math.sin(a) * r, 0], d: [-Math.sin(a) * r * 0.7, Math.cos(a) * r * 0.7 + r * 0.4, r * 0.3], s: r * 0.045, t: R(), l: 0.7, b: R() < 0.35 }; }), { loop: 1, g: 0 });
    });
    for (const m of K.group.children) { m.material.uniforms.uF = FL; m.material.vertexShader = 'uniform float uF;' + m.material.vertexShader; m.material.fragmentShader = 'uniform float uF;' + m.material.fragmentShader; }
    const e = fin(K, [], true); e.flare = (v) => { FL.value = v; }; return e;
  },
  // 수호 룬 하나가 깨지며 막아 줄 때 (몸 위치)
  mgs_guard: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.6, seed: 19 }, CY, GD), R = K.rnd;
    solo(K, 0.6, () => {
      bubbleShell(K, 1.05); glass(K, 12, { r: 1.25, L: 0.6, s: 0.20, y: 0.9, up: 0.7, a: CY, b: GD });
      circ(K, { r: 0.95, c: [0, 1.0, 0], tilt: 0.75, gap: 0.05, thick: 1, sc: `.8+.4*ez(uP*2.)`, gone: `smoothstep(.15,.9,uP)`, spin: 3, hot: `1.-uP`, order: 14 });
      ring(K, 1.35, { life: 0.42, h: 0.3, w: 0.6, seg: 48, a: GD });
      bills(K, many(K.n(16, 8), () => ({ k: 'spark', p: [0, 1, 0], d: pol(R() * 6.283, 0.8 + 0.6 * R(), 0.8 * (R() - 0.3)), s: 0.034, l: 0.35, b: R() < 0.5 })), { g: 3 });
    });
    return fin(K);
  },
  // ═════ 1가젯: 차원문. life초 동안 열려 있다. 문은 +Z를 바라본다 ═════
  mgs_gate: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.15, life: 4.5, seed: 23 }, CY, VI), { r, life: L } = K.o, R = K.rnd, TI = 0.36, Y = r * 0.98 + 0.05, OP = `(ez(clamp((uT-.22)*2.8,0.,1.))*(1.+.10*exp(-max(uT-.45,0.)*7.)*sin(max(uT-.45,0.)*22.))*(1.-smoothstep(${f3(L - 0.42)},${f3(L - 0.06)},uT)))`;
    const ST = Math.sin(TI), CT = Math.cos(TI);
    solo(K, L, () => {
      // 우주가 보이는 안쪽
      K.add(new THREE.CircleGeometry(1, 64), K.mat(`varying vec2 q,vE;void main(){q=position.xy;vec4 m=modelViewMatrix*vec4(q.x*${f3(r * 0.86)},${f3(Y)}+q.y*${f3(r * 0.86 * CT)},q.y*${f3(r * 0.86 * ST)},1.);vec3 v=transpose(mat3(modelViewMatrix))*normalize(m.xyz);vec3 n=vec3(0.,${f3(-ST)},${f3(CT)}),u=vec3(0.,${f3(CT)},${f3(ST)});float d=max(abs(dot(v,n)),.3);vE=vec2(v.x,dot(v,u))/d*.5;gl_Position=projectionMatrix*m;}`, `varying vec2 q,vE;${VOID}void main(){float r=length(q),a=atan(q.x,q.y),o=${OP};if(o<.01)discard;float n=texture2D(tN,vec2(a*.955,uT*.5)).a;float R_=o*(.93+(n-.5)*.10);if(r>R_+.10)discard;vec3 c=voidc(q/max(o,.05)*.9,vE,uT*2.4);float in_=smoothstep(R_-.30,R_,r);float fl=texture2D(tN,vec2(a*1.9+r*1.5-uT*.9,r*1.2-uT*.6)).a;float br=smoothstep(.45,.62,fl+in_*.25)*in_;c=mix(c,c1*1.05,br);c=mix(c,c2+vec3(.35),smoothstep(.72,.86,fl+in_*.3)*in_);float ed=exp(-abs(r-R_)*26.);c+=(c1+c2*.9)*ed;put(c,max(smoothstep(R_+.02,R_-.02,r),ed*.8),.98);}`), null, 7);
      // 문틀: 금빛 마법진 고리 두 겹
      circ(K, { r: r * 1.12, c: [0, Y, 0], tilt: TI, gap: 0.0, thick: 4, dz: 0.05, rev: `min(1.,uT*3.4)`, gone: `smoothstep(${f3(L - 0.40)},${f3(L)},uT)`, spin: 0.9, sc: `1.`, a: GD, b: GD, order: 9 });
      // 가장자리를 감아 도는 붓 터치
      ribbon(K, many(K.n(9, 5), (i) => [i, i / 9, R(), i % 3 === 0 ? 1 : 0]).flat(), K.n(26, 14), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+uT*(3.2+A.z)-u*(1.4+.8*A.z),w=${f3(r)}*(.94+.16*A.z+.10*u)*${OP};return vec3(sin(a)*w,${f3(Y)}+cos(a)*w*${f3(CT)},cos(a)*w*${f3(ST)}-.10-.14*A.z);}`, `.105*(.5+.8*A.z)*sin(3.14159*pw(u,.5))*step(.05,${OP})`, { a: CY, b: GD, frag: BRUSH + `put(cl,bo*fade*.95,.88);`, order: 10 });
      floor(K, r * 1.25, r * 0.95, `float n=texture2D(tN,q*.7+vec2(uT*.1,-uT*.2)).a;float o=${OP};col=mix(vec3(.006,.008,.03),c1*.85+d1*.3,exp(-r*2.6)*(.7+.6*n));al=(1.-smoothstep(.35,1.,r+(n-.5)*.3))*.75*o;oc=.8;`);
      bills(K, many(K.n(22, 10), () => { const a = R() * 6.283, w = r * 1.35; return { k: 'spark', p: [Math.sin(a) * w, Y + Math.cos(a) * w * CT, Math.cos(a) * w * ST - 0.2], d: [-Math.sin(a) * w * 0.7, -Math.cos(a) * w * 0.6, 0], s: 0.032, t: R(), l: 0.5 + 0.25 * R(), b: R() < 0.4 }; }), { loop: 1, g: 0 });
    });
    stage(K, { t0: 0.24, L: 0.5 }, () => { ring(K, r * 1.35, { life: 0.42, h: 0.35, w: 0.7, seg: 52 }); bills(K, [{ k: 'star', p: [0, Y, -0.15], s: [0.6, 2.0], l: 0.2 }], {}); });
    return fin(K, [{ t: 0.45, kind: 'open' }, { t: L - 0.3, kind: 'close' }]);
  },
  // 문을 지나는 순간 (들어가는 쪽, 나오는 쪽 모두)
  mgs_blink: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.55, seed: 29 }, CY, GD), R = K.rnd;
    solo(K, 0.55, () => {
      ribbon(K, many(K.n(10, 6), (i) => [i, i / 10, R(), i % 3 === 0 ? 1 : 0]).flat(), 14, `vec3 P(float u,vec4 A,float st){float x=uP*1.3-u*.45,a=A.y*6.283+x*5.,d=.75*(1.-clamp(x,0.,1.)*.75);return vec3(sin(a)*d,.1+1.9*clamp(x,0.,1.)*(.5+.6*A.z),cos(a)*d);}`, `.12*sin(3.14159*u)*(1.-smoothstep(.6,1.,uP))`, { a: CY, b: GD, frag: BRUSH + `put(cl,bo*.95,.9);` });
      circ(K, { r: 0.95, c: [0, 0.06, 0], tilt: null, thick: 2, gap: 0.03, rev: `min(1.,uT*9.)`, gone: `smoothstep(.4,1.,uP)`, spin: 4, hot: `1.-uP` }); ring(K, 1.2, { life: 0.4, h: 0.4, w: 0.6, seg: 44 });
      bills(K, [{ k: 'star', p: [0, 1, 0], s: [0.5, 1.6], l: 0.18 }, ...many(K.n(18, 9), () => ({ k: 'spark', p: pol(R() * 6.283, 0.4, 0.3 + R()), d: pol(R() * 6.283, 0.7, 0.8 * R()), s: 0.034, l: 0.4, b: R() < 0.5 }))], { g: 1 });
    });
    return fin(K);
  },
  // ═════ 2가젯: 되돌림 마법진. 앞(+Z)에 서는 방패. 캐릭터에 붙인다 ═════
  mgs_shield: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.45, life: 2.6, seed: 31 }, CY, GD), { r, life: L } = K.o, R = K.rnd, Y = Math.max(1.12, r * 0.985 + 0.04), Z = 0.95, TI = 0.38, GO = `smoothstep(${f3(L - 0.35)},${f3(L)},uT)`, IN = `ez(uT*5.)*(1.+.12*exp(-uT*8.)*sin(uT*26.))`;
    solo(K, L, () => {
      // 겹겹의 투명한 막: 룬 비늘
      K.add(grid(THREE, K.n(40, 22), K.n(16, 9)), K.mat(`varying vec2 q;varying vec3 vN,vV;void main(){float a=position.x*6.28318,rr=position.y;q=vec2(sin(a),cos(a))*rr;float S=${f3(r * 0.97)}*${IN},bu=(1.-rr*rr)*.34;vec3 n=vec3(0.,${f3(-Math.sin(TI))},${f3(Math.cos(TI))}),u=vec3(0.,${f3(Math.cos(TI))},${f3(Math.sin(TI))});vec3 p=vec3(0.,${f3(Y)},${f3(Z)})+vec3(q.x*S,0.,0.)+u*q.y*S+n*bu;vN=normalMatrix*normalize(n+vec3(q.x,0.,0.)*.8+u*q.y*.8);vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying vec3 vN,vV;${SPIN}void main(){float r=length(q),f=pw(1.-abs(dot(normalize(vN),normalize(vV))),1.6);vec2 p=rt(q,-uT*.5);float a=atan(p.x,p.y)/6.28318*18.,k=r*5.;float rw=floor(k);a+=mod(rw,2.)*.5;vec2 c=vec2(fract(a)-.5,fract(k));float sc=length(vec2(c.x*1.15,c.y-.05));float ed=1.-smoothstep(.03,.10,abs(sc-.52)),in_=smoothstep(.9,.2,sc);float id=hh(floor(a)+rw*17.);float wv=exp(-pw(abs(fract(r*.7-uT*.7)-.5)*9.,2.));float tw=smoothstep(.75,1.,sin(uT*2.+id*40.)*.5+.5);vec2 s=rt(q,uT*2.+2.2*log(r+.1));float n=texture2D(tN,s*.5).r;vec3 col=c0*.8+c1*(in_*.25+tw*.45+wv*.35)+c1*smoothstep(.5,.75,n)*.35+(c1+c2*.8)*ed*(.45+wv)+c2*f*.7;put(col,(.34+in_*.12+ed*.4+f*.5+tw*.2+wv*.15)*(1.-smoothstep(.97,1.,r))*(1.-${GO}),.75);}`), null, 8);
      circ(K, { r: r * 1.06, c: [0, Y, Z], tilt: TI, gap: 0.13, thick: 3, rev: `min(1.,uT*4.5)`, sc: IN, gone: GO, spin: 1.1, order: 10 });
      floor(K, r * 1.05, 0.8, `float n=texture2D(tN,q+uT*.1).a;col=mix(vec3(.006,.008,.03),c1*.8,exp(-r*2.4));al=(1.-smoothstep(.3,1.,r+(n-.5)*.2))*.65*(1.-${GO});oc=.8;`);
      bills(K, many(K.n(16, 8), () => { const a = R() * 6.283; return { k: 'spark', p: [Math.sin(a) * r, Y + Math.cos(a) * r * 0.9, Z + Math.cos(a) * r * 0.35], d: [Math.cos(a) * 0.5, -Math.sin(a) * 0.5, 0], s: 0.03, t: R(), l: 0.5, b: R() < 0.5 }; }), { loop: 1, g: 0 });
    });
    stage(K, { L: 0.4 }, () => bills(K, [{ k: 'star', p: [0, Y, Z], s: [0.6, 2.2], l: 0.2 }], {}));
    return fin(K, [{ t: 0.12, kind: 'ready' }]);
  },
  // 방패가 총알을 삼킨 자리 (방패 앞면 기준 위치)
  mgs_absorb: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.5, y: 1.3, seed: 37 }, CY, GD), R = K.rnd, y = K.o.y;
    solo(K, 0.5, () => {
      circ(K, { r: 0.55, c: [0, y, -0.05], tilt: 0.38, thick: 1, gap: 0.02, sc: `1.25-.75*ez(uP*1.4)`, gone: `smoothstep(.5,1.,uP)`, spin: 5, hot: `1.-uP`, order: 14 });
      ribbon(K, many(K.n(9, 5), (i) => [i, i / 9, R(), i % 3 === 0 ? 1 : 0]).flat(), 12, `vec3 P(float u,vec4 A,float st){float x=clamp(uP*1.5-u*.4,0.,1.),a=A.y*6.283+x*4.,d=(.75+.3*A.z)*(1.-x);return vec3(sin(a)*d,${f3(y)}+cos(a)*d*.9,cos(a)*d*.35+.2*(1.-x));}`, `.085*sin(3.14159*u)*(1.-smoothstep(.7,1.,uP))`, { a: CY, b: GD, frag: BRUSH + `put(cl,bo*.95,.9);` });
      bills(K, [{ k: 'star', p: [0, y, 0.05], s: [0.3, 1.0], l: 0.16 }], {});
    });
    return fin(K);
  },
  // [반복] 되돌려 쏘는 룬 탄환. 날아가는 방향 = +Z
  mgs_bolt: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1, seed: 41 }, GD, CY), S = K.o.r, R = K.rnd;
    solo(K, 1, () => {
      K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;vec4 m=modelViewMatrix*vec4(position*vec3(1.,1.,1.5)*${f3(0.17 * S)}+vec3(0.,1.,0.),1.);vN=normalMatrix*position;vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){float f=max(dot(normalize(vN),normalize(vV)),0.);float n=texture2D(tN,vO.xy*.5+uT).a;put(mix(c1,c2+vec3(.9),smoothstep(.35,.75,f+n*.2)),1.,1.);}`, { side: THREE.FrontSide }), null, 9);
      circ(K, { r: 0.36 * S, c: [0, 1, 0.05], tilt: 0.5, thick: 1, gap: 0.05, spin: 6, order: 10 });
      ribbon(K, many(5, (i) => [i, i / 5, R(), i % 2]).flat(), K.n(20, 12), `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+u*5.-uT*13.,w=.20*(1.-u*.5)*${f3(S)};return vec3(cos(a)*w,1.+sin(a)*w,-u*(1.2+.5*A.z)*${f3(S)});}`, `${f3(0.10 * S)}*(1.-u)`, { a: GD, b: CY, frag: BRUSH + `put(cl,bo*fade,.9);`, order: 8 });
      bills(K, many(K.n(12, 6), () => ({ k: 'spark', p: [0, 1, 0], d: [(R() - 0.5) * 0.7, (R() - 0.5) * 0.5, -1.2 * R() - 0.4], s: 0.03, t: R(), l: 0.3, b: R() < 0.4 })), { loop: 1, g: 0 });
      floor(K, 0.45 * S, 0.7 * S, `col=c1*.5;al=(1.-smoothstep(0.,1.,r))*.5;oc=.4;`);
    });
    return fin(K, [], true);
  },
  // ═════ 궁극기: 하늘과 땅의 문. 끌어당긴 뒤 두 마법진이 맞부딪쳐 폭발 ═════
  mgs_ult: (THREE, opt) => {
    const K = make(THREE, opt, { r: 3.1, life: 3.6, seed: 43 }, GD, CY), { r, life: L } = K.o, R = K.rnd, T1 = 0.5, T2 = 1.72, T3 = 1.90, H = 4.6;
    // 땅: 어두운 바탕 → 우주로 열림 → 닫힘
    solo(K, T3 + 0.05, () => {
      floor(K, r * 1.04, r * 1.04, `float n=texture2D(tN,q*.6+uT*.05).r;col=vec3(.010,.009,.032)*(1.+n*1.5)+d0*.25*exp(-r*1.5);al=.80*(1.-smoothstep(.95,1.,r+(n-.5)*.05))*smoothstep(0.,.35,uT);oc=.96;`);
      voidDisc(K, { r: r * 0.77, open: `ez(clamp((uT-${f3(T1 - 0.12)})*2.6,0.,1.))*(1.+.06*exp(-max(uT-.8,0.)*5.)*sin(max(uT-.8,0.)*18.))` });
      circ(K, { r, c: [0, 0.07, 0], tilt: null, gap: 0.0, thick: 3, dz: 0.03, rev: `uT*2.1`, spin: 0.55, hot: `smoothstep(${f3(T2)},${f3(T3)},uT)`, order: 5, b: GD });
    });
    // 빨려 드는 붓 터치 소용돌이
    stage(K, { t0: T1, L: T3 - T1 + 0.05 }, () => {
      ribbon(K, many(K.n(20, 10), (i) => [i, i / 20, R(), i % 4 === 0 ? 1 : 0]).flat(), K.n(24, 13), `vec3 P(float u,vec4 A,float st){float f=fract(uT*(.75+.45*A.z)+A.x*.37),x=clamp(f*1.35-u*.38,0.,1.);float d=${f3(r * 1.12)}*pw(1.-x,.8)+.12,a=A.y*6.28318+pw(x,1.4)*5.2;return vec3(sin(a)*d,.10+(.18+.9*A.z)*sin(3.14159*min(1.,1.-x+.15))*.55,cos(a)*d);}`, `.17*(.45+.8*A.z)*sin(3.14159*pw(u,.6))*sin(3.14159*fract(uT*(.75+.45*A.z)+A.x*.37))*smoothstep(0.,.2,uP)`, { a: CY, b: GD, frag: BRUSH + `put(cl,bo*.95,.9);`, order: 7 });
      bills(K, many(K.n(34, 16), () => { const a = R() * 6.283, d = r * (0.7 + 0.4 * R()); return { k: 'spark', p: [Math.cos(a) * d, 0.2 + 1.2 * R(), Math.sin(a) * d], d: [-Math.cos(a - 0.6) * d * 0.9, -0.1, -Math.sin(a - 0.6) * d * 0.9], s: 0.04, t: R(), l: 0.55 + 0.25 * R(), b: R() < 0.6 }; }), { loop: 1, g: 0 });
      // 떠오르는 바위
      toy(K, parts(THREE, [[new THREE.DodecahedronGeometry(1, 0).scale(1, 0.75, 0.85), 0xffffff]]), { iA: many(K.n(15, 8), (i) => [(i + 0.7 * R()) / 15, R(), R(), R()]).flat() }, `float g=smoothstep(0.,.5,t-A.w*.25);float a=A.x*6.28318+t*(.5+.6*A.y),d=${f3(r)}*(1.02-.42*smoothstep(.3,1.,k)*(.4+A.y))*(.75+.3*A.z);c=vec3(sin(a)*d,-.3+g*(.5+1.9*A.y+.12*sin(t*3.+A.x*9.)),cos(a)*d);s=(.09+.20*A.z*A.z)*g;R=rotAx(normalize(A.yzw-.4),t*(1.+A.z*1.5)+A.x*6.);`, { gl: 24, sp: 0.35, glow: 0, fs: `float n=texture2D(tN,vO.xy*.5+vA.yz).a;b=mix(vec3(.07,.06,.12),vec3(.26,.23,.38),n);b+=c1*.0+d1*.35*smoothstep(.2,-.9,vO.y);b+=c1*1.3*(1.-smoothstep(.0,.05,abs(n-.52)));` });
      glyphs(K, many(K.n(16, 8), () => { const a = R() * 6.283, d = r * (0.35 + 0.6 * R()); return { p: [Math.cos(a) * d, 0.1, Math.sin(a) * d], d: [0, 2.6 + R(), 0], s: 0.17, t: 1.2 * R(), l: 1.1, b: R() < 0.3 }; }), { loop: 1 });
    });
    // 하늘의 마법진: 나타나서 머물다 내리꽂힌다
    const SKY = `(${f3(H)}-.10*sin(uT*3.)-${f3(H - 0.25)}*pw(clamp((uT-${f3(T2 - 0.25)})/${f3(T3 - T2)},0.,1.),2.6))`;
    stage(K, { t0: 0.25, L: T3 - 0.25 + 0.02 }, () => {
      circ(K, { r: r * 0.80, c: [0, 0, 0], tilt: null, flip: -1, cy: SKY, gap: 0.30, thick: 3, dz: 0.05, rev: `uT*2.2`, spin: -1.3, order: 15, hot: `smoothstep(${f3(T2 - 0.35)},${f3(T3 - 0.25)},uT)`, bg: 0.16 });
      band(K, { r: r * 0.80, y0: `${SKY}-.05`, y1: `${SKY}+.50`, rev: `uT*1.7-.3`, sp: -1.0, order: 16 });
      // 두 문을 잇는 빛줄기
      K.add(grid(THREE, K.n(48, 28), 6), K.mat(`varying vec2 q;varying float vF;void main(){q=position.xy;float a=q.x*6.28318+uT*.8,g=smoothstep(.35,.7,uT);float rr=${f3(r * 0.72)}*(1.-.28*sin(3.14159*q.y));vec3 n=vec3(sin(a),0.,cos(a));vec4 m=modelViewMatrix*vec4(n.x*rr,mix(.08,max(${SKY},.1),q.y*g),n.z*rr,1.);vF=dot(normalMatrix*n,-normalize(m.xyz));gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying float vF;void main(){float k=q.x*36.,id=floor(k),x=abs(fract(k)-.5),h=hh(id*3.7);float ln=(1.-smoothstep(.02,.10,x))*step(.45,h);float fl=fract(q.y*1.2-uT*(.8+h)+h*7.);float ps=smoothstep(.6,1.,fl);put(mix(d1,c1,step(.72,h))*(.5+ps)+mix(d2,c2,step(.72,h))*ps,ln*(.18+ps*.8)*(vF<0.?.5:1.)*smoothstep(0.,.08,q.y)*smoothstep(1.,.9,q.y),.5);}`), null, 8);
    });
    // 충돌
    stage(K, { t0: T3, L: L - T3 }, () => {
      voidDisc(K, { r: r * 0.77, open: `1.-smoothstep(.10,.75,uP)`, rim: 1.6 });
      floor(K, r * 1.12, r * 1.12, `float n=texture2D(tN,q*.55+.2).r,m=texture2D(tN,q*1.4).a;float s1=6.28318/13.,i1=floor(a/s1+.5),e1=abs(a-i1*s1+(n-.5)*.45*r+(m-.5)*.22)*r;float ck=(1.-smoothstep(.026*(1.-r)+.004,.026*(1.-r)+.018,e1))*step(r,.62+.34*hh(i1+3.));float s2=6.28318/31.,i2=floor(a/s2+.5),e2=abs(a-i2*s2+(m-.5)*.30)*r;ck=max(ck,(1.-smoothstep(.004,.014,e2))*step(.32,r)*step(r,.42+.48*hh(i2)));float ht=pw(1.-uP,1.6);float dk=1.-smoothstep(.45,.98,r+(n-.5)*.5);col=mix(vec3(.010,.009,.026),c1*(.2+1.3*ht)+c2*ht*.9,ck)+d1*exp(-r*2.)*pw(ht,3.)*.5;al=max(dk*.82,ck)*(1.-smoothstep(.55,1.,uP+(m-.5)*.25));oc=.95;`, { order: 1, a: CY });
    });
    stage(K, { t0: T3, L: 1.25 }, () => { shatter(K, { r: r * 0.92, y: 0.25, fly: 0.75, up: 1.7 }); glass(K, 44, { r: r * 1.05, s: 0.42, y: 0.4, up: 2.6 }); });
    stage(K, { t0: T3, L: 0.9 }, () => burst(K, r, 0.9, 1));
    return fin(K, [{ t: T1, kind: 'pull', r, until: T3 }, { t: T3, kind: 'damage', r }]);
  },
};
// 마력 폭발 한 벌
function burst(K, r, L, big = 0) {
  const T = K.THREE, R = K.rnd;
  // 위로 솟구치는 왕관 모양 마력
  ribbon(K, many(K.n(big ? 26 : 16, 10), (i) => [i, (i + 0.5 * R()) / (big ? 26 : 16), R(), i % 3 === 1 ? 1 : 0]).flat(), 10, `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+u*.5,x=ez(uP*2.2),b=smoothstep(.25,.95,uP);float v=mix(b,1.,u),l=(.55+.5*A.z)*x;return vec3(sin(a),0.,cos(a))*${f3(r)}*(.12+v*.88*l)+vec3(0.,.05+${f3(r * (big ? 0.55 : 0.7))}*l*v*(1.7-v)*(.5+A.z),0.);}`, `${f3(0.19 * Math.sqrt(r) * (big ? 1.15 : 1))}*(.5+.7*A.z)*pw(1.-u,.8)*(1.-smoothstep(.55,1.,uP))`, { a: CY, b: GD, frag: BRUSH.replace('float fade=smoothstep(1.,.55,q.x+(n-.5)*.6);', 'float fade=1.;') + `put(cl,bo,.92);`, order: 12 });
  // 바닥에서 퍼지는 은하 모양 소용돌이
  K.add(new T.CircleGeometry(1, 56).rotateX(-Math.PI / 2), K.mat(`varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(q.x*${f3(r * 1.02)},.09,q.y*${f3(r * 1.02)},1.);}`, `varying vec2 q;${SPIN}void main(){float r=length(q),g=ez(uP*2.6)*1.05;if(r>g)discard;vec2 p=rt(q,2.4*log(r+.12)-uT*5.*(1.-uP));float a=atan(p.x,p.y),n=texture2D(tN,p*.55).r,m=texture2D(tN,p*1.3+.4).a;float s=.5+.5*cos(a*${big ? '5.' : '4.'}+(n-.5)*5.);float er=smoothstep(uP*1.5-.35,uP*1.5-.10,s*.55+m*.5+(r-.5)*.4);float mi=smoothstep(.40,.50,s),co=smoothstep(.86,.95,s);vec3 c=mix(c0*1.1,c1*1.05,mi);c=mix(c,c1*1.2+c2*.45,co);float hd=exp(-(g-r)*11.);c+=(d1+d2*.8)*hd;float ce=exp(-r*r*9.)*pw(1.-uP,3.);c+=(d2+vec3(1.))*ce*1.4;put(c,max(max((.35+.6*mi)*er,hd*(1.-uP)),ce)*(1.-smoothstep(.6,.95,uP)),.9);}`, { a: CY, b: GD }), null, 6);
  // 하늘로 치솟는 빛기둥
  for (const [k, hot, o] of [[1, 0, 12], [0.55, 1, 13]]) K.add(grid(T, K.n(40, 22), K.n(12, 7)), K.mat(`varying vec2 q;varying float vF;void main(){q=position.xy;float a=q.x*6.28318;float w=${f3(r * (big ? 0.42 : 0.30) * k)}*(1.-smoothstep(.10,.75,uP))*ez(uP*7.)*(1.+.75*exp(-q.y*7.)+.08*sin(q.y*18.-uT*40.+a*3.));vec3 n=vec3(sin(a),0.,cos(a));vec4 m=modelViewMatrix*vec4(n.x*w,q.y*${f3(big ? 7.5 : 3.4)}*ez(uP*5.),n.z*w,1.);vec3 v=normalize(m.xyz),ax=normalize((modelViewMatrix*vec4(0.,1.,0.,0.)).xyz);vec3 vp=normalize(v-ax*dot(v,ax));vF=abs(dot(normalize(normalMatrix*n),vp));gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying float vF;void main(){float n=texture2D(tN,vec2(q.x*4.,q.y*.8-uT*3.)).a,m=texture2D(tN,vec2(q.x*7.,q.y*.5-uT*4.6)).r;float s=smoothstep(.42,.55,n*.6+m*.45);${hot ? `vec3 c=mix(d1*1.2,d2+vec3(.9),smoothstep(.2,.7,vF));float al=smoothstep(.05,.45,vF);` : `vec3 c=mix(c0*1.1,c1*1.1,s)+c2*smoothstep(.62,.75,n*.6+m*.45)*.9;float al=smoothstep(0.,.35,vF)*(.45+.5*s);`}put(c,al*smoothstep(1.,${big ? '.45' : '.2'},q.y+(m-.5)*.3)*(1.-smoothstep(.55,.85,uP)),.8);}`, { side: T.FrontSide }), null, o);
  // 얇은 막: 테두리와 금만
  K.add(new T.IcosahedronGeometry(1, K.low ? 5 : 9), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;float g=ez(uP*2.2);vec3 p=vec3(position.x,max(position.y,0.)*.68,position.z)*${f3(r)}*(.12+.90*g);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){if(vO.y<0.)discard;float f=1.-abs(dot(normalize(vN),normalize(vV)));float n=texture2D(tN,vec2(atan(vO.x,vO.z)*.955,vO.y*.8+uT*.3)).a,m=texture2D(tN,vO.xz*.8+vO.y*.5).r;float v=1.-smoothstep(.0,.05,abs(m-.5+(n-.5)*.35));put(c1*(pw(f,2.)+.15)+c2*(pw(f,5.)*.6+v*.6)+d1*v*.5,(pw(f,2.8)*.55+v*.55+exp(-vO.y*8.)*.3)*pw(1.-uP,1.8),.4);}`, { side: T.FrontSide }), null, 11);
  ring(K, r * 1.12, { life: L * 0.62, h: 0.5 + 0.35 * big, w: 0.8 + 0.1 * big, seg: 72, a: CY }); ring(K, r * 0.80, { t0: 0.07, life: L * 0.45, h: 0.25, w: 0.35, a: GD });
  bills(K, [{ k: 'star', p: [0, 0.5, 0], s: [r * 0.5, r * 1.25], l: 0.18 }, { k: 'glow', p: [0, 0.4, 0], s: [r * 0.5, r * 0.95], l: 0.38, b: 1 }, ...many(K.n(big ? 60 : 26, 14), () => ({ k: 'spark', p: [0, 0.3, 0], d: pol(R() * 6.283, r * (0.4 + 0.75 * R()), r * 0.45 * (0.3 + R())), s: 0.042 + 0.014 * big, l: L * (0.5 + 0.45 * R()), b: R() < 0.5 })), ...many(K.n(big ? 22 : 9, 6), (i) => ({ k: 'smoke', p: pol(i * 0.7, r * 0.3, 0.1), d: pol(i * 0.7 + R(), r * (0.4 + 0.4 * R()), 0.3 * R()), s: [r * 0.12, r * 0.28], t: 0.03, l: L * 0.9 }))], { g: 5, smoke: [0.09, 0.08, 0.20], a: GD, b: CY });
  glyphs(K, many(K.n(big ? 20 : 9, 6), () => ({ p: [0, 0.4, 0], d: pol(R() * 6.283, r * (0.5 + 0.55 * R()), r * 0.35 * (0.4 + R())), s: 0.15 + 0.05 * big, l: L * (0.6 + 0.35 * R()), b: R() < 0.4 })));
}
function bubbleShell(K, r) { K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;vec4 m=modelViewMatrix*vec4(position*${f3(r)}*(.85+.25*ez(uP*2.))+vec3(0.,1.,0.),1.);vN=normalMatrix*position;vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){float f=pw(1.-abs(dot(normalize(vN),normalize(vV))),2.);float m=texture2D(tN,vO.xy*.7+vO.z*.4).a;float ck=1.-smoothstep(0.,.05,abs(m-.5));put(c1*(f+.2)+c2*(ck+f*.4),(f*.8+ck*.8)*pw(1.-uP,1.4),.6);}`, { side: K.THREE.FrontSide }), null, 11); }
// 첫 사용 때 끊기지 않게 문양을 미리 그려 둔다
export const preload = (THREE) => { circTex(THREE); };
