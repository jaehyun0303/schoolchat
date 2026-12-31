// 심연의 암흑 보스 "블랙홀" (three.js 0.170, 외부 파일·조명·후처리 필요 없음)
// 사용: import { EFFECTS } from './abyss_boss_vfx3d.js';
//   const boss = EFFECTS.abyss_boss(THREE, { r: 1.3, y: 3.0, hp: 1, appear: true, low: false });
//   scene.add(boss.object); boss.object.position.set(x, 0, z);
//   매 프레임: if (!boss.update(t, dt)) boss.dispose();   (t = 소환된 뒤 흐른 초. false는 쓰러지는 연출까지 끝났다는 뜻)
// 옵션: r = 검은 구의 반지름(칸, 캐릭터 키 1.9칸 기준), y = 구의 중심 높이(r의 2.2배 이상 권장), hp = 처음 체력 비율, appear = 등장 연출(1.5초), low = 디벗용 가볍게
//   원반까지 합친 크기는 반지름 r의 약 2.1배. 맞는 판정은 r의 1.3배 구로 잡으면 보이는 것과 맞는다
// 부르는 것
//   boss.setHp(0~1)              체력 비율. 45% 아래부터 원반이 찢어지고 금이 가기 시작해 8%에서 가장 심하다 (부드럽게 바뀐다)
//   boss.hit({x, y, z}, power)   맞았을 때. 공격이 날아온 자리(보스 발밑 기준), power 0~1 = 피해 크기. 밀림·물결·파편까지 알아서 나온다. 연타는 0.08초에 한 번 정도로 묶기
//   boss.cast(초)                스킬 쓰기 직전. 원반이 빨라지고 밝아진다
//   boss.die()                   쓰러질 때. boss.T = { implode 1.55 꺼지기 시작, burst 2.35 폭발, end 5.6 끝 }. 폭발 순간에 화면 흔들림과 보상 떨어뜨리기
//   boss.appear() 등장 다시 재생, boss.center() 지금 구의 중심 {x, y, z}(보스 발밑 기준, 스킬이 나가는 자리로 쓰기), boss.dead
// 보스 안쪽은 진짜 검은색이라 원래 있던 보스 모델은 숨기면 된다. 배경이 비치지 않게 깊이도 가린다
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

// 심연의 암흑 보스: 빛이 휘는 블랙홀. 푸른빛(달) + 보랏빛(심연)
const BLU = [[0.02, 0.05, 0.36], [0.14, 0.56, 2.2], [1.15, 1.9, 2.75]], VIO = [[0.10, 0.012, 0.34], [0.74, 0.17, 1.95], [1.85, 0.95, 2.7]];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
function drive(K, e, names, fn) {
  const U = {}, T = K.THREE; for (const [k, n] of Object.entries(names)) U[k] = { value: n === 3 ? new T.Vector3() : 0 };
  const D = Object.entries(names).map(([k, n]) => `uniform ${n === 3 ? 'vec3' : 'float'} ${k};`).join('');
  for (const o of K.group.children) { const m = o.material; Object.assign(m.uniforms, U); m.vertexShader = D + m.vertexShader; m.fragmentShader = D + m.fragmentShader; }
  const set = (t) => { const v = fn(t); for (const k in names) if (names[k] === 3) U[k].value.set(...v[k]); else U[k].value = v[k]; }, up = e.update; set(0); e.update = (t, dt) => { set(t); return up(t, dt); }; return e;
}
const shardGeo = (T) => { const g = new T.OctahedronGeometry(1, 0); g.scale(0.42, 1, 0.3); return g; };
const BR = `float n=texture2D(tN,vec2(q.x*1.3-uT*1.4,y*.35+vI*.29)).a,m=texture2D(tN,vec2(q.x*3.1-uT*2.4,q.y*.45+vI*.17)).r;float w=y+(n-.5)*.6+(m-.5)*.3;float bo=1.-smoothstep(.55,.85,w),co=1.-smoothstep(.05,.30,w);`;

/* 블랙홀 본체. 화면을 보는 판 하나에서 빛의 길을 한 걸음씩 구부려 계산한다 (어느 방향에서 봐도 입체) */
function hole(K, r, Y) {
  const T = K.THREE, RS = r / 2.6, N = K.low ? 30 : 60;
  // 뒤에 있는 것을 가려 주는 검은 공
  K.add(new T.SphereGeometry(1, 28, 20), K.mat(`void main(){vec3 p=position*${f3(r * 0.90)}*zG+zW+vec3(0.,${f3(Y)},0.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`, `void main(){gl_FragColor=vec4(0.,0.,0.,1.);}`, { solid: true, side: T.FrontSide }), null, -1);
  return K.add(new T.PlaneGeometry(2, 2), K.mat(`varying vec3 vRo,vP;void main(){vec3 C=(modelMatrix*vec4(zW+vec3(0.,${f3(Y)},0.),1.)).xyz;float sc=length(modelMatrix[0].xyz)*${f3(RS)}*max(zG,.002);vec3 d=cameraPosition-C;float D=length(d);d/=D;float B=6.3*sc,Q=B*D/sqrt(max(D*D-B*B,.12*B*B));vec3 rt=normalize(cross(vec3(0.,1.,0.),d)+vec3(1e-5,0.,0.)),up=cross(d,rt);vec3 w=C+(rt*position.x+up*position.y)*Q;vRo=(cameraPosition-C)/sc;vP=(w-C)/sc;vec4 c=projectionMatrix*viewMatrix*vec4(w,1.),s=projectionMatrix*viewMatrix*vec4(w+d*sc*2.6,1.);c.z=s.z/s.w*c.w;gl_Position=c;}`,
    `varying vec3 vRo,vP;
vec4 disk(vec3 q,vec3 v,vec3 Nn){float r=length(q);if(r<1.9||r>5.7)return vec4(0.);vec3 e1=normalize(cross(Nn,vec3(.01,.02,1.))),e2=cross(Nn,e1);float u=atan(dot(q,e2),dot(q,e1))/6.28318,w=u+.42*log(r);
 float n1=texture2D(tN,vec2(w*3.-zA*.55,r*.42)).a,n2=texture2D(tN,vec2(w*5.-zA*1.0,r*1.1+.4)).r,n3=texture2D(tN,vec2(w-zA*.28,r*.16+.3)).g,st=texture2D(tN,vec2(w*2.-zA*.7,r*2.6)).a,s2=texture2D(tN,vec2(w*4.-zA*.9,r*5.3)).g;
 float in_=smoothstep(2.0,2.35,r),ou=1.-smoothstep(3.7,5.55,r+(n1-.5)*1.5);float f=n1*.42+n2*.22+st*.30+s2*.18;float de=in_*ou*(.30+.95*smoothstep(.36,.66,f));
 float tt=mix(-.35,.44,zD)+zE*.55;float cut=n3*.65+n1*.45;de*=smoothstep(tt-.05,tt+.12,cut);float hotEdge=(1.-smoothstep(tt+.10,tt+.24,cut))*step(.02,zD+zE);
 float k=1.-smoothstep(2.1,5.3,r);vec3 mv=cross(Nn,q)/r;float g=1.+.62*dot(mv,-normalize(v));float dop=g*g*g;
 vec3 C1=mix(c1,d1*1.15,zD*.65),C2=mix(c2,d2,zD*.6);vec3 c=mix(d0*1.2+d1*.30,C1,smoothstep(.05,.55,k+(n2-.5)*.4));c=mix(c,C2*1.25,smoothstep(.72,1.15,k+(f-.5)*.7));float fl=smoothstep(.40,.72,f);c*=(.13+1.05*fl*fl+.55*pw(fl,5.)+.16*k*k)*mix(1.,dop,.92)*(1.+zH*1.2+zC*.8);c+=C2*hotEdge*.55*in_*ou;
 return vec4(c,clamp(de*1.15,0.,.97));}
void main(){float e=.10*sin(uT*36.)*zH+.02*sin(uT*23.)*zD;vec3 sq=vec3(1.-e*.5,1.+e,1.-e*.5);vec3 ro=vRo/sq,rd=normalize(vP/sq-ro);float b=dot(ro,rd),di=b*b-dot(ro,ro)+38.;if(di<0.)discard;
 vec3 p=ro+rd*max(-b-sqrt(di),0.),v=rd,h=cross(p,v);float h2=dot(h,h),im=sqrt(h2);vec3 Nn=normalize(mat3(modelMatrixF)*zN);p+=v*fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5)*.06;
 vec3 col=vec3(0.);float A=0.,rm=99.,s0=dot(p,Nn);bool cap=false;
 for(int i=0;i<${N};i++){float r2=dot(p,p),r=sqrt(r2);rm=min(rm,r);if(r<1.03){cap=true;break;}if(r>6.2&&dot(p,v)>0.)break;float dt=clamp((r-.80)*${K.low ? '.36' : '.20'},.045,${K.low ? '1.3' : '.8'});v-=1.5*h2*p/(r2*r2*r)*dt;vec3 np=p+v*dt;float s1=dot(np,Nn);
  if(s0*s1<0.&&A<.985){vec4 k=disk(mix(p,np,s0/(s0-s1)),v,Nn);col+=(1.-A)*k.rgb*k.a;A+=(1.-A)*k.a;}p=np;s0=s1;}
 vec3 C1=mix(c1,d1*1.15,zD*.65),C2=mix(c2,d2,zD*.6);
 if(cap||rm<1.35){float cz=0.;vec2 sp=vec2(dot(vP,normalize(cross(vec3(0.,1.,0.),vRo))),vP.y);float a=texture2D(tN,sp*.115+.2).a,c=texture2D(tN,sp*.23+a*.10+.6).g,l=abs(a-.5),l2=abs(c-.5);float need=smoothstep(.15,1.,zD);cz=(1.-smoothstep(0.,.012+.035*need,l))*smoothstep(.62,.30,texture2D(tN,sp*.06+.4).r+.32-need*.42)+(1.-smoothstep(0.,.02,l2))*smoothstep(.55,1.,need)*.6;cz*=need*(.75+.25*sin(uT*9.+a*20.));
  float im2=smoothstep(1.6,2.6,length(sp));vec3 in_=C1*cz*1.1+C2*cz*cz*.55+d0*.10*im2*(1.+zH*4.);col+=(1.-A)*in_;A=1.;}
 else{float g=exp(-abs(im-2.64)*(9.-3.*zH)),g2=exp(-max(im-2.6,0.)*1.7);col+=(1.-A)*(C2*g*(.85+zH*1.2+zC*.8)+C1*g2*(.10+.35*zH+.22*zC+.10*zD)*(1.-smoothstep(3.6,5.8,im)));float au=.80*exp(-max(im-2.6,0.)*.85)*(1.-smoothstep(3.6,6.0,im))*(1.-zE*.6);A+=(1.-A)*max(au,g*.8);}
 gl_FragColor=vec4(tm(col),clamp(A,0.,1.));}`.replace('mat3(modelMatrixF)', 'mat3(1.)')), null, 6);
}
// 중심으로 빨려 드는 자리. 반지름 비율 x(1 바깥 → 0 중심)
const orbitGL = (r, Y) => `vec3 inw(float x,float a,float tilt,float R0){float R=mix(${f3(r * 0.55)},R0,x)*zI;vec3 e=vec3(cos(a),0.,sin(a));vec3 p=e*R;p.y=p.x*zN.x*-1.-p.z*zN.z+tilt*R;return p*zG+zW+vec3(0.,${f3(Y)},0.);}`;

export const EFFECTS = {
  /* ═════ 보스 본체 [반복]. 옵션 r = 검은 구의 반지름(칸), y = 중심 높이, hp = 처음 체력(0~1) ═════ */
  abyss_boss: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.3, y: 3.0, hp: 1, seed: 71, appear: false }, BLU, VIO), { r, y: Y } = K.o, R = K.rnd, box = new THREE.Group(), kids = [];
    // 바닥: 빛을 빨아들이는 소용돌이
    floor(K, r * 2.75, r * 2.75, `float th=a/6.28318,lr=log(max(r,.02));float n=texture2D(tN,vec2(th*2.+lr*.55+zA*.10,lr*.45+zA*.16)).a,m=texture2D(tN,vec2(th*5.+lr*1.1+zA*.16,lr*.9+zA*.30)).r;float s=smoothstep(.50,.78,n*.6+m*.5),ed=1.-smoothstep(.50,1.,r+(n-.5)*.45);float arms=pw(.5+.5*sin(a*3.+lr*5.5+zA*2.2),5.)*smoothstep(.12,.35,r);vec3 C1=mix(c1,d1,zD*.7);col=vec3(.004,.006,.018)+(C1*.26*s+d1*.12*n)*ed*(.6+zH+zC)+(C1*.55+c2*.05)*arms*s*1.1;col*=smoothstep(.02,.30,r);float cr=1.-smoothstep(.0,.035,abs(texture2D(tN,q*.42+.3).a-.5));col+=(C1*1.3+d2*.35)*cr*smoothstep(.25,1.,zD)*(1.-r);al=ed*(.86+.14*s)*min(zG,1.);oc=1.;`, { y: 0.03, order: 1 });
    hole(K, r, Y);
    // 떠도는 검은 파편. 안쪽으로 갈수록 길게 늘어나며 삼켜진다
    { const n = K.n(34, 16); K.add(shardGeo(THREE), K.mat(`attribute vec4 iA,iB;varying vec3 vN,vV,vO;varying float vX;${orbitGL(r, Y)}void main(){float k=fract(iA.x+uT*iB.x*(1.+1.6*zD)),x=1.-pw(k,1.8);x=mix(x,1.25,zH*.35*iB.y);float a=iA.y*6.28318+zA*(.55+.5*iB.y)+4.2*(1.-x);vX=x;vec3 c=inw(x,a,(iA.z-.5)*.62,${f3(r * 2.15)}+iB.y*${f3(r * 0.75)}),c2_=inw(max(x-.03,0.),a+.03,(iA.z-.5)*.62,${f3(r * 2.15)}+iB.y*${f3(r * 0.75)});vec3 d=normalize(c2_-c+1e-5);float stv=1.-smoothstep(.12,.55,x);mat3 S=rotAx(normalize(iB.wzy-.45),uT*(.6+iB.z*1.6)+iB.w*6.28);vec3 P=S*position,N=S*normal;P+=d*dot(P,d)*stv*3.4;float s=iA.w*smoothstep(0.,.10,k)*smoothstep(.0,.16,x)*min(zG,1.)*(1.-zE*.4);vO=position;vN=normalMatrix*N;vec4 m=modelViewMatrix*vec4(c+P*s,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vN,vV,vO;varying float vX;void main(){float n=texture2D(tN,vO.xy*.7+vO.z).a;vec3 b=mix(vec3(.030,.030,.070),vec3(.085,.075,.17),n);vec3 c=shade(vN,vV,b,26.,.55);float f=1.-max(dot(normalize(vN),normalize(vV)),0.);float h=1.-smoothstep(.15,.75,vX);vec3 C1=mix(c1,d1,zD*.7);c+=C1*(pw(f,2.5)*.5+h*.9)+c2*h*h*.5+C1*smoothstep(.07,.0,abs(n-.5))*(.35+zD*.9);gl_FragColor=vec4(tm(c),1.);}`, { solid: true }), { iA: many(n, (i) => [R(), i / n + 0.1 * R(), R(), r * (0.06 + 0.13 * R() * R() + (i % 7 === 0 ? 0.08 : 0))]).flat(), iB: many(n, () => [0.05 + 0.07 * R(), R(), R(), R()]).flat() }, 4); }
    // 빨려 드는 빛 실
    ribbon(K, many(K.n(16, 8), (i) => [i, i / 16, R(), i % 3 === 0 ? 1 : 0]).flat(), K.n(30, 16), `${orbitGL(r, Y)}vec3 P(float u,vec4 A,float st){float k=fract(A.z+uT*(.20+.16*A.z)*(1.+zD)),x=clamp(1.-pw(clamp(k*1.25-u*.28,0.,1.),1.5),0.,1.);float a=A.y*6.28318+zA*.5+5.4*(1.-x)*(1.-x*.3);return inw(x,a,(fract(A.z*7.3)-.5)*.75,${f3(r * 2.4)}+${f3(r * 0.9)}*fract(A.z*3.7));}`, `${f3(r * 0.075)}*(1.-u)*smoothstep(0.,.16,u)*(.6+.9*A.z)*smoothstep(0.,.12,fract(A.z+uT*(.20+.16*A.z)*(1.+zD)))*min(zG,1.)`, { frag: BR + `float f=(1.-q.x);put(mix(mix(c0,d0,step(.5,vB))*1.1,a1*.8,bo)+a2*co*f*.55,bo*f*.85,.55);`, order: 7 });
    // 바닥에서 끌려 올라가는 가루
    ribbon(K, many(K.n(22, 10), (i) => [i, i / 22 + 0.03 * R(), R(), i % 2]).flat(), 9, `vec3 P(float u,vec4 A,float st){float k=fract(A.z*3.1+uT*(.16+.2*A.z)*(1.+zD*.8+zC)),x=clamp(k-u*.07,0.,1.);float R=mix(${f3(r * 2.5)}*(.45+.6*fract(A.z*5.7)),${f3(r * 0.4)},pw(x,1.7))*zI,a=A.y*6.28318+zA*.22+x*3.4;return vec3(cos(a)*R,.06+pw(x,1.5)*${f3(Y - r * 0.55)},sin(a)*R)+zW*x;}`, `${f3(r * 0.030)}*(1.-u*.8)*(.5+A.z)*(1.-smoothstep(.88,1.,fract(A.z*3.1+uT*(.16+.2*A.z)*(1.+zD*.8+zC))))*min(zG,1.)`, { frag: `float c=1.-smoothstep(.1,.5,y),e=1.-smoothstep(.55,1.,y);put(mix(a1,a2,c)*.9,e*(1.-q.x)*.8,.4);`, order: 8 });
    // 체력이 적을 때: 위아래로 새는 빛기둥과 번개
    ribbon(K, [0, 1, 0, 0, 1, -1, 0.4, 0, 2, 1, 0.7, 1, 3, -1, 0.9, 1], K.n(26, 14), `vec3 P(float u,vec4 A,float st){float w=(sin(u*5.-uT*9.+A.z*9.)+.6*sin(u*9.-uT*15.+A.z*4.))*u*${f3(r * 0.10)};vec3 ax=normalize(zN)*A.y;return ax*(${f3(r * 0.55)}+u*${f3(r * 2.5)}*zJ)+vec3(w,0.,w*.6)+zW+vec3(0.,${f3(Y)},0.);}`, `${f3(r * 0.46)}*zJ*min(zG,1.)*(.30+.70*sin(3.14159*pw(u,.6)))*(A.w>.5?.45:1.)`, { frag: `float n=texture2D(tN,vec2(q.x*.8-uT*2.2,q.y*.4+vI*.3)).a,m=texture2D(tN,vec2(q.x*2.3-uT*4.2,q.y*.8+vI*.5)).r;float w=y+(n-.5)*.9;float g=1.-smoothstep(.25,.95,w),c=1.-smoothstep(.02,.28,w+(m-.5)*.3);float e=(1.-smoothstep(.35,1.,q.x+(n-.5)*.4))*smoothstep(0.,.05,q.x);put(d1*g*.8+mix(c2,d2,.5)*c*.95,(g*.55+c*.5)*e*zJ,.35);`, order: 7 });
    ribbon(K, many(K.n(9, 5), (i) => [i, i / 9, R(), i % 2]).flat(), K.n(22, 13), `vec3 P(float u,vec4 A,float st){float id=st+A.x*13.,a=hh(id)*6.28318,b=(hh(id*1.7)-.5)*2.4,l=.6+1.5*hh(id*2.3);float g=a+(u-.5)*l;vec3 n=vec3(cos(g)*cos(b),sin(b+(u-.5)*l*.6),sin(g)*cos(b));vec3 j=jit(u,A.x,st,7.)*.55+jit(u,A.x+3.,st,16.)*.22;return (n*(1.05+.22*sin(3.14159*u))+j*sin(3.14159*u))*${f3(r)}*zG+zW+vec3(0.,${f3(Y)},0.);}`, `${f3(r * 0.050)}*step(hh(st*1.3+A.x*7.),zD*.75+zH*.6)*(.3+.7*sin(3.14159*u))`, { rate: 13, frag: `float c=1.-smoothstep(.10,.30,y),g=(1.-smoothstep(.2,1.,y));put(mix(a1,a2*1.2+vec3(.3),c),max(c,g*.45),.5);`, order: 9 });
    const e = fin(K, [], true), upd = e.update, dis = e.dispose; box.add(K.group);
    const S = { hp: clamp(K.o.hp), d: 0, h: 0, c: 0, cT: -1, k: [0, 0, 0], v: [0, 0, 0], n: [0, 0], nv: [0, 0], A: 0, t: 0, die: -1, app: K.o.appear ? 0 : -1, burst: 0 }, DT = { implode: 1.55, burst: 2.35, end: 5.6 };
    const kid = (f) => { f.object.position.y = 0; box.add(f.object); kids.push({ f, t: S.t }); return f; };
    drive(K, e, { zG: 1, zD: 1, zH: 1, zE: 1, zA: 1, zI: 1, zJ: 1, zC: 1, zW: 3, zN: 3 }, () => { const t = S.t, D = S.d; let G = 1, E = 0, I = 1, J = sm(0.45, 1, D) * (0.55 + 0.45 * Math.sin(t * 5) * Math.sin(t * 13)), sh = 0;
      if (S.app >= 0) { const x = clamp(S.app / 1.5); G = x < 1 ? 1 - Math.pow(1 - x, 3) * (1 + 2.2 * x) : 1; I = 1 + 1.6 * Math.pow(1 - x, 2); }
      if (S.die >= 0) { const x = S.die; E = 0.25 * sm(0.2, DT.implode, x) + 0.75 * sm(DT.implode + 0.1, DT.implode + 0.6, x); sh = 0.09 * sm(0, 1, x); J = Math.max(J, sm(0.15, 0.7, x) * (1 - sm(DT.implode, DT.implode + 0.35, x)) * (0.8 + 0.2 * Math.sin(x * 60))); G = (1 + 0.16 * sm(0.4, DT.implode, x)) * (1 - Math.pow(clamp((x - DT.implode) / 0.6), 2.4)); I = Math.max(0.02, 1 - sm(DT.implode - 0.25, DT.implode + 0.55, x)); if (x > DT.burst - 0.18) G = 0; }
      const f = 0.10 * Math.sin(t * 1.1), q = (s, w) => Math.sin(t * s + w) * (0.035 * D + sh);
      return { zG: Math.max(0, G), zD: S.die >= 0 ? Math.max(D, sm(0, 0.8, S.die)) : D, zH: S.h, zE: E, zA: S.A, zI: I, zJ: J, zC: S.c, zW: [S.k[0] + q(31, 1), S.k[1] + f + q(37, 2), S.k[2] + q(29, 3)], zN: (() => { const a = 0.085 + 0.05 * Math.sin(t * 0.5) + S.n[0] + D * 0.10 * Math.sin(t * 2.7), b = 0.17 + 0.07 * Math.sin(t * 0.37 + 0.6) + S.n[1] + D * 0.12 * Math.sin(t * 3.3 + 1), l = Math.hypot(b, 1, a); return [b / l, 1 / l, a / l]; })() }; });
    const drv = e.update;
    Object.assign(e, { object: box, T: DT, life: Infinity,
      // k = 남은 체력 비율 0~1. 40% 아래부터 불안정해진다
      setHp(k) { S.hp = clamp(k); },
      // from = 공격이 날아온 자리 {x, y, z}(보스 기준), power 0~1
      hit(from, power = 0.5) { if (S.die >= 0) return; const p = from || { x: 0, y: Y, z: 3 }, dx = p.x || 0, dy = (p.y ?? Y) - Y, dz = p.z ?? 3, l = Math.hypot(dx, dy, dz) || 1, w = 0.5 + power; S.h = Math.min(1, S.h * 0.5 + 0.55 + 0.45 * power); S.v[0] -= dx / l * 3.4 * w; S.v[1] -= dy / l * 2.4 * w; S.v[2] -= dz / l * 3.4 * w; S.nv[0] += (dz / l) * 5.5 * w; S.nv[1] -= (dx / l) * 5.5 * w; kid(EFFECTS.abyss_hit(THREE, { r, y: Y, power, dx: dx / l, dy: dy / l, dz: dz / l, low: K.o.low })); },
      // 스킬을 쓰기 직전 힘을 모으는 모습. sec = 길이
      cast(sec = 0.8) { S.cT = S.t + sec; },
      appear() { S.app = 0; S.die = -1; S.burst = 0; S.pt = 0; },
      die() { if (S.die < 0) { S.die = 0; S.h = 1; } }, get dead() { return S.die >= 0; }, get dying() { return S.die; },
      center() { return { x: S.k[0], y: Y + S.k[1], z: S.k[2] }; },
      update(t, dt) { const d = Math.min(0.05, dt === undefined ? Math.max(0, t - S.t) : Math.max(0, dt)); S.t = t;
        const want = 1 - sm(0.08, 0.45, S.hp); S.d += (want - S.d) * (1 - Math.exp(-d * 3)); S.h *= Math.exp(-d * 4.6); S.c += ((t < S.cT ? 1 : 0) - S.c) * (1 - Math.exp(-d * 9)); S.A += d * (0.62 + 0.75 * S.d + 1.5 * S.c + 1.2 * S.h + (S.die >= 0 ? 2.4 * sm(0, DT.implode, S.die) + 4 * sm(DT.implode, DT.burst, S.die) : 0));
        for (let i = 0; i < 3; i++) { S.v[i] += (-S.k[i] * 95 - S.v[i] * 9) * d; S.k[i] += S.v[i] * d; } for (let i = 0; i < 2; i++) { S.nv[i] += (-S.n[i] * 60 - S.nv[i] * 4.5) * d; S.n[i] = clamp(S.n[i] + S.nv[i] * d, -0.7, 0.7); }
        if (S.app >= 0) { S.app += d; if (S.app > 1.6) S.app = -1; }
        if (S.die >= 0) { S.die += d; if (!S.pt && S.die >= DT.burst - 0.42) { S.pt = 1; kid(EFFECTS.abyss_point(THREE, { r, y: Y, low: K.o.low })); } if (!S.burst && S.die >= DT.burst) { S.burst = 1; kid(EFFECTS.abyss_burst(THREE, { r, y: Y, low: K.o.low })); } }
        drv(t, d); K.group.visible = !(S.die >= 0 && S.burst);
        for (const k of [...kids]) if (!k.f.update(t - k.t, d)) { k.f.dispose(); kids.splice(kids.indexOf(k), 1); }
        return !(S.die >= 0 && S.die > DT.end); },
      dispose() { kids.forEach((k) => k.f.dispose()); kids.length = 0; dis(); box.clear(); box.removeFromParent(); } });
    e.update(0, 0); return e;
  },
  // ═════ 맞는 순간 (보스의 hit()이 알아서 부른다) ═════
  abyss_hit: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.3, y: 3, power: 0.5, dx: 0, dy: 0, dz: 1, life: 0.95, seed: 1 + Math.floor(Math.random() * 9000) }, BLU, VIO), { r, y: Y, power: p, dx, dy, dz } = K.o, R = K.rnd, w = mix(0.75, 1.25, p), H = [dx * r * 1.02, Y + dy * r * 1.02, dz * r * 1.02], V3 = (v) => `vec3(${v.map(f3).join(',')})`, sph = () => { const a = R() * 6.283, z = R() * 2 - 1, q = Math.sqrt(1 - z * z); return [Math.cos(a) * q, z, Math.sin(a) * q]; }, out = (k) => { const s = sph(); return [dx * k + s[0] * 0.85, dy * k + s[1] * 0.85 + 0.12, dz * k + s[2] * 0.85]; };
    stage(K, { L: 0.95 }, () => {
      bills(K, [{ k: 'star', p: H, s: [r * 0.7 * w, r * 1.7 * w], l: 0.20 }, { k: 'glow', p: H, s: [r * 0.5 * w, r * 1.15 * w], l: 0.35 }, ...many(K.n(26, 12), (i) => ({ k: 'spark', p: H, d: out(1.1).map((v) => v * r * (0.7 + 0.8 * R()) * w), s: r * 0.032, l: 0.35 + 0.25 * R(), b: i % 3 === 0 }))], { g: 1.2, order: 12 });
      // 튀어 나갔다가 다시 빨려 드는 조각
      const n = K.n(15, 8); K.add(shardGeo(THREE), K.mat(`attribute vec4 iA,iB;varying vec3 vN,vV;varying float vK;void main(){float k=clamp(uT/(.60+.30*iB.x),0.,1.);vK=k;vec3 H=${V3(H)},O=vec3(0.,${f3(Y)},0.);vec3 a=H+iA.xyz*${f3(r * 1.15 * w)};float o=1.-pw(1.-min(k*2.1,1.),3.),b=pw(clamp((k-.42)/.58,0.,1.),2.2);vec3 pk=mix(H,a,o)-O;float g=b*(2.4+iB.y*1.4);mat2 m2=mat2(cos(g),sin(g),-sin(g),cos(g));pk.xz=m2*pk.xz;pk*=1.-b*.92;vec3 d=normalize(pk);mat3 S=rotAx(normalize(iB.yzw-.4),uT*(9.+iB.x*9.));vec3 P=S*position;P+=d*dot(P,d)*b*2.6;float s=iA.w*(1.-smoothstep(.90,1.,k))*min(1.,k*20.);vN=normalMatrix*(S*normal);vec4 m=modelViewMatrix*vec4(O+pk+P*s,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
        `varying vec3 vN,vV;varying float vK;void main(){vec3 c=shade(vN,vV,vec3(.05,.05,.12),26.,.6);float h=pw(1.-vK,2.)+smoothstep(.6,1.,vK);float f=1.-max(dot(normalize(vN),normalize(vV)),0.);gl_FragColor=vec4(tm(c+c1*(h*.8+pw(f,2.)*.6)+c2*h*h*.45),1.);}`, { solid: true }), { iA: many(n, () => [...out(1.0), r * (0.07 + 0.10 * R()) * w]).flat(), iB: many(n * 4, () => R()) }, 5);
      // 맞은 자리에서 구를 타고 번지는 물결
      K.add(orbGeo(K), K.mat(`varying vec3 vO,vN,vV;void main(){vO=position;vec4 m=modelViewMatrix*vec4(position*${f3(r * 1.06)}+vec3(0.,${f3(Y)},0.),1.);vN=normalMatrix*position;vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vO,vN,vV;void main(){float a=acos(clamp(dot(normalize(vO),${V3([dx, dy, dz])}),-1.,1.))/3.14159,k=ez(uT/.55);float n=texture2D(tN,vO.xy*.5+vO.z*.4).a;float d=a-k*1.05+(n-.5)*.10;float l=1.-smoothstep(0.,.045,abs(d)),t=smoothstep(-.42,0.,d)*step(d,0.),l2=1.-smoothstep(0.,.03,abs(d+.16));float f=1.-smoothstep(.45,1.,uT/.55);float cr=(1.-smoothstep(0.,.05,abs(texture2D(tN,vO.xy*.45+vO.z*.7).g-.5)))*t;put(c1*(l+t*.35+l2*.7+cr)+c2*(l*.7+cr*.5),(l*.9+t*.28+l2*.5+cr*.8)*f,.35);}`, { side: THREE.FrontSide }), null, 9);
      ribbon(K, many(K.n(11, 6), (i) => [i, (i + 0.6 * R()) / 11, R(), i % 3 === 0 ? 1 : 0]).flat(), 8, `vec3 P(float u,vec4 A,float st){vec3 n=${V3([dx, dy, dz])},e1=normalize(cross(n,vec3(.02,1.,.01))),e2=cross(n,e1);float a=A.y*6.28318,k=mix(max(uT*5.-.5,.10),1.,u)*ez(uT*7.)*(.6+.8*A.z)*${f3(r * 1.25 * w)};return ${V3(H)}+(e1*cos(a)+e2*sin(a))*k+n*(.10+k*.25);}`, `${f3(r * 0.075 * w)}*(1.-u)*(.5+.7*A.z)*(1.-smoothstep(.16,.34,uT))`, { frag: `float c=1.-smoothstep(.12,.42,y),e=1.-smoothstep(.6,.95,y);put(mix(a1*1.1,a2+vec3(.4),c),e,.7);`, order: 13 });
    });
    return fin(K);
  },
  // 꺼진 뒤의 고요: 바늘 끝만 한 빛 하나 (die()가 알아서 부른다)
  abyss_point: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.3, y: 3, life: 0.46, seed: 5 }, BLU, VIO), { r, y: Y } = K.o, R = K.rnd;
    stage(K, { y: Y, L: 0.46 }, () => { bills(K, [{ k: 'star', p: [0, 0.06, 0], s: [r * 1.5, r * 0.22], l: 0.44 }, { k: 'star', p: [0, 0.06, 0], s: [r * 0.12, r * 0.7], t: 0.24, l: 0.22, b: 1 }], { g: 0, order: 15 });
      ribbon(K, many(K.n(20, 10), (i) => [R() * 6.283, R() * 1.7 - 0.85, R(), i % 3 === 0 ? 1 : 0]).flat(), 8, `vec3 P(float u,vec4 A,float st){float q=sqrt(1.-A.y*A.y);vec3 d=vec3(cos(A.x)*q,A.y,sin(A.x)*q);float k=pw(clamp(1.-uT/(.22+.2*A.z),0.,1.),1.5);return d*(k*(1.+u*.5))*${f3(r * 2.6)};}`, `${f3(r * 0.04)}*sin(3.14159*u)*step(uT,.22+.2*A.z)`, { frag: `float c=1.-smoothstep(.1,.6,y);put(mix(a1,a2,c),(1.-smoothstep(.6,1.,y)),.5);`, order: 12 }); });
    return fin(K);
  },
  // ═════ 쓰러질 때의 마지막 폭발 (보스의 die()가 알아서 부른다) ═════
  abyss_burst: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.3, y: 3, life: 3.3, seed: 93 }, BLU, VIO), { r, y: Y } = K.o, R = K.rnd, sph = () => { const a = R() * 6.283, z = R() * 2 - 1, q = Math.sqrt(1 - z * z); return [Math.cos(a) * q, z, Math.sin(a) * q]; };
    stage(K, { y: Y, L: 0.7 }, () => bills(K, [{ k: 'star', p: [0, 0.06, 0], s: [r * 1.2, r * 5.6], l: 0.30 }, { k: 'star', p: [0, 0.06, 0], s: [r * 0.6, r * 2.6], l: 0.22, b: 1 }, { k: 'glow', p: [0, 0.06, 0], s: [r * 1.0, r * 2.4], l: 0.45 }], { g: 0, order: 15 }));
    // 구 모양으로 퍼지는 충격파
    stage(K, { y: Y, L: 0.75 }, () => K.add(orbGeo(K), K.mat(`varying vec3 vO,vN,vV;void main(){vO=position;float g=ez(uP*1.15);vec4 m=modelViewMatrix*vec4(position*${f3(r * 4.2)}*mix(.08,1.,g),1.);vN=normalMatrix*position;vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vO,vN,vV;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));float n=texture2D(tN,vO.xy*.5+vO.z*.3+uT*.2).a;float e=pw(f,5.),g=pw(f,2.)*n;float o=1.-smoothstep(.30,1.,uP+(n-.5)*.3);put(mix(c1,d1,n*.6)*(g+.2)+c2*e*1.1,(e*.95+g*.55)*o,.35);}`, { side: THREE.FrontSide }), null, 9));
    // 부서진 원반이 고리로 날아간다
    stage(K, { y: Y, L: 1.3 }, () => { const m = floor(K, r * 5.2, r * 5.2, `float g=ez(uP*1.05)*.94+.03;float n=texture2D(tN,vec2(a*.955+r*.8,r*1.2-uT*.6)).a,m=texture2D(tN,vec2(a*2.546,r*2.6-uT)).r;float d=r-g+(n-.5)*.07;float l=1.-smoothstep(0.,.030,abs(d)),t=smoothstep(-.42*(1.-uP*.4),0.,d)*step(d,0.);float s=smoothstep(.42,.75,n*.6+m*.5);float o=1.-smoothstep(.45,1.,uP);col=mix(d0+d1*.5,c1*1.1,t)*(.5+s)+c2*(l*1.1+s*t*t*.7);al=(l+t*s*.95)*o*step(r,1.);oc=.6;`, { y: 0, order: 10 }); m.userData.t = 1; });
    K.group.children[K.group.children.length - 1].rotation.set(0.33, 0, -0.18);
    // 사방으로 뻗는 빛줄기
    stage(K, { y: Y, L: 0.85 }, () => ribbon(K, many(K.n(22, 12), (i) => { const s = sph(); return [Math.atan2(s[2], s[0]), s[1], R(), i % 3 === 0 ? 1 : 0]; }).flat(), 12, `vec3 P(float u,vec4 A,float st){float q=sqrt(max(1.-A.y*A.y,0.));vec3 d=vec3(cos(A.x)*q,A.y*.8,sin(A.x)*q);float h=ez(uP*1.6),k=mix(max(uP*1.6-.35,0.),h,u);return d*k*${f3(r * 3.9)}*(.55+.6*A.z);}`, `${f3(r * 0.17)}*(1.-u*.9)*smoothstep(0.,.22,u)*(.4+.8*A.z)*(1.-smoothstep(.35,.95,uP))`, { frag: `float n=texture2D(tN,vec2(q.x*.9-uT*2.,vI)).a;float c=1.-smoothstep(.05,.40,y),e=1.-smoothstep(.45,1.,y+(n-.5)*.5);put(mix(a1*1.05,a2+vec3(.35),c),e*.9,.55);`, order: 12 }));
    // 남은 성운
    stage(K, { y: Y, t0: 0.03, L: 2.4 }, () => bills(K, many(K.n(38, 18), (i) => { const s = sph(), d = r * (1.2 + 2.0 * R()); return { k: i % 3 === 0 ? 'fire' : 'smoke', p: s.map((v) => v * r * 0.55), d: [s[0] * d, s[1] * d * 0.75, s[2] * d], s: [r * 0.45, r * (0.95 + 0.55 * R())], t: 0.05 * R(), l: 1.1 + 1.1 * R(), b: i % 2 }; }), { g: 0, smoke: [0.13, 0.15, 0.50], order: 8, push: 0.2 }));
    // 별가루가 천천히 떠오른다
    stage(K, { t0: 0.1, L: 3.2 }, () => ribbon(K, many(K.n(46, 22), (i) => [i, R(), R(), i % 3 === 0 ? 1 : 0]).flat(), 5, `vec3 P(float u,vec4 A,float st){float k=clamp(uP*1.1-A.z*.1,0.,1.),a=A.y*6.28318+k*1.1+fract(A.z*9.1),R=${f3(r * 3.2)}*sqrt(fract(A.z*17.3))*ez(k*3.2)+.1;return vec3(cos(a)*R,${f3(Y)}+(fract(A.z*31.7)-.5)*${f3(r * 3)}*ez(k*3.)-(1.-k)*0.+k*k*${f3(r * 1.5)}-u*.10,sin(a)*R);}`, `${f3(r * 0.045)}*(.4+.9*fract(A.z*5.3))*(1.-smoothstep(.55,1.,uP+.3*A.y-.15))*(.6+.4*sin(uT*7.+A.x*3.))`, { frag: `float x=q.x*2.-1.;float d=length(vec2(x,q.y));float c=1.-smoothstep(.1,.45,d),g=pw(max(1.-d,0.),2.);put(a1*g+a2*c*1.1,max(c,g*.6),.3);`, order: 11 }));
    // 검은 유리 파편과 바닥에 남는 자국
    stage(K, { L: 1.6 }, () => debris(K, shardGeo(THREE), fling(K, K.n(30, 15), r * 3.6, { v: 5.5, s: r * 0.16, life: 1.5, min: 0.35, hot: 1.4 }), { base: [0.04, 0.04, 0.10], y: Y, g: 9, spin: 9, gloss: 30, spec: 0.7 }));
    stage(K, { t0: 0.12, L: 0.9 }, () => ring(K, r * 4.2, { life: 0.85, h: 0.5, w: r * 1.0 }));
    stage(K, { L: 3.3 }, () => floor(K, r * 2.9, r * 2.9, `float lr=log(max(r,.02)),n=texture2D(tN,vec2(a*.3183+lr*.55,lr*.45)).a,m=texture2D(tN,q*.55+.2).a;float g=smoothstep(0.,.06,uP),f=1.-smoothstep(.70,1.,uP);float ed=1.-smoothstep(.45,.98,r+(n-.5)*.5);float sp=pw(.5+.5*sin(a*3.+lr*5.5),4.)*smoothstep(.45,.7,n+.15);float cr=1.-smoothstep(.0,.05,abs(m-.5+(n-.5)*.25));float h=pw(1.-uP,1.6);col=vec3(.006,.008,.022)+(c1*1.15+c2*.3*h)*max(cr*(1.-r),sp*ed)*h*1.3+d1*.25*h*ed;al=ed*.88*g*f;oc=1.;`, { order: 1 }));
    return fin(K);
  },
};
