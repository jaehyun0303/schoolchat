// 디톡 레이서 "용 카트" 전용 부스터 (three.js 0.170, 외부 파일·조명·후처리 필요 없음)
// 사용: import { EFFECTS } from './dragon_boost_vfx3d.js';
//   const fx = EFFECTS.dragon_boost(THREE, { own: 내가_운전하는_카트인가, low: 느린_기기인가, anchors });
//   kart.add(fx.object);   // 카트에 붙는 것: 카트를 감싸는 불의 용, 배기구 불꽃, 눈빛, 바람
//   scene.add(fx.world);   // 길에 남는 것: 날개 끝 불꽃 자국, 뒷바퀴 불길 (카트가 아니라 scene에)
//   매 프레임, 카트를 움직인 다음: if (!fx.update(t, dt)) fx.dispose();   (t = 부스터를 켠 뒤 흐른 초)
//   부스터가 끝나는 순간 fx.end() 한 번 → 1.15초 동안 마무리한 뒤 update가 false. 도중에 또 켜면 새로 만들지 말고 fx.again()
// 모습: 켜면 배기구에서 번진 불이 꼬리 → 몸 → 머리로 타오르며 카트를 감싸 불의 용이 된다 (0.4초). 포효한 뒤 부스터 내내 카트와 한 몸이고, end()에서 불티로 흩어진다
// own: true  = 내 화면. 길이 보이게 용을 옅게, 날개를 살짝 좁게   /   false = 남이 보는 화면. 또렷하게
// 좌표: 카트 길이 4.4, 앞 = +Z, 바닥 = 0 기준. 카트가 이보다 크거나 작으면 size(배율). 카트 모델이 -Z를 앞으로 쓰면 fx.object를 담는 그룹을 만들어 y로 180도 돌린다
//   anchors: { exhaust: [[x, y, z], [x, y, z]], eyes: [[..], [..]], tips: [[날개 끝], [..]], wheels: [[뒷바퀴 바닥], [..]] }  (카트 기준, 빼면 기본값)
// 카트 모델에 쓰는 값 (매 프레임)
//   fx.wing()  0 접힘 ~ 1 펴짐 (펴질 때 살짝 튕긴다)     → 날개 뼈 회전
//   fx.heat()  0~1                                      → 몸의 주황 선 emissiveIntensity 0.6 + 4.2 * heat, 날개 막 0.05 + 1.5 * heat
//   fx.eye()   0~2 (켜는 순간 번쩍)                      → 눈 emissiveIntensity 0.8 + 4 * eye
//   fx.shake() 0~0.9 화면 흔들림, fx.fov() 더할 시야각(도)  → 둘 다 내 카트일 때만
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

// 불의 용: 진홍 → 주황 → 황금. [짙은, 중간, 뜨거운]
const BL = [[0.30, 0.008, 0.0], [2.55, 0.42, 0.02], [2.95, 1.75, 0.36]], RO = [[0.44, 0.05, 0.0], [2.8, 1.05, 0.08], [3.0, 2.4, 1.0]];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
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


/* ───── 모양 만들기: 단면을 이어 붙이는 몸통(loft)과 굽은 관(tube) ───── */
export function shaper(T) {
  const P = [], A = [], J = [], I = []; const V = (x, y, z) => new T.Vector3(x, y, z); let n = 0;
  const put = (x, y, z, part, u, v, w, j) => { P.push(x, y, z); A.push(part, u, v, w); J.push(j); return n++; };
  const strip = (rows, nr) => { for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < nr; k++) { const a = rows[i][k], b = rows[i][k + 1], c = rows[i + 1][k], d = rows[i + 1][k + 1]; I.push(a, b, c, b, d, c); } };
  return {
    P, A, J, I, V, put,
    // secs = [{z, w 폭, t 위, b 아래, x}], e = 각진 정도, bump(a, z) = 돌기
    loft(secs, { nr = 20, e = 0.85, part = 0, j = 0, bump = null, span = () => 0 } = {}) { const pw = (x) => Math.sign(x) * Math.pow(Math.abs(x), e); strip(secs.map((s) => Array.from({ length: nr + 1 }, (_, k) => { const a = k / nr * 6.283185, c = pw(Math.cos(a)), q = pw(Math.sin(a)), m = bump ? 1 + bump(a, s.z) : 1, mid = (s.t + s.b) / 2, h = (s.t - s.b) / 2; return put((s.x || 0) + c * s.w * m, mid + q * h * m, s.z, part, k / nr, s.z, span(s), j); })), nr); },
    tube(pts, rad, { nr = 8, part = 1, j = 0, flat = 1, seg = 0 } = {}) { const c = new T.CatmullRomCurve3(pts.map((p) => V(...p))), m = seg || pts.length * 4, fr = c.computeFrenetFrames(m), rows = []; for (let i = 0; i <= m; i++) { const u = i / m, p = c.getPointAt(u), r = typeof rad === 'function' ? rad(u) : rad * (1 - u); rows.push(Array.from({ length: nr + 1 }, (_, k) => { const a = k / nr * 6.283185, v = p.clone().addScaledVector(fr.normals[i], Math.cos(a) * r).addScaledVector(fr.binormals[i], Math.sin(a) * r * flat); return put(v.x, v.y, v.z, part, u, k / nr, 0, j); })); } strip(rows, nr); },
    sheet(f, nu, nv, { part = 2, j = 0 } = {}) { const rows = []; for (let i = 0; i <= nu; i++) rows.push(Array.from({ length: nv + 1 }, (_, k) => { const p = f(i / nu, k / nv); return put(p[0], p[1], p[2], part, i / nu, k / nv, p[3] || 0, j); })); strip(rows, nv); },
    build() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('ax', new T.Float32BufferAttribute(A, 4)); g.setAttribute('aj', new T.Float32BufferAttribute(J, 1)); g.setIndex(I); g.computeVertexNormals(); return g; },
  };
}
const lerp3 = (a, b, k) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k);
/* 날개 한쪽: 위팔 → 아래팔 → 손목에서 뻗는 손가락 넷 + 사이의 막 */
export function wingShape(S, s, { root, elbow, wrist, tips, tail, r = 0.13, scal = 0.20, q = 1 }) {
  const m = (p) => [p[0] * s, p[1], p[2]], nv = q > 0.7 ? 6 : 4, nu = q > 0.7 ? 8 : 5;
  S.tube([root, lerp3(root, elbow, 0.5), elbow, lerp3(elbow, wrist, 0.5), wrist].map(m), (u) => r * (1.15 - 0.55 * u), { part: 4, nr: 8, seg: 12 });
  S.tube([wrist, lerp3(wrist, [wrist[0], wrist[1] + 0.5, wrist[2] + 0.35], 0.6), [wrist[0] - 0.05, wrist[1] + 0.55, wrist[2] + 0.75]].map(m), r * 0.75, { nr: 6, seg: 6 });
  const bow = (t, k) => [0, Math.sin(Math.PI * t) * k, 0];
  tips.forEach((p, i) => { S.tube([0, 0.33, 0.66, 1].map((t) => { const a = lerp3(wrist, p, t), b = bow(t, 0.16); return m([a[0], a[1] + b[1], a[2]]); }), (u) => r * 0.62 * (1 - 0.88 * u), { nr: 6, seg: 9 }); });
  const edge = (A, B, o) => S.sheet((t, v) => { const a = lerp3(o, A, t), b = lerp3(o, B, t), c = lerp3(a, b, v), cut = 1 - scal * Math.sin(Math.PI * v) * Math.pow(t, 2.2), p = lerp3(o, c, cut), y = Math.sin(Math.PI * t) * 0.16 - Math.sin(Math.PI * v) * t * 0.14; return [p[0] * s, p[1] + y, p[2]]; }, nu, nv);
  for (let i = 0; i < tips.length - 1; i++) edge(tips[i], tips[i + 1], wrist);
  // 팔과 몸 사이의 막
  const L = tips[tips.length - 1]; S.sheet((t, v) => { const top = v < 0.5 ? lerp3(wrist, elbow, v * 2) : lerp3(elbow, root, v * 2 - 1), bot = lerp3(L, tail, v), c = lerp3(top, bot, t * (1 - 0.16 * Math.sin(Math.PI * v) * t)); return [c[0] * s, c[1] - Math.sin(Math.PI * v) * t * 0.1, c[2]]; }, nu, nv + 2);
}
/* ───── 불의 용. 머리가 +Z, 등뼈가 -Z로 뻗는다 (길이 약 11, 날개폭 약 13) ───── */
function dragonGeo(T, q) {
  const S = shaper(T), nr = q > 0.7 ? 20 : 12, g = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
  // 머리 위쪽
  const top = [[-0.45, 0.33, 0.36, -0.34], [-0.15, 0.40, 0.44, -0.33], [0.12, 0.47, 0.50, -0.22], [0.36, 0.47, 0.50, -0.10], [0.58, 0.40, 0.42, -0.06], [0.82, 0.31, 0.31, -0.05], [1.08, 0.27, 0.25, -0.06], [1.32, 0.265, 0.25, -0.09], [1.52, 0.23, 0.25, -0.13], [1.64, 0.15, 0.17, -0.15], [1.69, 0.02, 0.05, -0.10]];
  S.loft(top.map(([z, w, t, b]) => ({ z, w, t, b })), { nr, e: 0.80, bump: (a, z) => { const s = Math.abs(Math.cos(a)), u = Math.sin(a); return (u > 0 ? 0.26 * g(s, 0.72, 0.20) * g(z, 0.52, 0.26) : 0) - 0.16 * g(s, 0.95, 0.16) * g(u, 0.12, 0.22) * g(z, 0.62, 0.16) + (u > 0 ? 0.22 * g(s, 0.55, 0.20) * g(z, 1.50, 0.10) : 0) + 0.14 * g(s, 1, 0.2) * g(z, 0.10, 0.20); } });
  // 아래턱
  S.loft([[-0.12, 0.30, -0.12, -0.40], [0.12, 0.36, -0.14, -0.42], [0.45, 0.30, -0.15, -0.37], [0.85, 0.23, -0.16, -0.33], [1.20, 0.20, -0.16, -0.33], [1.42, 0.16, -0.15, -0.34], [1.53, 0.02, -0.19, -0.26]].map(([z, w, t, b]) => ({ z, w, t, b })), { nr: Math.ceil(nr * 0.7), e: 0.8, j: 1 });
  for (const s of [-1, 1]) {
    // 이빨
    for (let i = 0; i < 6; i++) { const z = 0.72 + i * 0.15, w = 0.255 - i * 0.012, k = i === 5 ? 1.7 : i === 3 ? 1.3 : 0.85; S.tube([[s * w, -0.04, z], [s * w * 1.02, -0.11 * k, z + 0.02], [s * w * 0.95, -0.19 * k, z + 0.01]], 0.040, { part: 1, nr: 5, seg: 3 }); if (i < 5) S.tube([[s * w * 0.84, -0.17, z + 0.07], [s * w * 0.88, -0.09, z + 0.08], [s * w * 0.84, -0.02 - 0.05 * (i === 4), z + 0.08]], 0.034, { part: 1, nr: 5, seg: 3, j: 1 }); }
    // 눈
    S.tube([[s * 0.335, 0.235, 0.80], [s * 0.405, 0.265, 0.66], [s * 0.435, 0.315, 0.50]], (u) => 0.062 * Math.sin(Math.PI * clamp(u * 0.94 + 0.03)), { part: 3, nr: 8, seg: 7 });
    // 뿔 (카트의 금색 뿔과 같은 흐름)
    S.tube([[s * 0.24, 0.40, 0.16], [s * 0.36, 0.72, -0.30], [s * 0.52, 0.98, -0.95], [s * 0.60, 1.30, -1.65], [s * 0.55, 1.78, -2.20]], (u) => 0.135 * Math.pow(Math.max(0, 1 - u), 0.8), { part: 1, nr: 9, seg: 18 });
    S.tube([[s * 0.42, 0.24, 0.02], [s * 0.66, 0.38, -0.34], [s * 0.86, 0.46, -0.82], [s * 0.94, 0.66, -1.18]], 0.085, { part: 1, nr: 7, seg: 9 });
    S.tube([[s * 0.42, -0.02, 0.02], [s * 0.66, -0.04, -0.28], [s * 0.84, -0.02, -0.72]], 0.075, { part: 1, nr: 7, seg: 7 }); S.tube([[s * 0.32, -0.30, 0.10], [s * 0.48, -0.44, -0.14], [s * 0.58, -0.50, -0.50]], 0.060, { part: 1, nr: 6, seg: 6, j: 1 });
    // 앞발과 뒷발 (바퀴를 움켜쥔 자리)
    for (const [A, n] of [[[[0.42, 0.02, -0.95], [0.98, 0.10, -1.05], [1.16, -0.16, -0.55], [1.08, -0.50, -0.02]], 0.24], [[[0.48, 0.05, -2.95], [1.10, 0.20, -3.10], [1.30, -0.12, -2.95], [1.20, -0.50, -2.30]], 0.30]]) { S.tube(A.map((p) => [s * p[0], p[1], p[2]]), (u) => n * (1 - 0.45 * u), { part: 0, nr: 9, seg: 14 }); const P = A[3]; for (let i = -1; i < 2; i++) S.tube([[s * (P[0] + i * 0.12), P[1] + 0.02, P[2] - 0.05], [s * (P[0] + i * 0.19), P[1] + 0.04, P[2] + 0.26], [s * (P[0] + i * 0.22), P[1] - 0.10, P[2] + 0.50]], 0.085, { part: 1, nr: 6, seg: 6 }); }
    wingShape(S, s, { root: [0.50, 0.45, -2.35], elbow: [1.45, 1.75, -2.75], wrist: [2.55, 3.05, -2.05], tips: [[5.6, 4.35, -3.9], [5.35, 2.95, -5.5], [4.2, 1.75, -6.3], [2.4, 0.95, -6.2]], tail: [0.34, 0.25, -4.9], r: 0.17, q });
  }
  // 목 → 가슴 → 꼬리
  const prof = [[-0.25, 0.38], [-0.7, 0.52], [-1.2, 0.68], [-1.8, 0.80], [-2.5, 0.86], [-3.2, 0.80], [-3.9, 0.62], [-4.6, 0.46], [-5.4, 0.33], [-6.4, 0.24], [-7.5, 0.16], [-8.7, 0.09], [-9.8, 0.03]];
  const sec = []; for (let i = 0; i < prof.length - 1; i++) for (let k = 0; k < 3; k++) { const t = k / 3, z = mix(prof[i][0], prof[i + 1][0], t), w = mix(prof[i][1], prof[i + 1][1], t); sec.push({ z, w: w * 0.92, t: w * 0.80, b: -w * 0.74 }); } S.loft(sec, { nr, e: 0.95 });
  // 등의 가시
  for (let i = 0; i < 24; i++) { const z = -0.25 - i * 0.40; if (z < -0.9 && z > -2.5) continue; const w = prof.reduce((a, p, k) => (k && z <= prof[k - 1][0] && z > p[0] ? mix(prof[k - 1][1], p[1], (prof[k - 1][0] - z) / (prof[k - 1][0] - p[0])) : a), 0.3), h = 0.44 * (0.55 + 0.6 * Math.sin(Math.PI * clamp((i + 3) / 26))); S.tube([[0, w * 0.66, z + 0.10], [0, w * 0.76 + h * 0.55, z - 0.06], [0, w * 0.76 + h, z - 0.30]], (u) => 0.12 * (1 - u) + 0.004, { part: 1, nr: 6, seg: 4, flat: 0.35 }); }
  // 꼬리 칼날
  S.sheet((t, v) => { const w = 0.26 * Math.sin(Math.PI * Math.pow(t, 0.62)) * (1 - 0.35 * t); return [(v - 0.5) * 2 * w, 0.04 * Math.cos((v - 0.5) * 3), -9.6 - t * 1.7 - Math.abs(v - 0.5) * 0.9 * (1 - t)]; }, 8, 4, { part: 1 });
  return S.build();
}
// 등뼈 흔들림 · 날갯짓 · 턱
const rigGL = (WS) => `float aw(vec3 p){return smoothstep(.45,1.0,abs(p.x))*step(p.z,-1.2)*step(-.05,p.y+abs(p.x)*.05);}
vec3 rig(vec3 p,float j,float wing){if(j>.5){vec2 o=vec2(-.16,-.02),r=vec2(p.y,p.z)-o;float a=zM*.62,c=cos(a),s=sin(a);r=vec2(c*r.x-s*r.y,s*r.x+c*r.y);p.yz=r+o;}else if(p.z>.35&&wing<.5){float a=-zM*.16,c=cos(a),s=sin(a);vec2 r=p.yz-vec2(0.,.35);p.yz=vec2(c*r.x-s*r.y,s*r.x+c*r.y)+vec2(0.,.35);}
if(wing>.5){float sd=sign(p.x);vec3 o=vec3(.50*sd,.45,-2.35),r=p-o;float sp=abs(r.x)/5.2;r*=${f3(WS)};float fo=1.-zW;r.x*=mix(1.,.34,fo);r.z-=fo*abs(r.x)*1.15;r.y+=fo*sp*.8;float a=(zL*(sin(zF-sp*1.5)*.62+.12)+fo*.55)*(.35+.95*sp);float c=cos(a),s=sin(a);r.xy=vec2(c*r.x-sd*s*r.y,sd*s*r.x+c*r.y);r.z-=abs(s)*abs(r.x)*.10;p=o+r;}
float hk=smoothstep(-2.0,-.2,p.z);p.y+=hk*hk*zN*(p.z+2.0)*.34;p.x+=hk*hk*sin(uT*3.1)*.05*zU;float s=max(-p.z-4.3,0.),w=smoothstep(0.,1.4,s);p.x+=sin(s*.80-uT*7.5)*(.10+.13*s)*w*zU;p.y+=(cos(s*.7-uT*6.)*(.05+.06*s)+.10*s)*w*zU;return p;}
vec3 plc(vec3 p){float c=cos(zQ),s=sin(zQ);p.z+=2.6;p.yz=vec2(c*p.y+s*p.z,-s*p.y+c*p.z);p.z-=2.6*0.;float k=cos(zO),l=sin(zO);p.xy=vec2(k*p.x-l*p.y,l*p.x+k*p.y);return p*zS+zP;}`;
const DN = { zP: 3, zS: 1, zQ: 1, zO: 1, zM: 1, zW: 1, zL: 1, zF: 1, zU: 1, zN: 1, zK: 1, zA: 1, zX: 1 };
function dragon(K, { order = 20, own = false } = {}) {
  const RIG = rigGL(own ? 0.56 : 0.86); const T = K.THREE, G = dragonGeo(T, K.low ? 0.5 : 1);
  const DIS = `float ang=vX.y,nz=vO.z;float n=texture2D(tN,vec2(nz*.16+uT*.9,(vX.x>1.5&&vX.x<2.5?vO.x*.16:ang*2.)+.1)).a,m=texture2D(tN,vec2(nz*.42+uT*1.7,vO.y*.35+vO.x*.3)).r;float dz=n*.58+m*.46+.22-zX*1.45-smoothstep(5.8,9.4,-nz)*.95-smoothstep(-.3,2.4,nz-zK)*1.6;if(dz<0.)discard;`;
  const vs = `attribute vec4 ax;attribute float aj;varying vec3 vN,vV,vO;varying vec4 vX;${RIG}void main(){vO=position;vX=ax;float wg=(ax.x>1.5&&ax.x<2.5)||ax.x>3.5||(ax.x>.5&&ax.x<1.5&&abs(position.x)>1.05&&position.z<-1.0&&position.y>-.2)?1.:0.;vec3 a=rig(position,aj,wg),b=rig(position+normal*.02,aj,wg);a=plc(a);b=plc(b);vN=normalMatrix*normalize(b-a+1e-6);vec4 m=modelViewMatrix*vec4(a,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`;
  // 앞뒤가 뒤엉켜 보이지 않게 깊이만 먼저 그린다
  const pre = K.add(G, K.mat(vs, `varying vec3 vN,vV,vO;varying vec4 vX;void main(){${DIS}if(vX.x>1.5&&vX.x<2.5)discard;if(zA<.05||length(vV)<3.2)discard;gl_FragColor=vec4(0.);}`, { solid: true, side: T.DoubleSide }), null, order - 1); pre.material.colorWrite = false; pre.material.transparent = true;
  K.add(G.clone(), K.mat(vs, `varying vec3 vN,vV,vO;varying vec4 vX;void main(){${DIS}vec3 N=normalize(vN),V=normalize(vV);if(dot(N,V)<0.)N=-N;float f=1.-dot(N,V),up=dot(N,normalize(vec3(-.2,.9,.3)))*.5+.5;float fl=smoothstep(.50,.82,n*.6+m*.5),hot=pw(fl,2.5);vec3 c;float al=1.;
if(vX.x>2.5&&vX.x<3.5){c=vec3(3.,2.7,1.7);}
else if(vX.x>1.5&&vX.x<2.5){float t=vX.y,v=vX.z;float vein=1.-smoothstep(.0,.055,abs(fract(v*4.+n*.25)-.5)*(.4+t));float ed=smoothstep(.84,1.,t+(n-.5)*.14);c=c0*(1.1-.3*t)+c1*(.07+.30*fl+.30*pw(1.-t,2.))+c1*vein*.20+(c1*.7+c2*.65)*ed+c2*hot*.14;al=(.66+.18*fl+.16*(1.-t))*${own ? '.58' : '1.'}+.5*ed;}
else if(vX.x>.5&&vX.x<1.5){c=mix(c1*.40+d0*.5,d1*.55+d2*.45,smoothstep(.40,.85,up));c+=d2*pw(f,4.)*.35;c+=c1*.25*fl;}
else{float a1_=vX.y*6.28318;vec2 g=vec2(a1_*2.6,vO.z*3.4);g.x+=step(.5,fract(g.y*.5))*.5;vec2 k=fract(g)-.5;float sc=smoothstep(.30,.50,length(k*vec2(1.,1.15)+vec2(0.,.12)));if(vO.z>-.3)sc*=.45;c=mix(c0*.45,c0*1.35+c1*.05,smoothstep(.30,.80,up));c+=c1*sc*(.05+.34*fl)+c1*hot*.30+d2*pw(fl,7.)*.10;float rm=smoothstep(.55,.95,f)*(.30+.70*fl);c+=c1*rm*.55+d2*pw(f,6.)*.28*(.3+.7*up);if(vX.x>3.5)c+=c1*.25;}
float ed=1.-smoothstep(0.,.11,dz);c=mix(c,d2*1.05,ed*.9);if(vX.x<.5){float hd=smoothstep(-1.1,-.2,vO.z),tl=smoothstep(3.6,4.8,-vO.z);al=mix(.26+.42*fl+.62*smoothstep(.35,.85,f),.90,max(hd*.82,tl*.55));}put(c,clamp(al,0.,1.)*zA*smoothstep(1.6,4.6,length(vV)),.92);}`, { side: T.DoubleSide, a: BL, b: RO }), null, order);
  // 갈기처럼 타오르는 불결
  const n = K.n(26, 12), m = ribbon(K, many(n, (i) => [i, i / n, K.rnd(), i % 3 === 0 ? 1 : 0]).flat(), 15, `${RIG}vec3 P(float u,vec4 A,float st){float z=mix(.1,-7.2,A.y)-.0,f=fract(uT*(.9+.5*A.z)+A.z*7.);float r=A.y<.35?mix(.46,.72,A.y/.35):mix(.72,.16,(A.y-.35)/.65);float a=(A.z-.5)*3.4+1.5708;vec3 b=vec3(cos(a)*r,sin(a)*r,z);float t=u*(1.1+.9*A.z)+f*.5;b+=vec3(sin(t*4.-uT*9.+A.x)*.16*t,.34*t,-t*1.35);return plc(rig(b,0.,0.));}`, `.19*zS*(1.-.45*A.y)*smoothstep(0.,.16,u)*pw(1.-u,.8)*zA*(1.-zX)*smoothstep(0.,1.5,zK-mix(.1,-7.2,A.y))*sin(3.14159*fract(uT*(.9+.5*A.z)+A.z*7.))`, { a: BL, b: RO, frag: BRUSH + `put(cl,bo*fade*.95*min(1.,zA*1.2),.75);`, order: order + 1 });
  // 포효하며 내뿜는 화염
  K.add(grid(T, K.n(20, 12), K.n(18, 10)), K.mat(`varying vec2 q;varying vec3 vN,vV;${RIG}void main(){q=position.xy;float v=q.y,a=q.x*6.28318,n=texture2D(tN,vec2(q.x*2.,v*.6-uT*2.8)).a,k=smoothstep(.35,1.,zM);float r=mix(.10,.62,pw(v,.8))*(.65+.7*n)*(1.-.25*v);vec3 p=vec3(cos(a)*r*.9,-.17-.12*zM+sin(a)*r-.25*v*v,.55+v*4.2*k);p=plc(rig(p,0.,0.));vN=normalMatrix*vec3(cos(a),sin(a),.2);vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying vec3 vN,vV;void main(){float f=abs(dot(normalize(vN),normalize(vV))),v=q.y,k=smoothstep(.35,1.,zM);float n=texture2D(tN,vec2(q.x*3.,v*.9-uT*3.6)).a,m=texture2D(tN,vec2(q.x*6.,v*1.5-uT*5.5)).r;float e=f*.9-v*.55+(n-.5)*.9+(m-.5)*.35;float al=smoothstep(.02,.28,e)*(1.-smoothstep(.72,1.,v+(n-.5)*.3))*smoothstep(0.,.06,v);vec3 c=mix(c0*1.6+c1*.4,c1*1.1,smoothstep(.15,.4,e));c=mix(c,d2*1.02,smoothstep(.45,.85,e));put(c,al*k*zA*(1.-zX)*.92,.6);}`, { a: BL, b: RO }), null, order + 1);
  return m;
}

/* 세계 좌표에 남는 자국: 날개 끝의 불줄기와 바퀴 불길 */
function makeTrails(K, N, own) {
  const T = K.THREE, n = 4, g = new T.BufferGeometry(), vt = n * N * 2, P = new Float32Array(vt * 3), D = new Float32Array(vt * 3), Q = new Float32Array(vt * 4), ix = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < N; k++) { for (let s = 0; s < 2; s++) { const a = (i * N + k) * 2 + s; Q.set([0, s ? 1 : -1, i, 0], a * 4); } if (k < N - 1) { const a = (i * N + k) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const AP = new T.BufferAttribute(P, 3), AD = new T.BufferAttribute(D, 3), AQ = new T.BufferAttribute(Q, 4); for (const a of [AP, AD, AQ]) a.setUsage(T.DynamicDrawUsage); g.setAttribute('position', AP); g.setAttribute('dr', AD); g.setAttribute('qq', AQ); g.setIndex(ix);
  const m = new T.Mesh(g, K.mat(`uniform float uW;attribute vec3 dr;attribute vec4 qq;varying vec2 q;varying float vI,vH;void main(){q=vec2(qq.x,qq.y);vI=qq.z;vH=qq.w;vec3 w=position,t=normalize(dr+1e-5),v=normalize(cameraPosition-w);vec3 s=vI<1.5?normalize(cross(t,v)):normalize(cross(t,vec3(0.,1.,0.)));float W=vI<1.5?uW*.19*(1.-.85*qq.x)*smoothstep(0.,.05,qq.x+.01):uW*.24;gl_Position=projectionMatrix*viewMatrix*vec4(w+s*qq.y*W,1.);}`,
    `varying vec2 q;varying float vI,vH;void main(){float y=abs(q.y),n=texture2D(tN,vec2(q.x*2.2-uT*1.6+vI*.3,q.y*.35+vI*.2)).a,m=texture2D(tN,vec2(q.x*6.-uT*2.4,q.y*.6+vI*.4)).r;float w=y+(n-.5)*.7+(m-.5)*.3;if(vI<1.5){float bo=1.-smoothstep(.55,.85,w),mi=1.-smoothstep(.30,.50,w),co=1.-smoothstep(.05,.25,w+q.x*.5);float fd=1.-smoothstep(.35,1.,q.x+(n-.5)*.35);vec3 c=mix(c0*1.4,c1*1.1,mi);c=mix(c,d2,co);put(c,bo*fd*vH,.55);}else{float k=q.x;float bo=1.-smoothstep(.50,.95,w+k*.35),hot=(1.-smoothstep(.10,.55,w))*(1.-smoothstep(.0,.65,k+(m-.5)*.4));float cr=smoothstep(.52,.70,m*.6+n*.5);float gl=smoothstep(.15,.9,hot+cr*.35*(1.-k));vec3 c=mix(vec3(.02,.012,.012),c1*1.05,gl)+d2*pw(hot,3.)*.6;put(c,bo*(1.-smoothstep(.45,1.,k))*mix(.34,.95,gl)*vH,.75);}}`, { a: BL, b: RO, u: { uW: { value: 1 } } })); m.frustumCulled = false; m.renderOrder = 3;
  const H = many(n, () => []), v = new T.Vector3(); let acc = 0;
  return { mesh: m, mat: m.material, g, push(pts, on, dt, t) { m.material.uniforms.uT.value = t; acc += dt; const add = acc > 1 / 45; if (add) acc = 0; for (let i = 0; i < n; i++) { const h = H[i]; if (add || !h.length) { h.unshift({ p: pts[i].clone(), a: on, t }); if (h.length > N) h.pop(); } else h[0].p.copy(pts[i]); const life = i < 2 ? (own ? 0.26 : 0.42) : 0.80; for (let k = 0; k < N; k++) { const e = h[Math.min(k, h.length - 1)], e2 = h[Math.min(k + 1, h.length - 1)], e0 = h[Math.max(0, Math.min(k, h.length - 1) - 1)]; v.subVectors(e0.p, e2.p); const age = k >= h.length ? 1 : Math.min(1, (t - e.t) / life), a = (i * N + k) * 2; for (let s = 0; s < 2; s++) { P.set([e.p.x, e.p.y, e.p.z], (a + s) * 3); D.set([v.x, v.y, v.z], (a + s) * 3); Q[(a + s) * 4] = age; Q[(a + s) * 4 + 3] = e.a; } } } AP.needsUpdate = AD.needsUpdate = AQ.needsUpdate = true; },
    dispose() { m.removeFromParent(); g.dispose(); m.material.dispose(); } };
}

// 카트 기준 자리 (길이 4.4칸짜리 카트, 앞 = +Z, 바닥 = 0). anchors 로 바꿀 수 있다
const ANCHOR = { exhaust: [[0.46, 0.98, -1.55], [-0.46, 0.98, -1.55]], eyes: [[0.27, 0.66, 1.92], [-0.27, 0.66, 1.92]], tips: [[2.05, 2.55, -1.75], [-2.05, 2.55, -1.75]], wheels: [[0.95, 0.03, -1.35], [-0.95, 0.03, -1.35]] };

export const EFFECTS = {
  /* ═════ 용 부스터. 카트에 붙이고 부스터가 끝날 때 fx.end() ═════ */
  dragon_boost: (THREE, opt) => {
    const o = { own: false, size: 1, seed: 7, dragon: 1, ...(opt || {}) }, K = make(THREE, o, {}, BL, RO), AN = { ...ANCHOR, ...(o.anchors || {}) }, own = o.own, R = K.rnd, box = new THREE.Group(), kids = [];
    // ── 배기구 불기둥 (바깥 불 + 속 불)
    const EX = { iA: AN.exhaust.flatMap((p, i) => [...p, i]) }, nE = AN.exhaust.length;
    for (const [rad, len, lay] of [[0.40, 3.7, 0], [0.20, 2.5, 1]]) K.add(grid(THREE, K.n(22, 12), K.n(22, 12)), K.mat(`attribute vec4 iA;varying vec2 q;varying vec3 vN,vV;void main(){q=position.xy;float v=q.y,a=q.x*6.28318;float n=texture2D(tN,vec2(q.x*2.+iA.w*.3,v*.7-uT*3.2)).a,fl=.90+.10*sin(uT*47.+iA.w*2.)+.06*sin(uT*71.);float L_=${f3(len)}*zB*fl*(1.+.35*zG);float r=${f3(rad)}*(.42+.58*sin(3.14159*pw(min(v*1.02+.08,1.),.55)))*(1.-.15*v)*(.78+.44*n*v+.10)*(.7+.3*zB+.35*zG);${lay ? 'r*=1.+.26*sin(v*26.-uT*14.)*(1.-v);' : ''}vec3 nn=vec3(cos(a),sin(a),0.);vec3 p=iA.xyz+vec3(cos(a)*r,sin(a)*r+v*v*.16+(n-.5)*v*.22,-v*L_);vec4 m=modelViewMatrix*vec4(p,1.);vN=normalMatrix*nn;vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec2 q;varying vec3 vN,vV;void main(){float f=max(abs(dot(normalize(vN),normalize(vV))),0.),v=q.y;float n=texture2D(tN,vec2(q.x*3.,v*.9-uT*4.2)).a,m=texture2D(tN,vec2(q.x*6.,v*1.7-uT*6.5)).r;float e=pw(f,${lay ? '1.0' : '1.5'})-v*${lay ? '.62' : '.55'}+(n-.5)*.75+(m-.5)*.30*v;float al=smoothstep(.04,.30,e)*(1.-smoothstep(.80,1.,v+(n-.5)*.3))*smoothstep(.0,.16,v)*min(1.,zB*3.);${lay ? 'float dm=pw(.5+.5*sin(v*26.-uT*14.+1.2),4.);vec3 c=mix(d1*1.05,vec3(3.,2.75,1.9),smoothstep(.25,.75,e+dm*.25));' : 'float h=smoothstep(.22,.62,e);vec3 c=mix(c0*1.5+c1*.35,c1*1.12,h);c=mix(c,d2,smoothstep(.55,.95,e));'}put(c,al*${lay ? '.60' : '.55'},${lay ? '.40' : '.62'});}`, { a: BL, b: RO }), EX, lay ? 9 : 8);
    const E2 = `vec3 ex(float i){return i<.5?vec3(${AN.exhaust[0].map(f3).join(',')}):vec3(${AN.exhaust[nE - 1].map(f3).join(',')});}`;
    // 서로 휘감으며 뻗는 두 줄기 용의 불
    ribbon(K, many(K.n(14, 8), (i) => [i, i % nE, Math.floor(i / 2) / K.n(7, 4), i % 4 < 2 ? 0 : 1]).flat(), 24, `${E2}vec3 P(float u,vec4 A,float st){vec3 e=ex(A.y);float sd=sign(e.x),n=texture2D(tN,vec2(u*.5-uT*1.6,A.z+.13*A.x)).a-.5;float L_=(4.3+1.2*hh(A.x))*(.25+.75*zB)*(1.+.3*zG),z=u*L_;float a=A.z*6.28318+u*5.5*sd-uT*13.*sd,r=.05+.27*sin(3.14159*pw(u,.6))+.06*u;float cv=smoothstep(.25,1.,u);vec3 c=vec3(mix(e.x,e.x*.25+sin(u*7.-uT*10.)*.16*sd,cv),e.y+.10*u+.30*u*u,e.z-z);return c+vec3(cos(a)*r+n*.45*u,sin(a)*r+n*.35*u,0.);}`, `.30*pw(sin(3.14159*pw(min(u+.04,1.),.42)),.9)*(1.-.55*u)*(.3+.7*zB)*(1.+.35*zG)`, { a: BL, b: RO, frag: `float n=texture2D(tN,vec2(q.x*1.5-uT*3.6,y*.4+vI*.29)).a,m=texture2D(tN,vec2(q.x*3.6-uT*6.,q.y*.5+vI*.17)).r;float w=y+(n-.5)*.8+(m-.5)*.35+q.x*.30;float bo=1.-smoothstep(.62,.90,w),mi=1.-smoothstep(.36,.58,w),co=1.-smoothstep(.06,.34,w);vec3 cl=mix(mix(c0,d0,step(.5,vB))*1.7+c1*.15,a1*1.08,mi);cl=mix(cl,mix(d2,vec3(3.,2.7,1.8),.35),co);put(cl,bo*min(1.,zB*2.)*smoothstep(0.,.05,q.x),.62);`, order: 9 });
    // 불의 꼬리깃: 좌우로 펼쳐지는 여섯 갈래
    ribbon(K, many(6, (i) => [i, i % 2, Math.floor(i / 2) / 2, i % 3 === 1 ? 1 : 0]).flat(), 24, `${E2}vec3 P(float u,vec4 A,float st){vec3 e=ex(A.y);float sd=sign(e.x),k=zB*(1.+.35*zG),n=texture2D(tN,vec2(u*.45-uT*1.3,A.x*.17)).a-.5;float f=sin(uT*(15.+3.*A.x)-u*5.+A.x*2.)*.16*u;float th=mix(.15,1.15,A.z)+f;float l=u*(2.5-.45*A.z)*k;float b=pw(u,1.5);return e+vec3(sd*(cos(th)*l*.62*b*1.25+.05)+n*.35*u,sin(th)*l*.72*b*1.2+n*.3*u,-l*(1.05-.30*b));}`, `.27*pw(sin(3.14159*pw(min(u+.03,1.),.5)),.85)*(1.-.35*u)*zB*(1.-.2*A.z)`, { a: BL, b: RO, frag: `float n=texture2D(tN,vec2(q.x*1.2-uT*2.8,y*.45+vI*.31)).a,m=texture2D(tN,vec2(q.x*2.9-uT*4.6,q.y*.5+vI*.19)).r;float w=y+(n-.5)*.85+(m-.5)*.35+q.x*.22;float bo=1.-smoothstep(.55,.82,w),mi=1.-smoothstep(.30,.50,w),co=1.-smoothstep(.02,.26,w+q.x*.3);vec3 cl=mix(mix(c0,d0,step(.5,vB))*1.9,a1*1.05,mi);cl=mix(cl,d2,co);put(cl,bo*min(1.,zB*2.)*smoothstep(0.,.08,q.x)*(1.-smoothstep(.82,1.,q.x))*.95,.72);`, order: 8 });
    // 노즐의 하얗게 달아오른 심 + 충격 고리
    K.add(new THREE.PlaneGeometry(2, 2), K.mat(`attribute vec4 iA;varying vec2 q;varying float vI;void main(){q=position.xy;vI=iA.w;vec4 m=modelViewMatrix*vec4(iA.xyz+vec3(0.,0.,-.12),1.);m.xy+=q*(.62+.06*sin(uT*53.+iA.w*2.)+.35*zG)*(.35+.65*zB);m.z+=.10;gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying float vI;void main(){float r=length(q),a=atan(q.y,q.x),n=texture2D(tN,vec2(a*.9549+vI*.3,r*.6-uT*1.9)).a;float co=1.-smoothstep(.16,.30,r+(n-.5)*.10),g=pw(max(1.-r,0.),2.2),rg=1.-smoothstep(.0,.05,abs(r-.38-.03*sin(uT*40.)));float fl=smoothstep(.0,.35,(1.-r)*.9+(n-.5)*1.1-.25)*(1.-smoothstep(.7,1.,r));put(c1*(g*.9+fl*.75)+d2*(rg*.45+fl*fl*.35)+vec3(3.,2.8,2.)*co,clamp(max(co,max(g*.8,fl*.85)),0.,1.)*min(1.,zB*2.),.45);}`, { a: BL, b: RO }), EX, 10);
    K.add(new THREE.TorusGeometry(1, 0.10, 6, K.n(28, 18)), K.mat(`attribute vec4 iA,iB;varying float vF;void main(){float f=fract(uT*2.6+iB.x);vF=f;float r=.20+.42*f;vec3 p=position;p.xy*=r;p.z*=.25;gl_Position=projectionMatrix*modelViewMatrix*vec4(iA.xyz+p+vec3(0.,.10*f,-.25-2.6*f),1.);}`, `varying float vF;void main(){put(mix(d2,c1,vF),pw(1.-vF,1.4)*smoothstep(0.,.1,vF)*.85*zB,.3);}`, { a: BL, b: RO }), { iA: AN.exhaust.flatMap((p) => [...p, 0, ...p, 0, ...p, 0]), iB: many(nE * 3, (i) => [(i % 3) / 3 + Math.floor(i / 3) * 0.17, 0, 0, 0]).flat() }, 9);
    // 불기둥에서 튀는 불티와 불결
    ribbon(K, many(K.n(26, 10), (i) => [i, i % nE, R(), i % 3 === 0 ? 0 : 1]).flat(), 5, `vec3 P(float u,vec4 A,float st){vec3 e=A.y<.5?vec3(${AN.exhaust[0].map(f3).join(',')}):vec3(${AN.exhaust[nE - 1].map(f3).join(',')});float f=fract(uT*(2.1+1.4*A.z)+A.z*9.),id=floor(uT*(2.1+1.4*A.z)+A.z*9.);float a=hh(id+A.x*3.1)*6.28318,d=(.10+.75*f)*hh(id*1.7+A.x);float z=f*(3.6+2.6*A.z)-u*(.30+.25*f);return e+vec3(cos(a)*d,sin(a)*d*.8+f*f*.5,-max(z,0.));}`, `.030*(1.-u)*(1.-fract(uT*(2.1+1.4*A.z)+A.z*9.))*zB`, { a: BL, b: RO, frag: `float c=1.-smoothstep(.1,.6,y);put(mix(a1,a2,c),1.-smoothstep(.6,1.,y),.35);`, order: 10 });
    // 차체를 감싸 흐르는 열기
    ribbon(K, many(K.n(12, 6), (i) => [i, i / 12, R(), i % 3 === 0 ? 1 : 0]).flat(), 20, `vec3 P(float u,vec4 A,float st){float f=fract(uT*(1.5+.7*A.z)+A.z*5.),z=2.3-f*5.2-u*1.5+.75;float a=A.y*3.6-.25,r=mix(.45,1.18,smoothstep(2.4,-.6,z))+.10*sin(z*3.+uT*8.);return vec3(cos(a)*r,.45+sin(a)*r*.72,z);}`, `.085*(.5+.6*A.z)*smoothstep(0.,.18,u)*(1.-u)*sin(3.14159*fract(uT*(1.5+.7*A.z)+A.z*5.))*zB*${own ? '.75' : '1.'}`, { a: BL, b: RO, frag: BRUSH + `put(cl,bo*fade*${own ? '.55' : '.80'},.5);`, order: 7 });
    // 눈빛
    bills2(K, AN.eyes);
    // 바닥에 비치는 불빛
    K.add(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), K.mat(`varying vec2 q;void main(){q=vec2(position.x,position.z)*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x*4.6,.035,position.z*8.5-1.6,1.);}`, `varying vec2 q;void main(){float r=length(q),n=texture2D(tN,q*.5+vec2(0.,uT*1.5)).a;put(c1*.9,pw(max(1.-r,0.),1.7)*.55*zB*(.75+.4*n),.10);}`, { a: BL, b: RO }), null, 1);
    // 바람 줄 (내 화면에서 더 많이)
    ribbon(K, many(K.n(own ? 26 : 12, 8), (i) => [i, R(), R(), i % 4 === 0 ? 1 : 0]).flat(), 4, `vec3 P(float u,vec4 A,float st){float v=uT*(1.9+.9*A.z)+A.y*7.,f=fract(v),a=hh(floor(v)+A.x*2.3)*3.9-.38,r=${own ? '3.0' : '2.0'}+1.9*hh(floor(v)*1.3+A.x);return vec3(cos(a)*r,.5+sin(a)*r*.75,7.-f*15.-u*2.4);}`, `.020*sin(3.14159*fract(uT*(1.9+.9*A.z)+A.y*7.))*zB*(1.-u*.6)`, { a: BL, b: RO, frag: `float c=1.-smoothstep(.1,.7,y);put(vB>.5?d2:vec3(1.6,1.4,1.2),c*.55*(1.-q.x),.2);`, order: 6 });
    if (o.dragon) dragon(K, { own });
    const tr = makeTrails(K, K.low ? 16 : 30, own);
    const e = fin(K, [], true), dis = e.dispose; box.add(K.group); box.scale.setScalar(o.size);
    const S = { t: 0, e: -1, F: 0, b: 0, g: 0 }, DA = own ? 0.72 : 1, kid = (f) => { box.add(f.object); kids.push({ f, t: S.t }); };
    // 카트가 용이 된다: 배기구에서 번진 불이 꼬리 → 몸 → 머리로 타오르며 감싸고, 포효한 뒤 달리는 내내 한 몸으로 붙어 있는다
    const pose = () => { const t = S.t, x = S.e, out = x < 0 ? 0 : clamp(x / 0.85), roar = sm(0.30, 0.44, t) * (1 - sm(0.72, 1.05, t)), run = sm(0.8, 1.2, t) * (0.5 + 0.5 * Math.sin(t * 5.2)), pop = Math.exp(-Math.max(0, t - 0.30) * 7) * Math.sin(Math.max(0, t - 0.30) * 24) * 0.05;
      return { zP: [0, 0.70 + 0.02 * Math.sin(t * 11), -1.40 + 0.35 * sm(0, 1, out)], zS: 1.15 * (1 + pop + 0.05 * S.g), zQ: 0, zO: 0, zM: 0.12 + 0.88 * roar + 0.16 * run * (1 - roar), zW: (1 - Math.pow(1 - clamp((t - 0.14) / 0.30), 3)) * (1 - 0.6 * sm(0, 0.8, out)), zL: 0.30 + 0.45 * roar + 0.25 * S.g, zF: S.F, zU: 1, zN: 0.25 + 0.55 * roar + 0.06 * Math.sin(t * 4.1), zK: mix(-9.5, 4.4, sm(0.02, 0.40, t)), zA: DA * (1 - sm(0.75, 1, out)), zX: 0.95 * sm(0.05, 1, out) }; };
    drive(K, e, { ...DN, zB: 1, zG: 1, zY: 1 }, () => ({ ...pose(), zB: S.b, zG: S.g, zY: e.eye ? e.eye(S.t) : 0 }));
    const drv = e.update, pts = many(4, () => new THREE.Vector3()), loc = [...AN.tips, ...AN.wheels];
    Object.assign(e, { object: box, world: tr.mesh, life: Infinity,
      // 카트 모델을 움직일 때 쓰는 값 (0~1)
      wing: (t = S.t) => { const k = clamp(t / 0.26), b = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); return S.e < 0 ? Math.max(0, b) : 1 - sm(0.12, 0.62, S.e); }, heat: () => S.b * (0.86 + 0.14 * Math.sin(S.t * 17)), eye: (t = S.t) => (S.e < 0 ? Math.max(0.55, 2.2 * Math.exp(-t * 4.5)) * sm(0, 0.05, t) : 0.55 * (1 - sm(0, 0.35, S.e))), shake: () => Math.max(0, 1 - S.t / 0.35) * 0.8 + 0.08 * S.b, fov: () => S.b * 12 + 5 * S.g,
      end() { if (S.e < 0) { S.e = 0; kid(EFFECTS.dragon_fade(THREE, { low: o.low, anchors: AN, own })); } }, get ending() { return S.e >= 0; },
      // 다시 한번 밟았을 때 (이어 쓰기)
      again() { S.g = 1; if (S.e >= 0) S.e = -1; kid(EFFECTS.dragon_ignite(THREE, { low: o.low, anchors: AN, own, small: true })); },
      update(t, dt) { const d = Math.min(0.05, dt === undefined ? Math.max(0, t - S.t) : Math.max(0, dt)); S.t = t; if (S.e >= 0) S.e += d; const want = S.e < 0 ? 1 : 0; S.b += (want - S.b) * (1 - Math.exp(-d * (want ? 15 : 6.5))); S.g *= Math.exp(-d * 3.2); S.F += d * (6.2 + 3.5 * (1 - sm(0.3, 1.0, t)) ); drv(t, d);
        box.updateWorldMatrix(true, false); const spread = e.wing(); loc.forEach((p, i) => { pts[i].set(p[0] * (i < 2 ? mix(0.35, 1, clamp(spread)) : 1), p[1], p[2]).applyMatrix4(box.matrixWorld); }); tr.mat.uniforms.uW.value = o.size * (own ? 0.72 : 1); tr.push(pts, S.b > 0.05 ? Math.min(1, S.b * 1.2) * (own ? 0.75 : 1) : 0, d, t);
        for (const k of [...kids]) if (!k.f.update(t - k.t, d)) { k.f.dispose(); kids.splice(kids.indexOf(k), 1); }
        return !(S.e > 1.15); },
      dispose() { kids.forEach((k) => k.f.dispose()); kids.length = 0; tr.dispose(); dis(); box.clear(); box.removeFromParent(); } });
    S.g = 1; kid(EFFECTS.dragon_ignite(THREE, { low: o.low, anchors: AN, own })); e.update(0, 0); return e;
  },
  // 점화: 뒤로 터지는 충격파와 불길 (dragon_boost가 알아서 부른다)
  dragon_ignite: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.85, seed: 1 + Math.floor(Math.random() * 9000), small: false, own: false }, BL, RO), AN = { ...ANCHOR, ...(K.o.anchors || {}) }, R = K.rnd, k = (K.o.small ? 0.7 : 1) * (K.o.own ? 0.8 : 1), E = AN.exhaust, C = [0, E[0][1], E[0][2] - 0.35];
    stage(K, { L: 0.55 }, () => { shocks(K, [{ p: C, s: 2.5 * k, l: 0.42 }, { p: [C[0], C[1], C[2] - 0.7], s: 1.7 * k, t: 0.06, l: 0.36, b: 1 }], { order: 11, face: 0.25 }); burst(K, [{ p: C, s: 1.15 * k, l: 0.42, f: 10, arcs: 4 }], { order: 12, smoke: [0.26, 0.06, 0.03] }); });
    stage(K, { L: 0.8 }, () => { const X = []; for (const p of E) for (let i = 0; i < K.n(13, 6); i++) { const a = R() * 6.283, d = 0.35 + 0.55 * R(); X.push({ k: i % 2 && !K.o.own ? 'fire' : 'flame', p, d: [Math.cos(a) * d, Math.sin(a) * d * 0.7 + 0.25, -1.2 - 2.4 * R()], s: [0.22, (0.5 + 0.4 * R()) * k], t: 0.08 * R(), l: 0.34 + 0.34 * R(), b: i % 2 }); } bills(K, X, { g: 0, a: BL, b: RO, smoke: [0.26, 0.06, 0.03], order: 11, push: 0.3 }); sparks(K, 30, C, 1.5 * k, { fwd: -3.2, l: 0.55, s: 0.045 }); });
    stage(K, { L: 0.7 }, () => { ring(K, 3.3 * k, { life: 0.5, h: 0.4, w: 0.8 }); dust(K, 18, 2.2 * k, 0.6, { s: 1.5 }); if (!K.o.small) wallF(K, 2.5 * k, 1.0, { grow: 0.26, order: 9, end: 0.45 }); });
    return fin(K);
  },
  // 마무리: 불티가 흩어진다 (fx.end()가 알아서 부른다)
  dragon_fade: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.1, seed: 31, own: false }, BL, RO), AN = { ...ANCHOR, ...(K.o.anchors || {}) }, R = K.rnd;
    stage(K, { L: 1.1 }, () => { const X = []; for (const p of AN.exhaust) { for (let i = 0; i < K.n(5, 3); i++) X.push({ k: 'smoke', p, d: [(R() - 0.5) * 0.7, 0.5 + 0.5 * R(), -1.4 - 1.2 * R()], s: [0.16, 0.55 + 0.3 * R()], t: 0.10 * i, l: 0.6 }); X.push({ k: 'flame', p, d: [0, 0.1, -0.9], s: [0.3, 0.5], l: 0.25, b: 1 }); } for (const p of [...AN.tips, ...AN.tips, ...AN.exhaust, [0, 1, 0.6]]) for (let i = 0; i < K.n(9, 4); i++) X.push({ k: 'spark', p: [p[0] * (0.5 + 0.5 * R()), p[1] * (0.6 + 0.4 * R()), p[2] + (R() - 0.5)], d: [(R() - 0.5) * 1.8, 0.5 + 1.1 * R(), -1.2 - 2.4 * R()], s: 0.030 + 0.03 * R(), t: 0.25 * R(), l: 0.5 + 0.35 * R(), b: R() < 0.6 }); bills(K, X, { g: 0.8, a: BL, b: RO, smoke: [0.20, 0.17, 0.17], order: 12 }); });
    return fin(K);
  },
};
// 두 눈의 섬광: 가로로 긴 빛
function bills2(K, eyes) { K.add(new K.THREE.PlaneGeometry(2, 2), K.mat(`attribute vec4 iA;varying vec2 q;void main(){q=position.xy;vec4 m=modelViewMatrix*vec4(iA.xyz,1.);m.xy+=q*vec2(.62,.42)*(.35+.65*min(zY,1.6));m.z+=.12;gl_Position=projectionMatrix*m;}`, `varying vec2 q;void main(){vec2 p=abs(q);float s=pw(max(1.-p.x,0.),2.)*(1.-smoothstep(0.,.09*(1.-p.x)+.004,p.y)),v=pw(max(1.-p.y,0.),3.)*(1.-smoothstep(0.,.05*(1.-p.y)+.003,p.x))*.7,g=pw(max(1.-length(q),0.),3.);float k=min(zY,1.5);put(c1*g*.9+d2*(s+v)+vec3(1.,.9,.5)*pw(g,2.5)*2.,clamp(max(max(s,v),g*.7),0.,1.)*k,.25);}`, { a: BL, b: RO }), { iA: eyes.flatMap((p) => [...p, 0]) }, 12); }
