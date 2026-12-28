// 보라매 스킬 이펙트 (three.js 0.170). 다른 *_vfx3d.js와 쓰는 방법이 같습니다. 이 파일 하나만 있으면 됩니다.
// const fx = EFFECTS.이름(THREE, { r, life, enemy, low, ... }); scene.add(fx.object);  매 프레임 if (!fx.update(t, dt)) fx.dispose();
// 1 = 바닥 한 칸, 앞 = +Z, 원점 = 발밑. [반복]은 끝낼 때 dispose(). 공통 옵션: enemy(상대 팀 색), low(가벼운 버전)
//
//   bora_shot        { kind }            쏘는 순간. 보라매 위치, +Z = 쏘는 방향
//   bora_arrow       { kind }            [반복] 날아가는 화살(모형 포함). 벽에 맞으면 dispose 하고 그 kind의 명중 이펙트
//                    kind: 'normal' 1타 | 'fire' 2타 | 'bomb' 3타 | 'magnet' 1스타파워 4타, 1가젯
//   bora_hit                             1타 명중. +Z = 화살이 날아가던 방향
//   bora_fire_hit                        2타 명중
//   bora_burn        { life:3.2, tick:1 }  화상. 상대 몸을 따라다님. fx.hits 의 t초(1, 2, 3)에 도트딜
//   bora_bomb        { r:1.8 }           3타 폭발. r = 광역 반경
//   bora_magnet_hit                      1스타파워 4타 명중
//   bora_slow        { life:1.5 }        느려짐(고철이 다리에 붙음). 상대 몸을 따라다님
//   bora_field       { r:2.8, life:2.2 } 1가젯 자기장. 0.15초부터 끌어당기기
//   bora_ult_start                       궁극기 시작 (큰 날개가 펼쳐지고 0.44초에 내리친다). bora_ult와 동시에 부르기
//   bora_ult         { life:5 } .hit()   궁극기 동안. 보라매를 따라다니고 같은 방향으로 회전(등에 날개). 쏠 때마다 .hit()
//   bora_bombmode    { life:4 }          2가젯 동안. 보라매를 따라다님
//   bora_reload      { to:{x,z} = 상대→나 }  2스타파워. 상대 위치에 두고 회전하지 않기. fx.hits[0].t초에 탄환 +1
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

// 보라매: 화살 4종 저격수. 색 [짙은, 중간, 뜨거운]
const HK = [[0.12, 0.02, 0.36], [0.85, 0.26, 1.95], [1.9, 1.2, 2.7]], FI = [[0.4, 0.02, 0], [2.2, 0.27, 0.02], [2.8, 0.95, 0.16]], BO = [[0.42, 0.11, 0], [2.3, 0.86, 0.06], [2.8, 2.0, 0.7]], MG = [[0.0, 0.08, 0.3], [0.05, 0.85, 1.95], [0.7, 1.95, 2.75]], MB = [[0.01, 0.025, 0.4], [0.10, 0.26, 2.2], [0.7, 1.2, 2.8]], WH = [[0.4, 0.42, 0.5], [1.2, 1.2, 1.35], [2.4, 2.4, 2.6]];
const KN = { normal: [HK, WH], fire: [FI, BO], bomb: [BO, FI], magnet: [MG, MB] }, KK = (o, d = 'normal') => KN[(o && o.kind) || d] || KN.normal;
const solo = (K, L, fn, t0 = 0, g = 0) => stage(K, { g, t0, L }, fn), FACE = `transpose(mat3(modelViewMatrix)/length(modelViewMatrix[0].xyz))`;
// 깃털 하나: 아래(0)에서 위(1)로
function feather(T) { const s = new T.Shape(); s.moveTo(-0.02, 0); s.quadraticCurveTo(-0.17, 0.3, -0.13, 0.7); s.lineTo(-0.085, 0.66); s.lineTo(-0.1, 0.82); s.quadraticCurveTo(-0.05, 0.96, 0.02, 1.02); s.quadraticCurveTo(0.14, 0.8, 0.12, 0.42); s.lineTo(0.07, 0.4); s.lineTo(0.09, 0.26); s.quadraticCurveTo(0.06, 0.08, 0.02, 0); s.closePath(); return new T.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.02, bevelSegments: 1 }).translate(0, 0, -0.006); }
// 화살 모형 (앞 = +Z, 촉 끝이 z = 0.62)
function arrowGeo(T, kind, foe) {
  const L = [], A = foe ? 0x9c2430 : { normal: 0x6a35c9, fire: 0xc23a12, bomb: 0x2c2b33, magnet: 0x2b2a36 }[kind], F = foe ? 0xd8404a : { normal: 0x8f5cf0, fire: 0xf0702a, bomb: 0xf2b430, magnet: 0x35b8f0 }[kind], ST = 0xd5dbe6;
  L.push([rod(T, [0, 0, -0.62], [0, 0, 0.3], 0.03, 0.03, 6), kind === 'bomb' ? 0x5a4634 : 0x3b3350], [rod(T, [0, 0, 0.2], [0, 0, 0.3], 0.05, 0.05, 8), F]);
  const fin3 = (p) => { const h = new T.Shape(); p.forEach((v, i) => h[i ? 'lineTo' : 'moveTo'](...v)); h.closePath(); return new T.ExtrudeGeometry(h, { depth: 0.022, bevelEnabled: false }).translate(0, 0, -0.011).rotateY(-Math.PI / 2); };
  for (let i = 0; i < 3; i++) L.push([fin3([[-0.6, 0.02], [-0.74, 0.15], [-0.5, 0.135], [-0.36, 0.02]]).rotateZ(i * 2.094), F], [fin3([[-0.36, 0.02], [-0.5, 0.135], [-0.44, 0.115], [-0.28, 0.02]]).rotateZ(i * 2.094), 0xf2eefc]);
  if (kind === 'bomb') { L.push([new T.SphereGeometry(0.19, 16, 12).translate(0, 0, 0.42), A], [new T.CylinderGeometry(0.196, 0.196, 0.07, 18).rotateX(Math.PI / 2).translate(0, 0, 0.42), F], [new T.ConeGeometry(0.07, 0.12, 6).rotateX(Math.PI / 2).translate(0, 0, 0.64), ST]); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; L.push([new T.SphereGeometry(0.035, 6, 5).translate(Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.52), 0xff5a3a]); } }
  else if (kind === 'magnet') L.push([null, null]);
  else { L.push([new T.ConeGeometry(0.15, 0.36, 4).scale(1, 1, 0.42).rotateX(Math.PI / 2).translate(0, 0, 0.45), kind === 'fire' ? 0xff9a3a : ST], [new T.ConeGeometry(0.17, 0.12, 4).scale(1, 1, 0.5).rotateX(-Math.PI / 2).translate(0, 0, 0.24), A]); }
  const hs = L.findIndex((e) => e[1] === null); if (hs < 0) return parts(T, L);
  L.splice(hs, 1, ...horse(T, 0.21, foe).map(([g, c]) => [g.rotateX(-Math.PI / 2).translate(0, 0, 0.47), c])); return parts(T, L);
}
// 말굽자석: 위가 둥글고 두 극이 아래(-Y)로. 왼쪽 하늘색, 오른쪽 파랑, 끝은 은색
function horse(T, k, foe) {
  const L = [], w = 0.36 * k, ca = foe ? 0xc22a38 : 0x129bdc, cb = foe ? 0x7c1c28 : 0x1c36b4;
  for (const [s, c] of [[-1, ca], [1, cb]]) { const q = []; for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 + (i / 8) * (Math.PI / 2); q.push(new T.Vector3(-s * Math.cos(a) * 0.72 * k, Math.sin(a) * 0.72 * k, 0)); } L.push([new T.TubeGeometry(new T.CatmullRomCurve3(q), 10, w * 0.62, 8), c]); L.push([new T.CylinderGeometry(w * 0.62, w * 0.62, 0.62 * k, 8).translate(s * 0.72 * k, -0.31 * k, 0), c], [new T.CylinderGeometry(w * 0.7, w * 0.7, 0.34 * k, 8).translate(s * 0.72 * k, -0.78 * k, 0), 0xb9c1cd]); }
  return L;
}
// 고철 조각 3종: 톱니바퀴, 볼트, 찌그러진 철판
const scraps = (T) => { const g = [[new T.CylinderGeometry(0.62, 0.62, 0.3, 12), 0x7d8696], [new T.CylinderGeometry(0.26, 0.26, 0.34, 8), 0x2b2d36]]; for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.push([new T.BoxGeometry(0.34, 0.28, 0.24).rotateY(-a).translate(Math.cos(a) * 0.74, 0, Math.sin(a) * 0.74), 0x7d8696]); } return [parts(T, g), parts(T, [[new T.CylinderGeometry(0.5, 0.5, 0.36, 6).translate(0, 0.6, 0), 0xa9b1bf], [new T.CylinderGeometry(0.24, 0.24, 1.2, 8).translate(0, -0.15, 0), 0x6b7382]]), parts(T, [[rbox(T, 1.5, 0.16, 1.0, 0.05), 0x575d6b], [new T.BoxGeometry(0.2, 0.3, 1.02).translate(-0.4, 0.02, 0), 0x99a1b0]])]; };
const SCRAP_FS = `b*=.45+.75*texture2D(tN,vO.xy*.6+vA.xy).a;b+=c1*.02+d1*.02;`;
// 깃털이 흩날린다
const plume = (K, n, r, { y = 0.95, up = 0.7, s = 0.42, a = HK, t0 = 0 } = {}) => toy(K, parts(K.THREE, [[feather(K.THREE), K.o.enemy ? 0xc23a46 : 0x7a45dc]]), { iA: many(n, (i) => [i / n, K.rnd(), K.rnd(), K.rnd()]).flat() }, `float e=1.-pw(1.-k,2.2),a=A.x*6.283+A.y*1.4+e*1.1,d=${f3(r)}*(.45+.55*A.z)*e;c=vec3(cos(a)*d,${f3(y)}+${f3(up)}*(A.w*1.3-.15)*e-.55*k*k,sin(a)*d);s=${f3(s)}*(.7+.5*A.y)*smoothstep(0.,.08,k)*(1.-smoothstep(.65,1.,k));P.y-=.5;R=rotAx(normalize(vec3(A.y-.5,.6,A.w-.5)),a+t*(3.+3.*A.z))*rotAx(vec3(1.,0.,0.),1.1+sin(t*7.+A.w*9.)*.5);`, { gl: 26, sp: 0.5, glow: 0.35, fs: `b*=.65+.75*smoothstep(0.,.9,vO.y);b+=vec3(.35,.3,.45)*(1.-smoothstep(.0,.022,abs(vO.x+.01)));` });
const FEA_FS = `float bar=smoothstep(.42,.5,fract(vO.y*5.5+abs(vO.x)*2.2));b=mix(b,b*.42,bar*step(.18,vO.y));b=mix(b,vec3(.9,.86,1.),smoothstep(.86,.95,vO.y));b+=vec3(.4,.34,.5)*(1.-smoothstep(.0,.018,abs(vO.x+.01)));`;
// 바닥 문양: 바깥을 겨눈 화살 n개. fe = 화살 모양, rib = 밝은 테, barb = 촉
const QUILL = (n) => `float k=a*${f3(n)}/6.28318,id=floor(k),w=(fract(k)-.5)*6.28318/${f3(n)}*r,aw=abs(w);float n1=texture2D(tN,q*1.1+.2).a;float hd=max(aw-(.975-r)*.46,.76-r),sh_=max(aw-.011,abs(r-.60)-.22),fl_=max(aw-.042,abs(r-.45+aw*.9)-.055);float ad=min(hd,min(sh_,fl_));float fe=1.-smoothstep(-.002,.008,ad);float rib=fe*smoothstep(-.016,-.002,ad);float barb=step(hd,.004);`;
const ring2 = (K, r, w = 0.03) => `(1.-smoothstep(${f3(w * 0.4)},${f3(w)},abs(r-${f3(r)})))`;

// 맹금류 날개. op(t) = 펼침 0~1, fl(t) = 날갯짓(라디안, +가 위). 날개뼈를 따라 첫째날개깃·둘째날개깃·덮깃 두 겹·꽁지깃
const WFN = (op, fl) => `float OP(float t){return ${op};}float FL(float t){return ${fl};}vec2 WB(float b,float t){float o=OP(t),f=FL(t)*o;vec2 p=vec2(.13+1.02*b*o,.46*sin(1.95*b)*o+.05);return vec2(p.x*cos(f)-p.y*sin(f),p.x*sin(f)+p.y*cos(f));}`;
const wingSet = () => { const X = []; for (const s of [-1, 1]) for (const [w, n] of [[0, 7], [1, 9], [2, 10], [3, 9]]) for (let j = 0; j < n; j++) X.push(s, j / (n - 1), (j * 0.37 + w * 0.21) % 1, w); for (let j = 0; j < 5; j++) X.push((j - 2) / 2, 0, 0.5, 4); return X; };
function wings(K, { r, op, fl, lift = '0.', out = '0.', glow = 0.35, tail = 1, order = 5 }) {
  const V = (c) => VC3(K, c), m = toy(K, parts(K.THREE, [[feather(K.THREE), 0xffffff]]), { iA: wingSet() }, `float w=A.w,j=A.y,sd=A.x,o=OP(t),f=FL(t)*o,b,an,ln,wx,z_;
  if(w<.5){b=.70+.30*j;an=mix(2.05,.62,j);ln=mix(.60,1.06,sin(3.14159*(.16+.60*j)));wx=.60;z_=.03-.012*j;}else if(w<1.5){b=.05+.70*j;an=mix(2.95,1.98,j);ln=mix(.56,.64,j);wx=1.25;z_=.0;}else if(w<2.5){b=.04+.88*j;an=mix(2.85,1.45,j);ln=.40;wx=1.75;z_=-.05;}else{b=.03+.90*j;an=mix(2.7,1.25,j);ln=.235;wx=2.3;z_=-.09;}
  vec2 bn=WB(b,t);an=an-f+(1.-o)*mix(.1,1.1,b)-(w<.5?f*.35:0.);if(w>3.5){bn=vec2(A.x*.07,-.20);sd=1.;an=3.14159-A.x*.42*o;ln=.62*o*${f3(tail)};wx=1.3;z_=-.02;}
  float lf=1.+.03*sin(t*7.+j*6.+w);ln*=${f3(r)}*lf*smoothstep(0.,.2,o);P=vec3(P.x*wx,P.y,P.z*1.6)*ln;s=1.;mat3 T_=rotAx(vec3(1.,0.,0.),.62);c=vec3(0.,1.12+${lift},-.30)+T_*vec3((w>3.5?1.:sd)*bn.x*${f3(r * 0.74)},bn.y*${f3(r * 0.74)},z_*${f3(r)});R=T_*rotAx(vec3(0.,0.,1.),-an*sd);`,
  { gl: 30, sp: 0.38, glow, order, fs: `float w=vA.w,y=clamp(vO.y,0.,1.);float n=texture2D(tN,vec2(vO.x*1.5,vO.y*.5)+vA.xy).a,ds=${out};if(n<ds)discard;vec3 lo=${V([0.012, 0.004, 0.075])},mi=${V([0.115, 0.022, 0.46])},hi=${V([0.235, 0.07, 0.66])};b=w<1.5||w>3.5?mix(lo,mi,smoothstep(.10,.85,y)):mix(lo*1.6,mix(mi,hi,(w-1.5)*.6),smoothstep(.0,.75,y));float br=smoothstep(.40,.5,abs(fract(y*3.4+abs(vO.x)*1.1)-.5));b*=1.-.38*br*step(.25,y)*step(w,1.5);b*=.8+.4*n;b=mix(b,${V([1.1, 0.85, 1.5])},smoothstep(.84,.97,y)*(w<.5?1.:w<1.5||w>3.5?.55:.16));b+=${V([0.5, 0.3, 0.8])}*(1.-smoothstep(.0,.016,abs(vO.x+.01)))*(w<1.5?.9:.18);b+=(c1*1.4+c2*.6)*(1.-smoothstep(ds,ds+.14,n))*step(.02,ds);` });
  m.material.vertexShader = m.material.vertexShader.replace('void main()', WFN(op, fl) + 'void main()'); return m;
}
export const EFFECTS = {
  // ═════ 활 쏘는 순간 (보라매 위치, +Z가 쏘는 방향) ═════
  bora_shot: (THREE, opt) => {
    const [A, B] = KK(opt), K = make(THREE, opt, { r: 1, life: 0.4, seed: 5, kind: 'normal' }, A, B), r = K.o.r, R = K.rnd;
    solo(K, 0.4, () => {
      // 활시위가 튕기며 나가는 초승달 압력파 두 겹
      K.add(grid(THREE, K.n(30, 18), 4, 2), K.mat(`varying vec2 q;varying float vS;void main(){q=position.xy;vS=position.z;float a=(q.x-.5)*2.7,g=ez(uP*(1.7-.5*vS)),R=${f3(r)}*(.34+g*(.62-.2*vS));float th=.34*(1.-uP)*sin(3.14159*q.x);float rr=R-q.y*th;gl_Position=projectionMatrix*modelViewMatrix*vec4(sin(a)*rr*1.05,.95+cos(a)*.04,.35+cos(a)*rr*.9+g*.35,1.);}`, `varying vec2 q;varying float vS;void main(){float n=texture2D(tN,vec2(q.x*1.6,q.y*.6-uT*3.)).a;float e=exp(-q.y*5.);put(mix(c1,d1,vS)*(.7+n*.6)+c2*e*.7,(e*.8+n*.35*(1.-q.y))*(1.-uP)*smoothstep(0.,.12,q.x)*smoothstep(1.,.88,q.x),.5);}`), null, 11);
      bills(K, [{ k: 'star', p: [0, 0.95, 0.75], s: [0.4, 1.1 * r], l: 0.16 }, ...many(K.n(18, 9), () => ({ k: 'spark', p: [0, 0.95, 0.6], d: [(R() - 0.5) * 0.9, 0.5 * (R() - 0.3), 0.8 + 1.5 * R()], s: 0.032, l: 0.16 + 0.18 * R(), b: R() < 0.4 })), ...many(K.n(6, 3), () => ({ k: 'smoke', p: [0, 0.8, 0.4], d: [(R() - 0.5) * 0.9, 0.2, 0.3 * R()], s: [0.12, 0.34], l: 0.34 }))], { smoke: [0.5, 0.48, 0.56] });
    });
    return fin(K);
  },
  // ═════ 날아가는 화살 [반복, +Z가 진행 방향]. kind = normal | fire | bomb | magnet ═════
  bora_arrow: (THREE, opt) => {
    const kind = (opt && opt.kind) || 'normal', [A, B] = KK(opt), K = make(THREE, opt, { r: 1, seed: 11, kind }, A, B), { r, enemy } = K.o, R = K.rnd, len = { normal: 2.1, fire: 1.5, bomb: 1.3, magnet: 1.5 }[kind];
    solo(K, 1, () => {
      toy(K, arrowGeo(THREE, kind, enemy), null, `s=${f3(r * 1.12)};c=vec3(0.,.95,0.);R=rotAx(vec3(0.,0.,1.),t*${kind === 'magnet' ? '9.' : '13.'});`, { gl: 50, sp: 1.1, glow: 0.4, order: 6, fs: kind === 'bomb' ? `b=mix(b,vec3(2.4,.25,.08),step(.8,b.r)*step(b.g,.4)*(.5+.5*sin(uT*46.)));` : kind === 'fire' ? `b+=c1*.7*smoothstep(.2,.6,vO.z);` : '' });
      // 화살을 감싸는 날카로운 바람막
      K.add(grid(THREE, K.n(22, 14), K.n(10, 6)), K.mat(`varying vec2 q;void main(){q=position.xy;float a=q.x*6.28318,v=q.y,g=min(1.,uT*9.);float w=${f3(r * (kind === 'bomb' ? 0.30 : 0.2))}*sqrt(v)*(1.+.35*v)*(1.-.45*v*v)*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*w,max(.95+sin(a)*w,.04),${f3(0.78 * r)}-v*${f3(len * r)}*g,1.);}`, `varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*2.+uT*.6,q.y*.6-uT*3.)).a,m=texture2D(tN,vec2(q.x*4.,q.y*.4-uT*4.2)).g;float st=smoothstep(.42,.8,n*.6+m*.5),e=exp(-q.y*9.),f=pw(1.-q.y,1.4);put(c0*.8+c1*(st*1.1+e)+c2*(e*.8+st*st*f*.5),e*.7+st*f*${kind === 'normal' ? '.75' : '.55'},.45);}`), null, 8);
      if (kind === 'normal') ribbon(K, many(K.n(3, 2), (i) => [i, i / 3, R(), i % 2]).flat(), 16, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+u*7.-uT*16.;return vec3(cos(a)*.15*(.3+u),.95+sin(a)*.15*(.3+u),-.3-u*${f3(len * 1.25 * r)}*min(1.,uT*8.));}`, `.05*(1.-u)`);
      if (kind === 'fire') bills(K, [...many(K.n(26, 13), () => ({ k: 'flame', p: [(R() - 0.5) * 0.12, 0.95, 0.42], d: [(R() - 0.5) * 0.4, 0.12 * R(), -1.25 - 0.8 * R()], s: [0.17, 0.27], t: R(), l: 0.2 + 0.13 * R(), b: R() < 0.25 })), ...many(K.n(16, 8), () => ({ k: 'spark', p: [0, 0.95, 0.2], d: [(R() - 0.5) * 0.9, 0.4 * R(), -1.4 * R() - 0.5], s: 0.028, t: R(), l: 0.32, b: 1 }))], { loop: 1, g: 2 });
      if (kind === 'bomb') bills(K, [...many(K.n(14, 7), () => ({ k: 'smoke', p: [0, 0.95, -0.4], d: [(R() - 0.5) * 0.3, 0.2 * R(), -0.9 * R() - 0.3], s: [0.09, 0.24], t: R(), l: 0.36 })), ...many(K.n(16, 8), () => ({ k: 'spark', p: [0, 0.98, -0.35], d: [(R() - 0.5) * 0.8, 0.6 * R(), -0.9 * R()], s: 0.034, t: R(), l: 0.2, b: R() < 0.5 }))], { loop: 1, g: 3, smoke: [0.24, 0.22, 0.24] });
      if (kind === 'magnet') ribbon(K, many(K.n(6, 4), (i) => [i, i / K.n(6, 4), R(), i % 3 === 2 ? 1 : 0]).flat(), 12, `vec3 P(float u,vec4 A,float st){float f=fract(uT*3.2+A.y),a=u*6.28318;float w=.18+.30*f;return vec3(cos(a)*w,.95+sin(a)*w,.60-f*1.5)+jit(u,A.x,st,7.)*.07;}`, `.034*(1.-fract(uT*3.2+A.y))`, { frag: `float c=exp(-y*y*12.);put(a1*1.2+a2*c*.7,c,.45);` });
      floor(K, 0.55 * r, 0.8 * r, `col=c1*.6;al=(1.-smoothstep(.1,1.,r))*.42;oc=.3;`);
    });
    return fin(K, [], true);
  },
  // ═════ 1타 명중: 꿰뚫는 느낌 (+Z가 화살이 날아가던 방향) ═════
  bora_hit: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.2, life: 0.5, seed: 7 }, HK, WH), r = K.o.r, R = K.rnd;
    solo(K, 0.5, () => {
      // 몸을 뚫고 나가는 원뿔 바람
      K.add(grid(THREE, K.n(26, 16), 6), K.mat(`varying vec2 q;void main(){q=position.xy;float a=q.x*6.28318,g=ez(uP*2.2),w=${f3(r)}*(.06+.5*q.y*g);gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*w,max(.98+sin(a)*w,.03),-.15+q.y*${f3(r * 1.55)}*g,1.);}`, `varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*3.,q.y*.5-uT*2.4)).a;float st=smoothstep(.45,.75,n);put(c1*(.6+st)+c2*exp(-q.y*5.)*.8,(exp(-q.y*5.)*.7+st*(1.-q.y)*.9)*pw(1.-uP,1.6),.45);}`), null, 12);
      ribbon(K, many(K.n(9, 6), (i) => [i, i / K.n(9, 6), R(), i % 3 === 0 ? 1 : 0]).flat(), 5, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+A.z*.5,x=ez(uP*2.),d=${f3(r)}*mix(.15+x*.55,.4+x*.75,u);return ${FACE}*vec3(cos(a)*d,sin(a)*d,.45)+vec3(0.,.98,0.);}`, `.075*sin(3.14159*pw(u,.6))*(1.-uP)`, { frag: `float c=1.-smoothstep(.1,.6,y),e=1.-smoothstep(.6,1.,y);put(a1*1.1+a2*c*.7,e,.55);` });
      plume(K, K.n(7, 4), r * 0.95, { s: 0.4 });
      bills(K, [{ k: 'star', p: [0, 0.98, 0], s: [0.45, 1.25 * r], l: 0.2 }, ...many(K.n(18, 9), () => ({ k: 'spark', p: [0, 0.98, 0], d: [(R() - 0.5) * 1.1, 0.7 * (R() - 0.3), 0.3 + 1.3 * R()], s: 0.032, l: 0.2 + 0.2 * R(), b: R() < 0.4 }))], { g: 3 });
    });
    return fin(K);
  },
  // ═════ 2타 명중: 불이 옮겨붙는다 ═════
  bora_fire_hit: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.05, life: 0.65, seed: 13 }, FI, BO), r = K.o.r, R = K.rnd;
    solo(K, 0.65, (L) => {
      ring(K, r * 1.05, { life: 0.4, h: 0.45, w: 0.7 });
      ribbon(K, many(K.n(5, 3), (i) => [i, i / K.n(5, 3), R(), i % 2]).flat(), K.n(20, 12), `vec3 P(float u,vec4 A,float st){float x=clamp(ez(uP*1.5)*1.25-u*.5,0.,1.),a=A.y*6.283+x*5.;float w=${f3(r * 0.62)}*(.55+.6*sin(3.14159*x));return vec3(sin(a)*w,.1+x*1.75,cos(a)*w);}`, `.17*sin(3.14159*u)*(1.-uP*.6)`, { frag: `float n=texture2D(tN,vec2(q.x*2.2-uT*3.,y*.5)).a,e=1.-smoothstep(.25,1.,y+(n-.5)*.9);put(a1*(.7+n*.8)+a2*e*n*.9,e*(1.-smoothstep(.55,1.,uP)),.55);` });
      bills(K, [{ k: 'star', p: [0, 0.98, 0], s: [0.5, 1.3 * r], l: 0.2, b: 1 }, ...many(K.n(18, 9), (i) => { const a = i * 2.4; return { k: 'fire', p: pol(a, 0.15, 0.7 + 0.4 * R()), d: pol(a, r * (0.3 + 0.35 * R()), 0.4 + 0.6 * R()), s: [0.2, 0.4 * r], t: 0.05 * R(), l: L * (0.6 + 0.35 * R()), b: R() < 0.1 }; }), ...many(K.n(26, 12), () => ({ k: 'spark', p: [0, 0.95, 0], d: pol(R() * 6.283, r * (0.4 + 0.8 * R()), 1.2 * R()), s: 0.032, l: 0.35 + 0.28 * R(), b: 1 }))], { g: 4 });
    });
    return fin(K);
  },
  // 화상 (상대 몸에 붙임). life초 동안 타고, 1초마다 화르륵 = 도트딜 순간
  bora_burn: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.6, life: 3.2, tick: 1, seed: 17 }, FI, BO), { r, life: L, tick } = K.o, R = K.rnd, ht = many(Math.floor(L / tick), (i) => (i + 1) * tick);
    solo(K, L, () => {
      bills(K, [...many(K.n(28, 13), (i) => { const a = i * 2.4, y = 0.15 + 1.1 * R(); return { k: 'flame', p: pol(a, r * 0.8, y), d: pol(a, -r * 0.35, 0.6 + 0.35 * R()), s: [0.30, 0.17], t: R(), l: 0.40 + 0.2 * R(), b: R() < 0.2 }; }), ...many(K.n(14, 7), () => ({ k: 'spark', p: pol(R() * 6.283, r * 0.8, 0.3 + R()), d: [(R() - 0.5) * 0.4, 0.9 + 0.5 * R(), 0], s: 0.024, t: R(), l: 0.7, b: 1 })), ...many(K.n(6, 3), () => ({ k: 'smoke', p: [(R() - 0.5) * 0.4, 1.6, 0], d: [(R() - 0.5) * 0.4, 0.8, 0], s: [0.14, 0.32], t: R(), l: 0.9 }))], { loop: 1, g: 0, smoke: [0.16, 0.13, 0.13] });
      floor(K, r * 1.35, r * 1.35, `float n=texture2D(tN,q*.6+vec2(0.,uT*.12)).a,m=texture2D(tN,q*1.4-uT*.07).r;float f=smoothstep(0.,.05,uP)*(1.-smoothstep(.88,1.,uP));float em=(1.-smoothstep(.0,.06,abs(m-.5)))*(1.-smoothstep(.4,.95,r));col=mix(vec3(.02,.008,.006),c1*1.1+c2*.4,em)+c1*(1.-smoothstep(.0,.9,r))*.25;al=max((1.-smoothstep(.35,1.,r+(n-.5)*.5))*.6,em)*f;oc=.8;`);
    });
    for (const h of ht) stage(K, { t0: h, L: 0.42 }, () => { ring(K, r * 1.5, { life: 0.36, h: 0.22, w: 0.4, seg: 30 }); bills(K, many(K.n(11, 6), (i) => { const a = i * 2.4; return { k: 'flame', p: pol(a, r * 0.5, 0.3 + 0.8 * R()), d: pol(a, r * 0.5, 0.8), s: [0.26, 0.36], l: 0.26 + 0.14 * R(), b: R() < 0.3 }; }), { g: 0 }); });
    return fin(K, ht.map((t) => ({ t, kind: 'damage' })));
  },
  // ═════ 3타 명중: 폭탄 화살 광역 폭발. r = 폭발 반경 ═════
  bora_bomb: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.8, life: 0.95, seed: 19 }, BO, FI), r = K.o.r, L = K.o.life, R = K.rnd;
    solo(K, L, () => {
      floor(K, r, r, `float n=texture2D(tN,q*.55+.2).r,m=texture2D(tN,q*1.3).a;float sec=6.28318/13.,id=floor(a/sec+.5),da=abs(a-id*sec+(n-.5)*.5*r);float sp=(1.-smoothstep(.0,.10*(1.-r)+.02,da*r))*step(r,.6+.38*hh(id+3.));float g=smoothstep(0.,.05,uP),f=1.-smoothstep(.6,1.,uP),ht=pw(1.-uP,2.);float dk=1.-smoothstep(.35,.98,r+(n-.5)*.5);float em=(1.-smoothstep(.0,.05,abs(m-.5)))*(1.-smoothstep(.2,.8,r));col=mix(vec3(.018,.013,.015),(d1*1.3+c2*.6*ht),em*ht)+c1*sp*ht*.5;al=max(max(dk*.78,sp*.7),em*ht)*g*f;oc=.95;`);
      // 터지는 순간의 햇살 칼날
      ribbon(K, many(K.n(16, 9), (i) => [i, (i + 0.4 * R()) / K.n(16, 9), R(), i % 3 === 2 ? 1 : 0]).flat(), 5, `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318,g=1.-pw(1.-clamp(uT*8.,0.,1.),3.),b=smoothstep(.05,.3,uP)*.9;float l=${f3(r)}*(.55+.42*A.z)*g,x=mix(b,1.,u)*l;return vec3(sin(a)*x,.35+x*(.25+.75*fract(A.z*5.)),cos(a)*x);}`, `${f3(r * 0.075)}*(1.-u)*(.6+A.z)*(1.-smoothstep(.15,.34,uP))`, { frag: `float c=1.-smoothstep(.05,.55,y),e=1.-smoothstep(.45,1.,y);put(a1*1.1+a2*c*.8,e,.5);` });
      bills(K, boom(K, r, L, { n: 20, core: 12, sparks: 40, b: 0.6, hi: 1.25 }), { g: 5, smoke: [0.11, 0.095, 0.105] });
      debris(K, rockGeo(THREE), fling(K, K.n(18, 9), r, { v: 7, s: 0.085, life: L, hot: 1 }), { base: [0.07, 0.065, 0.08], b2: [0.75, 0.42, 0.06], y: 0.8, g: 17, gloss: 50, spec: 0.9 });
    });
    solo(K, 0.42, () => { ring(K, r, { life: 0.38, h: 0.7, w: 0.8 }); ring(K, r * 0.8, { t0: 0.06, life: 0.34, h: 0.35, w: 0.6, a: FI });
      K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;float g=ez(uP*1.4);vec3 p=vec3(position.x,max(position.y,0.)*.8,position.z)*${f3(r * 0.98)}*(.15+.85*g);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){if(vO.y<0.)discard;float f=pw(1.-abs(dot(normalize(vN),normalize(vV))),2.4);put(c1+c2*f*.7,(f*.8+exp(-vO.y*9.)*.4)*pw(1.-uP,1.5),.3);}`, { side: THREE.FrontSide }), null, 13); });
    return fin(K, [{ t: 0, kind: 'damage', r }]);
  },
  // ═════ 자기장 화살 명중 (1스타파워 4번째 탄) ═════
  bora_magnet_hit: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.45, life: 0.75, seed: 23 }, MG, MB), { r, life: L, enemy } = K.o, R = K.rnd, IN = 0.17;
    solo(K, L, () => {
      floor(K, r, r, `float n=texture2D(tN,vec2(a*.955,r*.9+uT*1.6)).a;float g=ez(uP*5.);if(r>g)discard;float tw=a+pw(1.-r,1.4)*2.+uT*1.6,k=tw*8./6.28318,w=abs(fract(k)-.5)*2.,pole=mod(floor(k),2.);vec3 pc=mix(c1,d1,pole);float v=(1.-smoothstep(.18,.42,w+(n-.5)*.35))*smoothstep(.02,.2,r)*(1.-smoothstep(.82,.95,r));float ed=1.-smoothstep(.015,.035,abs(r-.955));col=mix(${VC3(K, [0.004, 0.009, 0.026])},pc*(.8+.5*n)+c2*.2,v);col=mix(col,c1*1.2+c2*.3,ed);al=max(.82*(1.-smoothstep(.9,1.,r)),ed)*(1.-smoothstep(.6,1.,uP));oc=.96;`);
      // 말굽자석이 머리 위에서 쿵 찍고 사라진다
      toy(K, parts(THREE, horse(THREE, 1, enemy)), null, `float g=clamp(t/.13,0.,1.);g*=g;float bo=exp(-max(t-.13,0.)*9.)*sin(max(t-.13,0.)*30.)*.16;s=.62*(.5+.5*min(1.,t*14.))*(1.-smoothstep(.70,1.,k));c=vec3(0.,mix(3.6,2.45,g)+bo,0.);R=${FACE}*rotAx(vec3(1.,0.,0.),-.28)*rotAx(vec3(0.,1.,0.),(1.-g)*4.);`, { gl: 60, sp: 1.7, glow: 0.1, order: 7, fs: `float n=texture2D(tN,vO.xy*.9+.3).a,n2=texture2D(tN,vO.xy*vec2(4.,.6)).r;b*=.55+.6*n;b=mix(b,vec3(.42,.45,.52),smoothstep(.70,.80,n2)*.55);b*=1.-.85*(1.-smoothstep(.02,.05,abs(vO.y+.60)));b*=1.-.7*(1.-smoothstep(.015,.04,abs(vO.y-.02)));float tip=smoothstep(-.60,-.95,vO.y);b+=mix(c1,d1,step(0.,vO.x))*tip*.8;` });
      // 고철이 사방에서 날아와 몸에 처박힌다
      scraps(THREE).slice(0, K.low ? 2 : 3).forEach((g) => toy(K, g, { iA: many(K.n(7, 4) * 4, () => R()) }, `float x=clamp((t-A.x*.05)/${f3(IN)},0.,1.);x*=x;float a=A.y*6.283+x*1.2,b_=max(t-${f3(IN + 0.05)},0.);float d=mix(${f3(r * 1.25)},.36,x);c=vec3(cos(a)*d,mix(.2+A.z*1.6,.45+A.z*.95,x)-b_*b_*0.,sin(a)*d);s=(.12+.07*A.w)*smoothstep(0.,.03,t)*(1.-smoothstep(.75,1.,k));R=rotAx(normalize(A.yzw-.45),(1.-x)*9.+A.x*6.);`, { gl: 40, sp: 1.3, glow: 0.08, fs: SCRAP_FS }));
      ribbon(K, many(K.n(12, 7), (i) => [i, i / K.n(12, 7), R(), i % 2]).flat(), 9, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283,x=clamp(uT/${f3(IN)}-u*.4,0.,1.),d=mix(${f3(r * 1.3)},.2,x*x);return vec3(cos(a+x)*d,.3+A.z*1.2,sin(a+x)*d);}`, `.07*(1.-u)*(1.-smoothstep(.22,.32,uP))`);
    });
    stage(K, { t0: IN, L: 0.5 }, () => {
      ring(K, r * 1.1, { life: 0.42, h: 0.6, w: 0.8 }); ring(K, r * 0.85, { t0: 0.05, life: 0.36, h: 0.3, w: 0.5, a: MB });
      ribbon(K, many(K.n(10, 6), (i) => [i, i / K.n(10, 6), R(), i % 2]).flat(), K.n(12, 8), `vec3 P(float u,vec4 A,float st){float a=A.y*6.283,b=A.z*3.1-1.2,d=u*${f3(r)}*(.6+.45*A.z)*ez(uP*3.);return vec3(cos(a)*cos(b)*d,.98+sin(b)*d*.8,sin(a)*cos(b)*d)+jit(u,A.x,st,7.)*.4*u;}`, `.075*(1.-u*.7)*(1.-uP)`);
      bills(K, [{ k: 'star', p: [0, 1, 0], s: [0.7, 1.9], l: 0.2 }, ...many(K.n(28, 13), () => ({ k: 'spark', p: [0, 0.98, 0], d: pol(R() * 6.283, r * (0.4 + 0.7 * R()), 1.2 * (R() - 0.2)), s: 0.038, l: 0.24 + 0.24 * R(), b: R() < 0.5 }))], { g: 4 });
    });
    return fin(K);
  },
  // 느려짐 (상대 몸에 붙임): 발목을 붙잡는 자석 고리
  bora_slow: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.85, life: 1.5, seed: 29 }, MG, MB), { r, life: L } = K.o, R = K.rnd, O = `smoothstep(0.,.10,uP)*(1.-smoothstep(.88,1.,uP))`;
    solo(K, L, () => {
      // 다리에 덕지덕지 달라붙은 고철. 무겁게 덜컹거린다
      scraps(THREE).forEach((g, i) => toy(K, g, { iA: many(K.n(7, 4), (j) => [(j + 0.33 * i) / K.n(7, 4), R(), R(), R()]).flat() }, `float a=A.x*6.28318+A.y*.5,o=1.-pw(1.-min(1.,t*7.),3.),dr=smoothstep(.86,1.,k);c=vec3(cos(a)*mix(1.3,${f3(r * 0.52)},o),.14+A.z*.62+abs(sin(t*9.+A.w*6.))*.03-dr*.5,sin(a)*mix(1.3,${f3(r * 0.52)},o))*vec3(1.+dr*.5,1.,1.+dr*.5);s=(.13+.07*A.w)*smoothstep(0.,.06,t)*(1.-dr);R=rotAx(vec3(0.,1.,0.),-a)*rotAx(normalize(A.yzw-.4),A.x*9.+sin(t*18.+A.y*9.)*.08);`, { gl: 40, sp: 1.3, glow: 0.05, fs: SCRAP_FS }));
      // 바닥에서 잡아당기는 자기력 띠
      ribbon(K, many(K.n(10, 6), (i) => [i, i / K.n(10, 6), R(), i % 2]).flat(), 12, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+uT*1.4+u*.7,s=sin(3.14159*u);return vec3(cos(a)*(${f3(r * 0.42)}+${f3(r * 0.62)}*s),.05+1.0*(1.-u)*(1.-u)+.12*s,sin(a)*(${f3(r * 0.42)}+${f3(r * 0.62)}*s));}`, `.055*sin(3.14159*u)*${O}`, { frag: `float f=fract(q.x*1.3-uT*2.4+vI*.31),h=pw(f,3.);float e=1.-smoothstep(.25,1.,y);put(a1*(.7+h)+a2*h*e*.6,e*(.25+h*.75),.55);` });
      floor(K, r * 1.3, r * 1.3, `float n=texture2D(tN,vec2(a*.955,r*1.2+uT*.8)).a;float kb=a*8./6.28318+uT*.35,wb=abs(fract(kb)-.5)*2.,pole=mod(floor(kb),2.);float y=fract(r*2.4+uT*1.3);float ch=(1.-smoothstep(.12,.22,abs(wb*.55+y-.75)))*smoothstep(.28,.38,r)*(1.-smoothstep(.80,.88,r));float ln=1.-smoothstep(.015,.035,abs(r-.945));vec3 pc=mix(c1,d1,pole);col=mix(${VC3(K, [0.004, 0.009, 0.026])}+pc*.10*n,pc*1.1+c2*.15,ch);col=mix(col,c1*1.2+c2*.25,ln);al=max(.80*(1.-smoothstep(.92,1.,r)),max(ch,ln))*${O};oc=.96;`);
      ribbon(K, many(K.n(4, 3), (i) => [i, i / K.n(4, 3), R(), i % 2]).flat(), 12, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+u*1.9+uT*2.;return vec3(cos(a)*${f3(r * 0.66)},.35+sin(u*9.+A.x*3.)*.2,sin(a)*${f3(r * 0.66)})+jit(u,A.x,st,8.)*.16;}`, `.04*${O}`);
    });
    return fin(K);
  },
  // ═════ 1가젯: 화살이 꽂힌 자리의 자기장. r = 끌어당기는 반경 ═════
  bora_field: (THREE, opt) => {
    const K = make(THREE, opt, { r: 2.8, life: 2.2, seed: 31 }, MG, MB), { r, life: L, enemy } = K.o, R = K.rnd, env = `smoothstep(0.,.07,uP)*(1.-smoothstep(.90,1.,uP))`;
    solo(K, L, () => {
      // 검은 바닥: 두 극의 힘줄이 소용돌이치며 빨려든다. 가장자리는 안쪽을 가리키는 화살표 띠
      floor(K, r, r, `float n=texture2D(tN,vec2(a*.955+r*.5,r*.9+uT*.9)).a,n2=texture2D(tN,vec2(a*1.91-r*.4,r*.7+uT*1.4)).r;float g=ez(uT*5.);if(r>g)discard;float tw=a+pw(1.-r,1.4)*2.1+uT*.9,k=tw*12./6.28318,id=floor(k),w=abs(fract(k)-.5)*2.;float pole=mod(id,2.);vec3 pc=mix(c1,d1,pole),ph=mix(c2,d2,pole);float in_=(1.-smoothstep(.80,.84,r));float wd=.40+.26*(n-.5);float vein=(1.-smoothstep(wd-.12,wd+.08,w))*in_*smoothstep(.02,.16,r);float core=(1.-smoothstep(.02,.16,w+(n2-.5)*.12))*in_*smoothstep(.04,.2,r);float pu=pw(.5+.5*sin(r*15.+uT*13.),4.);float dk=.86-.18*n;float kb=a*22./6.28318,wb=abs(fract(kb)-.5)*2.,y=(r-.862)/.105;float ch=(1.-smoothstep(-.05,.05,wb-y*.86))*step(0.,y)*step(y,1.);float run=.55+.45*sin(kb*1.2-uT*14.);float ed=1.-smoothstep(.006,.014,abs(r-.985));float ed2=1.-smoothstep(.004,.010,abs(r-.845));col=mix(${VC3(K, [0.004, 0.009, 0.026])},pc*(.16+.30*n)+pc*pu*.35,vein);col=mix(col,pc*(.9+pu*.8)+ph*(.15+pu*.45),core*.9);col=mix(col,c1*(.5+.9*run)+c2*run*.25,ch);col=mix(col,mix(c1,d1,step(.5,fract(a*2./6.28318+uT*.3)))*1.2+c2*.25,max(ed,ed2));col+=(c1+c2*.5)*exp(-r*9.)*.9;al=max(dk,max(max(core,ch),max(ed,ed2)))*${env};oc=.97;`);
      // 자석에 솟은 쇳가루 가시 (검은 액체 금속처럼 일렁인다)
      toy(K, new THREE.ConeGeometry(0.5, 1, K.low ? 7 : 12).translate(0, 0.5, 0).toNonIndexed(), { iA: many(K.n(64, 30), (i) => { const q = Math.sqrt((i + 0.5) / K.n(64, 30)); return [q, (i * 2.39996) % 6.28318, R(), R()]; }).flat() }, `float d=.16+A.x*${f3(r * 0.34)};float a=A.y+t*.5;float wv=.5+.5*sin(t*11.+d*7.+A.z*1.5);float h=(1.35-.95*A.x)*(.55+.55*wv+.25*A.w)*smoothstep(.02,.14,t-.06*A.x)*(1.-smoothstep(.90,1.,k));c=vec3(cos(a)*d,-.02,sin(a)*d);P=vec3(P.x*(.27+.12*A.z),P.y*h,P.z*(.27+.12*A.z));s=1.;R=rotAx(vec3(-sin(a),0.,cos(a)),(.15+.55*A.x)*-1.);`, { gl: 22, sp: 2.4, glow: 0, fs: `vec3 N=normalize(vN);b=vec3(.020,.017,.030);float ri=pw(1.-abs(dot(N,normalize(vV))),3.5);b+=mix(c1,d1,step(.5,fract(vA.y*1.9)))*(.008+ri*.38+.22*smoothstep(.80,1.,vO.y));` });
      // 거대한 말굽자석이 내려와 박힌 듯 떠서 울린다
      toy(K, parts(THREE, horse(THREE, 1, enemy)), null, `float g=min(1.,t*7.);g=1.-pw(1.-g,3.);float hum=sin(t*46.)*.018*(1.-smoothstep(.85,1.,k));s=${f3(r * 0.36)}*(.2+.8*g)*(1.-smoothstep(.92,1.,k));c=vec3(hum,mix(4.6,2.75,g)+sin(t*5.)*.07,0.);R=${FACE}*rotAx(vec3(1.,0.,0.),-.30)*rotAx(vec3(0.,1.,0.),sin(t*2.6)*.35);`, { gl: 60, sp: 1.7, glow: 0.08, order: 7, fs: `float n=texture2D(tN,vO.xy*.9+.3).a,n2=texture2D(tN,vO.xy*vec2(4.,.6)).r;b*=.55+.6*n;b=mix(b,vec3(.42,.45,.52),smoothstep(.70,.80,n2)*.55);b*=1.-.85*(1.-smoothstep(.02,.05,abs(vO.y+.60)));b*=1.-.7*(1.-smoothstep(.015,.04,abs(vO.y-.02)));float tip=smoothstep(-.60,-.95,vO.y);b+=mix(c1,d1,step(0.,vO.x))*tip*(.55+.35*sin(uT*30.));` });
      // 자석 극에서 바닥으로 쏟아지는 자기력선 (굵은 띠)
      ribbon(K, many(K.n(18, 10), (i) => [i, (i + 0.5) / K.n(18, 10), R(), i % 2]).flat(), K.n(24, 13), `vec3 P(float u,vec4 A,float st){float sd=A.w*2.-1.,a=A.y*6.28318+uT*.8;float R_=${f3(r)}*(.55+.38*A.z),e=pw(u,.8);vec3 top=vec3(sd*${f3(r * 0.25)},2.15,0.),bot=vec3(cos(a)*R_,.08,sin(a)*R_);vec3 p=mix(top,bot,e);p.y=mix(top.y,.08,u*u)+sin(3.14159*u)*(.25+.35*A.z);p.xz+=vec2(cos(a),sin(a))*sin(3.14159*u)*${f3(r * 0.16)};return p;}`, `(.035+.055*u)*${env}`, { frag: `float f=fract(q.x*1.7+uT*2.3+vI*.37),h=pw(f,4.),n=texture2D(tN,vec2(q.x*1.2+uT*1.5,y*.3+vI*.21)).a;float e=1.-smoothstep(.25,1.,y);put(a1*(.6+h*1.1+n*.4)+a2*h*e*.7,e*(.16+.35*n+h*.75)*smoothstep(0.,.06,q.x)*(1.-smoothstep(.82,1.,q.x)),.55);` });
      // 고철이 소용돌이치며 끌려와 가운데 달라붙는다
      scraps(THREE).forEach((g, i) => toy(K, g, { iA: many(K.n(12, 6) * 4, () => R()) }, `float f=fract(t*(.62+.30*A.w)+A.x),q=1.-f*f*f;float a=A.y*6.283+f*f*3.4+t*.5;float d=${f3(r * 0.95)}*q+.22;c=vec3(cos(a)*d,.18+A.z*.55*sin(3.14159*f)+.65*f*f*f,sin(a)*d);s=(.13+.09*A.z)*smoothstep(0.,.10,f)*(1.-smoothstep(.93,1.,f))*smoothstep(0.,.06,k)*(1.-smoothstep(.92,1.,k));R=rotAx(normalize(A.yzw-.45),t*(7.+5.*A.w)+A.x*6.);`, { gl: 40, sp: 1.3, glow: 0.05, fs: SCRAP_FS, order: 5 + i * 0 }));
      // 번개처럼 튀는 자기 방전 두 색
      ribbon(K, many(K.n(8, 5), (i) => [i, i / 8, R(), i % 2]).flat(), K.n(13, 8), `vec3 P(float u,vec4 A,float st){float a=floor(st*.5+A.x*7.)*2.4+A.y*6.283,d=u*${f3(r * 0.85)}*(.5+.5*hh(st+A.x));return vec3(cos(a)*d,.95*(1.-u)+.1,sin(a)*d)+jit(u,A.x,st,8.)*.5*u*(1.-u)*2.;}`, `.055*(1.-u*.6)*${env}`);
    });
    stage(K, { L: 0.5 }, () => { ring(K, r * 1.05, { life: 0.45, h: 0.8, w: 1.1, seg: 70 }); bills(K, [{ k: 'star', p: [0, 0.4, 0], s: [0.8, 2.2], l: 0.2 }, ...many(K.n(26, 12), () => ({ k: 'spark', p: [0, 0.3, 0], d: pol(R() * 6.283, r * 0.6 * R(), 0.4 + 1.6 * R()), s: 0.04, l: 0.3 + 0.25 * R(), b: R() < 0.5 }))], { g: 5 }); });
    for (const t0 of [0.45, 0.95, 1.45]) if (t0 < L - 0.4) stage(K, { t0, L: 0.42 }, () => ring(K, 0.45, { life: 0.42, h: 0.55, w: 0.5, seg: 60, from: r * 2.0, a: t0 === 0.95 ? MB : MG }));
    // 끝: 붙어 있던 고철이 쿵 떨어진다
    stage(K, { t0: L * 0.9, L: L * 0.1 }, () => bills(K, [{ k: 'star', p: [0, 0.7, 0], s: [1.8, 0.4], l: L * 0.1 }], {}));
    return fin(K, [{ t: 0.15, kind: 'pull', r }]);
  },
  // ═════ 궁극기: 매 날개가 펼쳐지며 시작 ═════
  bora_ult_start: (THREE, opt) => {
    const K = make(THREE, opt, { r: 2.1, life: 1.15, seed: 37 }, HK, WH), r = K.o.r, L = K.o.life, R = K.rnd, S = (a, b) => `smoothstep(${f3(a)},${f3(b)},t)`;
    const op = `clamp(1.-pw(1.-clamp((t-.03)/.24,0.,1.),3.)+.09*sin(3.14159*clamp((t-.03)/.24,0.,1.)),0.,1.2)`, fl = `.42*${S(0.02, 0.22)}-.86*${S(0.36, 0.47)}+.50*${S(0.52, 0.85)}`, HIT = 0.44;
    solo(K, L, () => {
      wings(K, { r, op, fl, lift: `.42*${S(0.34, 0.46)}-.42*${S(0.55, 0.95)}`, out: `max(1.-uT*9.,smoothstep(.80,1.,uP)*1.05)*.98`, glow: 0.22 });
      // 날개 끝이 그리는 빛 자취
      const tr = ribbon(K, many(8, (i) => [i, i % 4 / 3, R(), i < 4 ? 0 : 1]).flat(), K.n(18, 10), `${WFN(op, fl)}vec3 P(float u,vec4 A,float st){float t=max(uT-u*.16,0.),b=.80+.20*A.y;vec2 p=WB(b,t);float an=mix(1.5,.62,A.y)-FL(t)*1.35;p+=vec2(sin(an),cos(an))*mix(1.30,1.02,A.y)*OP(t);return vec3(0.,1.12,-.30)+rotAx(vec3(1.,0.,0.),.62)*vec3((A.w*2.-1.)*p.x*${f3(r * 0.74)},p.y*${f3(r * 0.74)},.02);}`, `.085*(1.-u)*(1.-smoothstep(.55,.9,uP))`, { a: HK, b: HK, order: 4, frag: `float c=exp(-y*y*8.),e=1.-smoothstep(.3,1.,y);put(c1*1.1+c2*c*.8,e*(1.-q.x),.4);` }); void tr;
      // 날개 뒤에서 뿜는 빛살
      ribbon(K, many(K.n(18, 10), (i) => [i, (i + 0.5) / K.n(18, 10), R(), i % 4 === 3 ? 1 : 0]).flat(), 5, `vec3 P(float u,vec4 A,float st){float a=(A.y-.5)*4.4,g=ez(uT*4.),l=${f3(r)}*(.9+.65*A.z)*g;float d=(.15+u)*l;return vec3(0.,1.05,-.42)+rotAx(vec3(1.,0.,0.),.62)*vec3(sin(a)*d,cos(a)*d*.8,.12);}`, `.10*(1.-u)*(1.-smoothstep(.25,.6,uP))`, { order: 3, frag: `float n=texture2D(tN,vec2(q.x-uT*1.5,vI*.13)).a,e=1.-smoothstep(.2,1.,y);put(a1*(.8+n*.6)+a2*e*.4,e*(.3+.5*n),.4);` });
      floor(K, r * 0.95, r * 0.95, `${QUILL(20)}float g=ez(uP*4.5),f=1.-smoothstep(.7,1.,uP);float ln2=max(${ring2(K, 0.30, 0.02)},${ring2(K, 0.34, 0.01)});fe*=step(r,g);ln2*=step(r,g);float dk=(1.-smoothstep(.55,1.,r))*.55*smoothstep(0.,.08,uP);float hot=exp(-pw((uT-${f3(HIT)})*9.,2.));col=mix(${VC3(K, [0.02, 0.008, 0.07])},c1*(.6+.5*n1+hot)+c2*(rib*.45+barb*.35+hot*.5),max(fe,ln2));al=max(dk,max(fe,ln2)*.96)*f;oc=.92;`);
      bills(K, [{ k: 'star', p: [0, 1.2, -0.2], s: [0.6, 1.9], l: 0.22 }, ...many(K.n(30, 14), () => ({ k: 'spark', p: pol(R() * 6.283, 0.5, 0.1), d: pol(R() * 6.283, r * 0.45 * R(), 1.2 + 1.8 * R()), s: 0.032, l: 0.4 + 0.4 * R(), b: R() < 0.4 }))], { g: 2 });
    });
    // 내리치는 날갯짓: 돌풍이 바닥을 휩쓴다
    stage(K, { t0: HIT, L: 0.6 }, () => {
      ring(K, r * 1.35, { life: 0.5, h: 0.75, w: 1.3, seg: 64 }); ring(K, r * 1.1, { t0: 0.06, life: 0.45, h: 0.4, w: 0.9, a: WH });
      ribbon(K, many(K.n(16, 9), (i) => [i, i / K.n(16, 9), R(), i % 3 === 0 ? 1 : 0]).flat(), K.n(16, 10), `vec3 P(float u,vec4 A,float st){float x=ez(uP*1.5),a=A.y*6.283+(u-.5)*(.9+.5*A.z)+x*.5,d=${f3(r)}*(.35+x*(.75+.25*A.z));return vec3(cos(a)*d,.12+.5*A.z*x+.10*sin(u*6.),sin(a)*d);}`, `.11*sin(3.14159*u)*(1.-uP)`, { frag: `float n=texture2D(tN,vec2(q.x*1.5-uT*2.,y*.4)).a,e=1.-smoothstep(.2,1.,y);put(a1*(.7+n)+a2*e*n*.5,e*(.35+.75*n),.45);` });
      bills(K, many(K.n(22, 11), (i) => { const a = (i / 22) * 6.283; return { k: 'smoke', p: pol(a, r * 0.35, 0.1), d: pol(a, r * (0.6 + 0.3 * R()), 0.2 * R()), s: [0.2, 0.55], l: 0.42 + 0.16 * R() }; }), { smoke: [0.42, 0.38, 0.52] });
      plume(K, K.n(18, 9), r * 1.15, { s: 0.5, up: 1.0, y: 0.8 });
    });
    return fin(K);
  },
  // 궁극기 5초 동안 (몸에 붙임): 화살이 끝없이 돌고, 바닥 깃이 하나씩 사라져 남은 시간이 보인다
  bora_ult: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.05, life: 5, seed: 41 }, HK, WH), { r, life: L } = K.o, R = K.rnd, uS = { value: -9 }; let now = 0; const O = `smoothstep(0.,.3,uT)*(1.-smoothstep(uL-.25,uL,uT))`;
    solo(K, L, () => {
      // 시작 연출의 큰 날개가 사라질 때(0.95초) 작은 날개가 남아 계속 퍼덕인다. 쏠 때마다 움찔
      const w = wings(K, { r: r * 1.12, op: `(.90*smoothstep(.92,1.18,t)+.06*sin(t*3.2))*(1.-smoothstep(uL-.22,uL,t))`, fl: `.10+.13*sin(t*3.2+.6)-.38*exp(-max(t-uS,0.)*7.)*step(uS,t)`, out: `0.`, glow: 0.22, tail: 0.7 }); w.material.vertexShader = w.material.vertexShader.replace('attribute vec4 iA', 'uniform float uS;attribute vec4 iA').replace(/^([\s\S]*?)float OP\(/, (x) => x); w.material.uniforms.uS = uS;
      const m = toy(K, arrowGeo(THREE, 'normal', K.o.enemy), { iA: many(6, (i) => [i / 6, R(), i % 2, R()]).flat() }, `float g=${O},h=exp(-max(t-uS,0.)*8.)*step(uS,t);float a=A.x*6.28318+t*2.6;float w=${f3(r * 0.98)}*(1.6-.6*g)+h*.18;c=vec3(cos(a)*w,.70+.16*sin(a*2.+t*1.5)+.12*(A.z-.5),sin(a)*w);s=.72*g;R=rotAx(vec3(0.,1.,0.),-a)*rotAx(vec3(1.,0.,0.),-.12)*rotAx(vec3(0.,0.,1.),t*6.);`, { gl: 46, sp: 1, glow: 0.5 }); m.material.vertexShader = m.material.vertexShader.replace('attribute vec4 iA', 'uniform float uS;attribute vec4 iA'); m.material.uniforms.uS = uS;
      ribbon(K, many(6, (i) => [i, i / 6, R(), i % 2]).flat(), 14, `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+uT*2.6-.22-u*.75,w=${f3(r * 0.98)};return vec3(cos(a)*w,.70+.16*sin(a*2.+uT*1.5),sin(a)*w);}`, `.075*(1.-u)*${O}`);
      const fl = floor(K, r * 1.4, r * 1.4, `${QUILL(20)}float id2=mod(id+20.,20.);float on=clamp((1.-uP)*20.-id2,0.,1.);float h=exp(-max(uT-uS,0.)*6.)*step(uS,uT);float ln2=max(${ring2(K, 0.30, 0.02)},${ring2(K, 0.34, 0.01)});float bl=uP>.8?.65+.35*sin(uT*18.):1.;float dk=(1.-smoothstep(.6,1.,r))*.5;vec3 hot=c1*(.65+.4*n1+h)+c2*(rib*.45+barb*.3+h*.4);col=mix(${VC3(K, [0.02, 0.008, 0.07])},mix(${VC3(K, [0.10, 0.05, 0.24])},hot,on),fe);col=mix(col,c1+c2*(.2+h),ln2);al=max(dk,max(fe*bl,ln2)*.95)*${O};oc=.92;`); fl.material.uniforms.uS = uS; fl.material.fragmentShader = fl.material.fragmentShader.replace('varying vec2 q;', 'uniform float uS;varying vec2 q;');
      bills(K, many(K.n(16, 8), () => ({ k: 'spark', p: pol(R() * 6.283, r * 0.9, 0.1), d: [0, 1.2 + 0.7 * R(), 0], s: 0.026, t: R(), l: 0.8, b: R() < 0.3 })), { loop: 1, g: 0 });
    });
    stage(K, { t0: L - 0.3, L: 0.3 }, () => plume(K, 8, r * 1.2, { s: 0.42 }));
    const e = fin(K), up = e.update; e.update = (t, d) => up((now = t), d); e.hit = () => { uS.value = now; }; return e;
  },
  // ═════ 2가젯: 폭탄 화살만 나가는 동안 (몸에 붙임) ═════
  bora_bombmode: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.95, life: 4, seed: 43 }, BO, FI), { r, life: L } = K.o, R = K.rnd, O = `smoothstep(0.,.25,uT)*(1.-smoothstep(uL-.25,uL,uT))`;
    solo(K, L, () => {
      const T = THREE, b = [[new T.SphereGeometry(0.2, 16, 12), 0x26252d], [new T.CylinderGeometry(0.207, 0.207, 0.075, 20), K.o.enemy ? 0xc9404a : 0xf2b430], [rod(T, [0, 0.17, 0], [0, 0.27, 0], 0.07, 0.06, 8), 0x9aa3b2], [rod(T, [0, 0.27, 0], [0.06, 0.36, 0], 0.018, 0.016, 5), 0xd9c39a]];
      toy(K, parts(T, b), { iA: many(4, (i) => [i / 4, R(), R(), 0]).flat() }, `float g=${O};float a=A.x*6.28318+t*1.9,w=${f3(r)}*(1.5-.5*g);c=vec3(cos(a)*w,.88+abs(sin(t*4.+A.x*9.))*.14,sin(a)*w);s=.95*g;R=rotAx(vec3(0.,1.,0.),-t*2.4)*rotAx(vec3(0.,0.,1.),sin(t*5.+A.y*6.)*.25);`, { gl: 50, sp: 1.3, glow: 0.15, fs: `b+=c1*.5*pw(.5+.5*sin(uT*7.+vA.x*9.),6.);` });
      bills(K, [0, 1, 2, 3].flatMap((j) => many(K.n(6, 3), () => { const dt = R(), a = (j / 4) * 6.283; return { k: 'spark', p: [0, 1.27, 0], d: pol(R() * 6.283, 0.26, 0.22 * R()), s: 0.026, t: dt, l: 0.2, b: R() < 0.5 }; })), { loop: 1, g: 2 }).visible = true;
      // 바닥: 경고 줄무늬 고리. 줄어드는 도화선 = 남은 시간
      floor(K, r * 1.4, r * 1.4, `float n=texture2D(tN,q*.9).a,b_=step(.76,r)*step(r,.95),s=step(.5,fract(a*14./6.28318+r*3.2-uT*.35));float aa=fract(a/6.28318+1.),on=step(aa,1.-uP);float ln=${ring2(K, 0.7)};float tip=exp(-pw(abs(aa-(1.-uP))*22.,2.))*exp(-pw((r-.7)*14.,2.));float bl=uP>.8?.65+.35*sin(uT*18.):1.;col=mix(vec3(.03,.026,.03),c1*(.55+.35*n),s);col=mix(col,mix(vec3(.12,.1,.09),c1+c2*.3,on),ln);col+=(d1+c2)*tip;al=max(max(b_*.88,ln),tip)*bl*${O};oc=.92;`);
    });
    stage(K, { L: 0.4 }, () => { ring(K, r * 1.7, { life: 0.36, h: 0.4, w: 0.6 }); bills(K, [{ k: 'star', p: [0, 1, 0], s: [0.6, 1.6], l: 0.22 }], {}); });
    return fin(K);
  },
  // ═════ 2스타파워: 마지막 탄을 맞힌 상대(원점)에서 to = {x,z}(나와의 차이)로 화살이 되돌아와 탄환 회복 ═════
  bora_reload: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.95, seed: 47 }, HK, WH), R = K.rnd, { T, D, g } = K, tf = 0.38;
    solo(K, tf + 0.14, () => {
      toy(K, arrowGeo(THREE, 'normal', K.o.enemy), null, `float x=clamp(t/${f3(tf)},0.,1.);x=x*x*(3.-2.*x);float h=sin(3.14159*x);c=vec3(h*.5,1.+h*1.15,x*${f3(D)});s=1.*smoothstep(0.,.06,t)*(1.-smoothstep(${f3(tf)},${f3(tf + 0.1)},t));R=rotAx(vec3(1.,0.,0.),-cos(3.14159*x)*.75)*rotAx(vec3(0.,0.,1.),t*20.);`, { gl: 46, sp: 1.1, glow: 0.6 });
      ribbon(K, many(3, (i) => [i, i / 3, R(), i % 2]).flat(), K.n(20, 12), `vec3 P(float u,vec4 A,float st){float x=clamp(uT/${f3(tf)}-u*.55,0.,1.);x=x*x*(3.-2.*x);float h=sin(3.14159*x),a=A.y*6.283+u*8.;return vec3(h*.5+cos(a)*.10,1.+h*1.15+sin(a)*.10,x*${f3(D)});}`, `.09*(1.-u)*(1.-smoothstep(.8,1.,uP))`);
    }, 0, g);
    stage(K, { x: T.x, z: T.z, t0: tf, L: 0.55 }, () => {
      ring(K, 1.15, { life: 0.42, h: 0.3, w: 0.5 }); plume(K, K.n(5, 3), 0.85, { s: 0.36, y: 1.1 });
      floor(K, 1.1, 1.1, `${QUILL(12)}float gg=ez(uP*4.),f=1.-smoothstep(.4,1.,uP);fe*=step(r,gg);float ln2=${ring2(K, 0.27)};col=mix(${VC3(K, [0.16, 0.05, 0.42])}*(.7+.6*n1),${VC3(K, [0.5, 0.26, 1.1])},barb);col=mix(col,c1+c2*.3,ln2);al=max(fe*.88,ln2)*f;oc=.9;`);
      bills(K, [{ k: 'star', p: [0, 1.15, 0], s: [0.5, 1.5], l: 0.22 }, ...many(K.n(18, 9), () => ({ k: 'spark', p: pol(R() * 6.283, 0.6, 0.1), d: [0, 1.3 + 0.7 * R(), 0], s: 0.03, l: 0.42, b: R() < 0.4 }))], { g: 0 });
    });
    return fin(K, [{ t: tf, kind: 'ammo' }]);
  },
};
function VC3(K, c) { return `vec3(${K.base(c).map(f3).join(',')})`; }
// 미리보기용 화살 모형 (정점 색, 앞 = +Z)
export const arrowGeometry = (THREE, kind = 'normal', enemy) => { const g = arrowGeo(THREE, kind, enemy); g.setAttribute('color', g.getAttribute('gC')); return g; };
