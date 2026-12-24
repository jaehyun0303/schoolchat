// 흑백 참격 브롤러 3D 이펙트 (three.js 0.170). 이 파일 하나만 있으면 됩니다.
// 사용: const fx = EFFECTS.이름(THREE, { r, len, life, enemy, low }); scene.add(fx.object);
//       매 프레임 if (!fx.update(t, dt)) fx.dispose();   (t = 시작하고 지난 초)
// 평타: ink_a1(1타) → ink_a2(2타) → ink_a3(3타, 날아가는 동안 매 프레임 +Z로 옮기기, 사라질 때 fade(0~1) 후 dispose), 맞으면 ink_hit(a = 베는 방향)
// 가젯: ink_g_ball(날아가는 동안, 원점 = 불꽃 중심이라 높이 1쯤에 두기) → 닿으면 dispose 하고 바닥(y 0)에 ink_g_boom
// 궁극기: 같은 자리에 순서대로 ink_ult_field(0초, life 7) → ink_ult_shrine(0.25초, life 6.6) → ink_ult_storm(1.4초) → ink_ult_end(5.7초)
// 참격 수는 ink_ult_storm 의 n (기본 3200, low: true 면 약 45%). enemy: true = 상대 색(빨강)
// 색 보정이 셰이더 안에 들어 있어 게임의 톤매핑 영향을 받지 않습니다. 1 = 바닥 한 칸, 앞 = +Z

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
float pw(float a,float b){return pow(max(a,1e-5),b);}float ez(float x){x=clamp(x,0.,1.);return 1.-pw(1.-x,3.);}float hh(float x){return fract(sin(x*127.1)*43758.5);}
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
void main(){float u=position.x,st=floor(uT*${rate.toFixed(1)}+iA.x*7.);q=vec2(u,position.y*2.-1.);vI=iA.x;vB=iA.w;vec4 p=modelViewMatrix*vec4(P(u,iA,st),1.),n=modelViewMatrix*vec4(P(u+.012,iA,st),1.);vec3 d=normalize(n.xyz-p.xyz+1e-5),s=normalize(cross(d,normalize(p.xyz))+1e-5);p.xyz+=s*q.y*(${width});gl_Position=projectionMatrix*p;}`,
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
// 먹 참격: 검은 심지 + 흰 날 / 보조: 핏빛 진홍 / 가젯: 주황 불
const W = [[0.008, 0.008, 0.014], [0.6, 0.64, 0.78], [2.7, 2.8, 3.1]], B = [[0.13, 0.001, 0.006], [1.55, 0.008, 0.028], [2.7, 0.24, 0.15]], E = C.ember, Y = C.gold;
const f3 = (v) => Number(v).toFixed(3), many = (n, f) => Array.from({ length: n }, (_, i) => f(i)), INK = [0.035, 0.032, 0.045];
const OFF = 'gl_Position=vec4(2.,2.,2.,1.);return;';
// 부채꼴 참격. dir 1 = 왼→오, -1 = 오→왼. roll = 기울기, loop = 날아가는 참격(항상 다 그려진 상태)
function inkBlade(K, { r, w, h = 1, span, dir = 1, tilt = 0.3, roll = 0, loop, z0 = 0, lag = 0, order = 7, u }) {
  return K.add(grid(K.THREE, K.n(44, 24), K.n(8, 5), 2), K.mat(`varying float vU,vW,vF;void main(){float u=position.x,v=position.y*1.12-.12,s=position.z*2.-1.;vU=u;vW=v;vF=s;float a=(u-.5)*${f3(span)}*${f3(dir)},tp=pw(sin(3.14159*pw(u,.85)),.8);float R=${f3(r * 0.975)}-(v<0.?v*${f3(r * 0.24)}:v*${f3(w)}*tp);vec3 p=vec3(-sin(a)*R,s*${f3(w * 0.12)}*tp*sin(3.14159*max(v,0.))+(u-.5)*${f3(tilt)},cos(a)*R-${f3(z0)});p=rotAx(vec3(0.,0.,1.),${f3(roll)})*p;p.y+=${f3(h)};gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    `${u ? 'uniform float uF;' : ''}varying float vU,vW,vF;void main(){float d=${loop ? '1.' : `ez(uP*2.2)*1.1-${f3(lag)}-vU`};if(d<0.)discard;float v=max(vW,0.);float n1=texture2D(tN,vec2(vU*1.1-uT*1.6,v*.9+vF*.1)).a,n2=texture2D(tN,vec2(vU*1.5-uT*.9,v*.4+.3)).r,n3=texture2D(tN,vec2(vU*.7-uT*2.6,v*1.9+n2*.12)).g;
 float fd=${u ? 'uF' : 'smoothstep(.36,1.,uP)'},er=mix(-.6,1.25,fd)+d*.2,g0=n2*.62+(1.-v)*.42+n1*.12,al=smoothstep(er,er+.14,g0),rim=(1.-smoothstep(er+.04,er+.24,g0))*al*step(.01,fd),ends=smoothstep(0.,.05,vU)*smoothstep(1.,.95,vU);
 if(vW<0.){float g=exp(vW*24.);put(c1*1.5+c2*g,g*.8*al*ends,.25);return;}
 float e=exp(-v*19.),wi=smoothstep(1.,.62,v+(n1-.5)*.75),ie=smoothstep(.02,.35,wi)*smoothstep(.95,.45,wi),fl=smoothstep(.56,.86,n1*.55+n3*.52)*(1.-v*.45),hd=${loop ? '0.' : 'exp(-pw(d*15.,2.))'};
 put(c0+c1*(fl*.75+ie*.8+rim)+c2*(e*1.5+rim*.9+hd+ie*.45+fl*fl*.35),(wi*.98+e+hd*.6)*al*ends,.97);}`, { u }), null, order);
}
// 얇은 직선 참격 수백 개를 한 번의 그리기로. 항목: { p 중심, d 방향(길이 포함), w 반폭, t 시작, l 길이(초), b 핏빛 번짐, c 휘는 정도 }
function cuts(K, list, { order = 9, seg = 8 } = {}) {
  const a = [], b = [], c = []; for (const e of list) { a.push(...e.p, e.t || 0); b.push(...e.d, e.w); c.push(e.l, e.c || 0, K.rnd(), e.b ? 1 : 0); }
  return K.add(grid(K.THREE, seg, 1), K.mat(`attribute vec4 iA,iB,iC;varying vec2 q;varying float vK,vS,vB;vec3 P(float u,float k){return iA.xyz+iB.xyz*(u-.5+.12*(ez(k)-.5))+normalize(cross(iB.xyz,vec3(.31,.9,.2)))*iC.y*(4.*u*(1.-u)-.6);}void main(){float k=(uT-iA.w)/iC.x;vK=k;vS=iC.z;vB=iC.w;if(k<0.||k>1.){${OFF}}
 float u=position.x;q=vec2(u,(position.y*2.-1.)*2.4);vec4 p=modelViewMatrix*vec4(P(u,k),1.),n=modelViewMatrix*vec4(P(u+.02,k),1.);vec3 d=normalize(n.xyz-p.xyz+1e-5),s=normalize(cross(d,normalize(p.xyz))+1e-5);p.xyz+=s*q.y*iB.w*(1.25-.5*ez(k));gl_Position=projectionMatrix*p;}`,
  `varying vec2 q;varying float vK,vS,vB;void main(){float u=q.x,y=abs(q.y),hd=ez(vK*3.4)*1.08;if(u>hd)discard;float tp=pw(sin(3.14159*pw(u,.85)),.85),n=texture2D(tN,vec2(u*.9-uT*1.5+vS*7.,vS*5.+q.y*.1)).a,m=texture2D(tN,vec2(u*1.6+vS*3.,vS*9.+q.y*.06)).r;
 float fd=smoothstep(.34,1.,vK),er=mix(-.3,1.15,fd),g=m*.6+u*.45,al=smoothstep(er,er+.12,g),rim=(1.-smoothstep(er+.03,er+.22,g))*step(.01,fd),aa=fwidth(q.y)+.01,in_=tp-y,bd=smoothstep(0.,aa,in_),ed=1.-smoothstep(.24,.24+aa+.12,in_),ht=exp(-pw((hd-u)*13.,2.)),fl=smoothstep(.62,.8,n)*.7;
 float ha=exp(-max(-in_,0.)*2.6)*tp*smoothstep(2.4,1.7,y);vec3 c=c0+c1*fl+c2*(ed+rim+ht+fl*fl*.4),hc=mix(c1*1.2+c2*.25,d1*1.2+d2*.12,vB);gl_FragColor=vec4((tm(c)*bd+tm(hc)*ha*(1.-bd)*.6)*al,(bd+ha*(1.-bd)*.12)*al);}`, { a: W, b: B }), { iA: a, iB: b, iC: c }, order);
}
// 화면 기준 방향 → 벡터. 카메라가 뒤(-Z)에 있으므로 오른쪽 = -X. 0 왼→오, PI 오→왼, PI/2 아래→위
const DR = (a, l, z = 0) => [-Math.cos(a) * l * Math.sqrt(1 - z * z), Math.sin(a) * l * Math.sqrt(1 - z * z), z * l];
const shardGeo = (T) => new T.OctahedronGeometry(1, 0).scale(0.3, 1.3, 0.16);
const bits = (K, n, r, o, d) => debris(K, shardGeo(K.THREE), fling(K, K.n(n), r, o), { base: [0.012, 0.012, 0.02], b2: [0.75, 0.78, 0.9], gloss: 60, spec: 1.2, spin: 11, a: W, ...d });
const ink = (K, X, o = {}) => bills(K, X.map((e) => (e.k === 'star' ? { ...e, s: e.s.map((v) => v * 0.7) } : e)), { a: W, b: B, smoke: K.o.enemy ? [0.2, 0.02, 0.03] : INK, ...o });
// 여러 도형을 색과 함께 하나로 합친다. 항목: [도형, 색, 빛남, x, y, z, rz]
function fuse(T, list) {
  const P = [], N = [], A = []; for (const [g0, c, em, x = 0, y = 0, z = 0, rz = 0] of list) { let g = g0.index ? g0.toNonIndexed() : g0; if (rz) g.rotateZ(rz); g.translate(x, y, z); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) A.push(...c, em); g.dispose(); g0.dispose(); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('aC', new T.Float32BufferAttribute(A, 4)); return g;
}
// 신사: 이중 지붕 + 붉은 기둥 + 금줄. 앞 = -Z
function shrineGeo(T, low) {
  const L = [], wd = [0.022, 0.014, 0.018], rd = [0.42, 0.02, 0.035], tl = [0.018, 0.016, 0.028], st = [0.075, 0.065, 0.08], bn = [0.8, 0.74, 0.6], rp = [0.62, 0.48, 0.24], pa = [0.9, 0.9, 0.92];
  const bx = (w, h, d) => new T.BoxGeometry(w, h, d), cy = (a, b, h) => new T.CylinderGeometry(a, b, h, low ? 7 : 10);
  const hy = (k, h) => h * (1 - k) ** 1.55;
  const roof = (w, d, h, l, y) => { for (const [s, c, dy, hh_] of [[1, tl, 0, h], [1.03, rd, -0.17, h * 0.9]]) { const g = new T.PlaneGeometry(2, 2, low ? 12 : 22, low ? 12 : 22), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i), m = Math.max(Math.abs(u), Math.abs(v)); p.setXYZ(i, u * w * s / 2, hy(m, hh_) + l * Math.abs(u * v) ** 2.5, -v * d * s / 2); } g.computeVertexNormals(); L.push([g, c, 0, 0, y + dy, 0]); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (let i = 0; i < (low ? 5 : 9); i++) { const k = 0.25 + i * (low ? 0.17 : 0.085); L.push([new T.SphereGeometry(0.13, 6, 5), bn, 0, a * w / 2 * k, y + hy(k, h) + l * (k * k) ** 2.5 + 0.06, b * d / 2 * k]); } };
  L.push([bx(9, 0.7, 6), st, 0, 0, 0.35, 0], [bx(7.8, 0.6, 5), st, 0, 0, 1, 0]); for (let i = 0; i < 4; i++) L.push([bx(3.2, 0.32, 0.5), st, 0, 0, 1.15 - i * 0.32, -2.75 - i * 0.45]);
  for (const x of [-3.1, -1.25, 1.25, 3.1]) for (const z of [-1.7, 1.7]) L.push([cy(0.21, 0.26, 3.2), rd, 0, x, 2.9, z]);
  L.push([bx(5.8, 2.7, 2.6), wd, 0, 0, 2.6, 0.3], [bx(7, 0.32, 4.1), wd, 0, 0, 4.4, 0], [bx(2, 2.2, 0.1), [0.5, 0.01, 0.02], 1, 0, 2.4, -1.05]);
  for (let i = -3; i < 4; i++) L.push([bx(0.09, 2.3, 0.08), wd, 0, i * 0.31, 2.4, -1.13]); for (let i = 0; i < 3; i++) L.push([bx(2.1, 0.09, 0.08), wd, 0, 0, 1.7 + i * 0.7, -1.14]);
  roof(10.4, 7.6, 2.1, 1, 4.5); L.push([bx(4, 1.3, 2.4), wd, 0, 0, 6.3, 0], [bx(2.4, 0.5, 0.1), [0.5, 0.01, 0.02], 0.7, 0, 6.2, -1.22]); roof(6.8, 5, 2.3, 0.85, 6.9);
  L.push([cy(0.07, 0.13, 1.7), bn, 0, 0, 9.7, 0], [new T.TorusGeometry(0.42, 0.07, 6, 20), bn, 0, 0, 9.9, 0]);
  const cv = new T.QuadraticBezierCurve3(new T.Vector3(-3.1, 4.05, -2.1), new T.Vector3(0, 3.1, -2.4), new T.Vector3(3.1, 4.05, -2.1)); L.push([new T.TubeGeometry(cv, 16, 0.14, 6), rp, 0]);
  for (const t of [0.18, 0.39, 0.61, 0.82]) { const q = cv.getPoint(t); for (let i = 0; i < 3; i++) L.push([bx(0.24, 0.26, 0.03), pa, 0.1, q.x + (i % 2 ? 0.09 : -0.05), q.y - 0.24 - i * 0.23, q.z - 0.1]); }
  for (const x of [-4.5, 4.5]) L.push([cy(0.3, 0.3, 0.7), [0.6, 0.03, 0.02], 1.3, x, 3.6, -3.1], [cy(0.2, 0.32, 0.14), wd, 0, x, 4, -3.1], [cy(0.32, 0.2, 0.14), wd, 0, x, 3.2, -3.1], [cy(0.02, 0.02, 1), wd, 0, x, 4.5, -3.1]);
  return fuse(T, L);
}
// 해골. 앞 = -Z
function skullGeo(T) {
  const L = [], bn = [0.72, 0.66, 0.52], dk = [0.012, 0.008, 0.012], sp = (r, a, b, x = 1, y = 1, z = 1) => new T.SphereGeometry(r, a, b).scale(x, y, z);
  L.push([sp(0.5, 12, 9, 1, 0.92, 1.1), bn, 0, 0, 0.12, 0], [new T.BoxGeometry(0.5, 0.3, 0.4), bn, 0, 0, -0.3, -0.28], [new T.BoxGeometry(0.42, 0.13, 0.34), [0.55, 0.49, 0.37], 0, 0, -0.52, -0.27]);
  for (const s of [-1, 1]) L.push([sp(0.155, 7, 5, 1, 1.1, 0.6), dk, 0, s * 0.2, 0.03, -0.45], [sp(0.045, 5, 4), [0.6, 0.01, 0.02], 1.2, s * 0.2, 0.03, -0.55], [sp(0.13, 6, 4), bn, 0, s * 0.33, -0.14, -0.34]);
  L.push([new T.ConeGeometry(0.07, 0.14, 3), dk, 0, 0, -0.15, -0.52]); for (let i = -2; i < 3; i++) L.push([new T.BoxGeometry(0.02, 0.17, 0.02), dk, 0, i * 0.09, -0.42, -0.48]);
  return fuse(T, L);
}
// 신사와 해골에 같이 쓰는 표면: 은은한 결 + 테두리 빛, 끝날 때 흰 날처럼 타들어 간다
const STONE = `varying vec3 vN,vV,vO;varying vec4 vC;varying float vY;void main(){if(vY<0.)discard;float n=texture2D(tN,vO.xy*.23+vO.z*.17).a,m=texture2D(tN,vO.zy*.5+vO.x*.3).r,fd=smoothstep(uL-.75,uL,uT),ds=n*.65+m*.35-mix(-.15,1.1,fd);if(ds<0.)discard;vec3 b=vC.rgb*(.62+.75*n);vec3 c=shade(vN,vV,b,34.,.22);float f=pw(1.-abs(dot(normalize(vN),normalize(vV))),3.);c+=d1*f*.14+c1*f*.05+(d1*1.5+d2*.35)*vC.a*(.75+.25*sin(uT*7.+vO.x*3.));c+=(c2+d1*.4)*(1.-smoothstep(0.,.09,ds))*step(.01,fd);gl_FragColor=vec4(tm(c),1.);}`;

export const EFFECTS = {
  // ═════ 평타 ═════  원점 = 캐릭터 발밑, 앞 = +Z
  ink_a1: (THREE, opt) => { // 1타 정권: 왼→오
    const K = kit(THREE, opt, { r: 2.1, life: 0.34, seed: 5 }, W, B), { r, life: L } = K.o, X = [], R = K.rnd;
    inkBlade(K, { r, w: r * 0.36, span: 2, dir: 1, tilt: 0.35, h: 1 });
    X.push({ k: 'star', p: [0, 1.05, r * 0.8], s: [r * 0.3, r * 0.6], t: L * 0.12, l: L * 0.5 });
    for (let i = 0; i < K.n(28, 13); i++) { const u = (i + 0.5) / K.n(28, 13), a = (u - 0.5) * 1.9; X.push({ k: i % 4 ? 'spark' : 'smoke', p: [-Math.sin(a) * r * 0.78, 1 + (u - 0.5) * 0.35, Math.cos(a) * r * 0.78], d: [-Math.cos(a) * 0.45, 0.4 * R() - 0.1, Math.cos(a) * r * 0.16], s: i % 4 ? 0.024 : [0.12, 0.28], t: L * 0.4 * u, l: L * 0.58, b: i % 5 === 0 }); }
    ink(K, X, { g: 1.5 }); return K.end(false);
  },
  ink_a2: (THREE, opt) => { // 2타 돌려차기: 오→왼, 두 겹
    const K = kit(THREE, opt, { r: 2.5, life: 0.42, seed: 9 }, W, B), { r, life: L } = K.o, X = [], R = K.rnd;
    inkBlade(K, { r, w: r * 0.4, span: 2.7, dir: -1, tilt: 0.55, h: 1.1 }); inkBlade(K, { r: r * 0.8, w: r * 0.16, span: 2.5, dir: -1, tilt: -0.3, h: 0.75, lag: 0.16, order: 6 });
    floor(K, r, r, `float h=ez(uP*2.4),u=.5-a/2.7;if(abs(a)>1.35)discard;u=1.-u;float n=texture2D(tN,vec2(a*.9-uT,r*.5)).a,e=exp(-pw(abs(r-.95)*26.,2.));col=c0+c1*e;al=(e*.9+smoothstep(.4,.95,r)*.4*n)*step(r,.985)*step(1.-u,h)*(1.-smoothstep(.4,1.,uP));oc=.8;`);
    for (let i = 0; i < K.n(40, 18); i++) { const u = (i + 0.5) / K.n(40, 18), a = -(u - 0.5) * 2.6; X.push({ k: i % 4 ? 'spark' : 'smoke', p: [-Math.sin(a) * r * 0.76, 1.1 - (u - 0.5) * 0.2, Math.cos(a) * r * 0.76], d: [Math.cos(a) * 0.55, 0.5 * R() - 0.1, Math.sin(-a) * 0.4 + 0.2], s: i % 4 ? 0.027 : [0.16, 0.36], t: L * 0.4 * u, l: L * 0.58, b: i % 5 === 0 }); }
    ink(K, X, { g: 1.5 }); return K.end(false);
  },
  // 3타 날아가는 참격 (반복). 원점 = 날 끝, 가는 방향 = +Z. 사라질 때 fade(0~1)
  ink_a3: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1.7, y: 1, seed: 13 }, W, B), { r, y } = K.o, X = [], R = K.rnd, uF = { value: 0 }, u = { uF };
    for (const [ro, d, s] of [[0.5, 1, 1], [-0.55, -1, 0.92]]) inkBlade(K, { r: r * 1.75 * s, w: r * 0.36, span: 1.35, dir: d, roll: ro, tilt: 0, h: y, loop: true, z0: r * 1.75 * s, u });
    floor(K, r * 0.95, r * 0.9, `float f=1.-abs(q.x);float n=texture2D(tN,vec2(q.x*2.,q.y*.4+uT*3.)).a;al=exp(-abs(q.x)*5.)*smoothstep(.9,-.2,q.y)*smoothstep(-1.,-.5,q.y)*(.4+n)*.9;col=c0+c1*exp(-abs(q.x)*24.)*1.4+d1*.15;oc=.85;`);
    for (let i = 0; i < K.n(46, 20); i++) { const x = (R() * 2 - 1) * r * 0.95; X.push({ k: i % 4 ? 'spark' : 'smoke', p: [x, y + x * (i % 2 ? 0.45 : -0.5), -0.3 - Math.abs(x) * 0.5], d: [x * 0.2, 0.4 * (R() - 0.3), -1.2 - 1.6 * R()], s: i % 4 ? 0.026 : [0.16, 0.36], t: R(), l: 0.22 + 0.25 * R(), b: i % 6 === 0 }); }
    ink(K, X, { loop: 1, g: 0, push: 0 });
    const e = K.end(true); e.fade = (v) => { uF.value = v; }; return e;
  },
  ink_hit: (THREE, opt) => { // 피격. a = 첫 베기 방향(0 왼→오, 3.14 오→왼)
    const K = kit(THREE, opt, { r: 0.95, y: 1, a: 0.3, life: 0.42, seed: 17 }, W, B), { r, y, a, life: L } = K.o, X = [], R = K.rnd;
    cuts(K, [[0, 1, 0], [2.6, 0.85, 0.05], [-0.9, 0.7, 0.1], [1.5, 0.55, 0.12]].map(([d, s, t], i) => ({ p: [(R() - 0.5) * 0.2, y + (R() - 0.5) * 0.3, -0.2], d: DR(a + d, r * 2.3 * s), w: 0.085 * s, t: t * L * 1.6, l: L * 0.72, c: (R() - 0.5) * 0.4, b: i === 1 })), { order: 13 });
    ring(K, r, { life: L * 0.8, h: 0.14, w: 0.5, y: 0.05, seg: 36 }); bits(K, 12, r, { v: 4, s: 0.11, life: L, min: 0.5, hot: 0 }, { y, g: 13 });
    X.push({ k: 'star', p: [0, y, -0.2], s: [r * 0.35, r * 0.85], l: L * 0.4 });
    for (let i = 0; i < K.n(8, 4); i++) X.push({ k: 'smoke', p: [0, y, 0], d: pol(R() * 6.283, r * 0.55, 0.3 * (R() - 0.3)), s: [0.14, 0.36], l: L * (0.6 + 0.3 * R()) });
    for (let i = 0; i < K.n(26, 12); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.4 + 0.5 * R()), 0.9 * (R() - 0.3)), s: 0.024, l: L * (0.5 + 0.45 * R()), b: i % 4 === 0 });
    ink(K, X, { g: 3, push: 1.3 }); return K.end(false);
  },
  // ═════ 가젯: 불꽃 ═════
  ink_g_ball: (THREE, opt) => { // 날아가는 불꽃 (반복). 원점 = 중심, 방향 = +Z
    const K = kit(THREE, opt, { r: 0.34, seed: 19 }, E, Y), { r } = K.o, X = [], R = K.rnd;
    plasma(K, r * 0.72, { y: 0, sp: 3 });
    ribbon(K, many(K.n(8, 5), (i) => [R(), i / 8, R(), i % 2]).flat(), K.n(16, 10), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+uT*11.-u*5.,Q=${f3(r)}*(.95-.7*u);return vec3(cos(a)*Q,sin(a)*Q,.1-u*(.9+A.z*.9));}`, `${f3(r * 0.42)}*(1.-u*.7)`, { frag: `float n=texture2D(tN,vec2(q.x*.7+uT*1.8+vI*3.,q.y*.2+vI)).a,s=exp(-pw(abs(n-.5)*11.,1.3));put(c0+a1*(.4+s)+a2*s*s*.5*(1.-q.x),(.3+s)*(1.-y*y)*pw(1.-q.x,.7)*smoothstep(0.,.1,q.x),.5);` });
    X.push({ k: 'glow', p: [0, 0, 0], s: r * 2.6, t: 5e5, l: 1e6 });
    for (let i = 0; i < K.n(34, 15); i++) { const a = R() * 6.283, s = r * 0.4; X.push({ k: i % 3 ? 'spark' : 'flame', p: [Math.cos(a) * s, Math.sin(a) * s, 0], d: [Math.cos(a) * s * 1.4, Math.sin(a) * s * 1.4 + 0.15, -0.9 - 1.1 * R()], s: i % 3 ? 0.026 : [r * 0.95, r * 0.3], t: R(), l: 0.25 + 0.25 * R(), b: i % 2 }); }
    const m = bills(K, X, { loop: 1, g: 0, push: -0.2 }); m.material.vertexShader = m.material.vertexShader.replace('p.y=max(p.y,.05);', ''); return K.end(true);
  },
  // 터지고 0.1초 뒤 불기둥이 솟는다. 피해 범위 = r
  ink_g_boom: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 2, len: 5, life: 1.7, seed: 23 }, E, Y), { r, len: H, life: L } = K.o, X = [], R = K.rnd, T0 = 0.1, UP = `(uT<${f3(T0)}?0.:1.-exp(-(uT-${f3(T0)})*11.)*cos((uT-${f3(T0)})*9.))`, DN = `smoothstep(${f3(L * 0.5)},${f3(L * 0.86)},uT)`;
    floor(K, r, r, SCORCH); ring(K, r, { life: 0.5, h: 0.6, w: r * 0.45 }); ring(K, r * 0.9, { t0: T0, life: 0.55, h: 0.9, w: r * 0.3, a: Y });
    K.add(grid(THREE, K.n(36, 22), K.n(20, 12), 3), K.mat(`varying float vU,vH,vL;varying vec3 vN,vV;void main(){float v=position.y,l=position.z,a=position.x*6.28318,g=${UP};vU=position.x;vH=v;vL=l;float q=${f3(r * 0.5)}*mix(1.,.42,l*.5)*(.72+.5*exp(-v*7.)+.28*v*v)*(1.+.07*sin(a*3.+uT*9.-v*8.)+.05*sin(a*5.-uT*13.))*min(g*1.2,1.1)*(1.-${DN}*.45);vec2 sw=vec2(sin(uT*3.+v*3.),cos(uT*2.6+v*2.7))*.13*v;vN=normalMatrix*vec3(cos(a),.1,sin(a));vec4 m=modelViewMatrix*vec4(cos(a)*q+sw.x,.02+v*${f3(H)}*g*(.84+l*.1),sin(a)*q+sw.y,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying float vU,vH,vL;varying vec3 vN,vV;void main(){float f=abs(dot(normalize(vN),normalize(vV))),t=uT*(2.3+vL*.5);float n=texture2D(tN,vec2(vU*2.+vH*.5+vL*.3,vH*.75-t*.62)).a,m=texture2D(tN,vec2(vU*4.-vH*.7,vH*1.3-t)).g,w=texture2D(tN,vec2(vU*1.+.4,vH*.4-t*.35)).r;float x=n*.5+m*.32+w*.3,cut=mix(.12,.88,pw(vH,1.25))+${DN}*.75,h=x-cut+.1;if(h<0.)discard;float ed=smoothstep(0.,.07,h),hot=clamp(h*1.35+vL*.12-vH*.18,0.,1.2);float st=exp(-pw(abs(m-.52)*12.,2.));
 put(c0*(1.4-hot)+c1*smoothstep(.06,.42,hot)*(.75+st*.5)+c2*(pw(hot,2.6)*.8+st*hot*.35),ed*(.5+.5*f)*smoothstep(0.,.02,vH+.01),.72);}`), null, 6);
    X.push(...boom(K, r, 0.75, { n: 16, core: 8, sparks: 46, b: 0.3, hi: 0.9 }));
    for (let i = 0; i < K.n(40, 18); i++) { const a = R() * 6.283, t = T0 + R() * L * 0.42; X.push({ k: 'flame', p: pol(a, r * 0.38 * R(), 0.2 + R()), d: pol(a + 1.4, r * 0.3, H * (0.45 + 0.4 * R())), s: [0.42 + 0.2 * R(), 0.12], t, l: 0.4 + 0.25 * R(), b: i % 3 === 0 }); }
    for (let i = 0; i < K.n(80, 34); i++) { const a = R() * 6.283; X.push({ k: 'spark', p: pol(a, r * 0.4 * R(), 0.2), d: pol(a + 0.8, r * (0.2 + 0.6 * R()), H * (0.4 + 0.75 * R())), s: 0.03, t: T0 + R() * L * 0.42, l: 0.45 + 0.4 * R(), b: i % 2 }); }
    for (let i = 0; i < K.n(12, 6); i++) X.push({ k: 'smoke', p: pol(R() * 6.283, 0.3, H * 0.7), d: pol(R() * 6.283, 0.5, 0.9), s: [0.4, 0.95], t: 0.45 + R() * 0.45, l: 0.75 });
    debris(K, rockGeo(THREE), fling(K, K.n(16, 8), r * 0.96, { v: 7, s: 0.11, life: 0.8, min: 0.4, hot: 1 }), { y: 0.1, g: 17, base: [0.1, 0.08, 0.09] });
    bills(K, X, { g: 1.5, smoke: [0.12, 0.085, 0.08] }); return K.end(false);
  },
  // ═════ 궁극기 ═════  네 개를 같은 원점에 순서대로: field(0초) → shrine(0.25) → storm(1.4) → end(5.7)
  ink_ult_field: (THREE, opt) => { // 핏빛 영역. 바깥 흰 선 = 실제 범위 r
    const K = kit(THREE, opt, { r: 5, life: 6.6, seed: 29 }, B, W), { r, life: L } = K.o, X = [], R = K.rnd, G = `(ez(uT*1.7)*(1.-smoothstep(uL-.5,uL,uT)))`;
    floor(K, r * 1.02, r * 1.02, `float g=ez(uT*1.7),fo=1.-smoothstep(uL-.55,uL,uT);float n=texture2D(tN,vec2(a*.4775+r*.5+uT*.09,r*.8-uT*.1)).a,m=texture2D(tN,vec2(a*.955-r*.8-uT*.13,r*1.2+uT*.07)).g,w=texture2D(tN,q*1.3+uT*.03).r;float rr=r*1.02+(n-.5)*.05*(1.4-g),x=g-rr;if(x<-.03)discard;float s=exp(-pw(abs(n-.5)*30.,1.2))+.7*exp(-pw(abs(m-.5)*36.,1.2)),ln=exp(-pw(abs(x-.018)*70.,2.))+exp(-max(x,0.)*24.)*.25;
 col=vec3(.012,.001,.004)+c0*(.25+w*.7)+c1*s*(.16+.3*r)+d2*ln*1.1+d1*exp(-pw(abs(r-.72)*60.,2.))*.4*step(.5,fract(a*7.64+uT*.3));al=max(.94*smoothstep(-.01,.02,x),ln)*fo*smoothstep(1.,.99,r);oc=.96;`);
    ring(K, r, { life: 0.7, h: 1.1, w: r * 0.3, a: W });
    ribbon(K, many(K.n(9, 5), (i) => [R(), i / 9, i % 2 ? 1 : -1, i % 3 ? 0 : 1]).flat(), K.n(34, 20), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+A.z*uT*(.5+A.x*.7)+u*2.4*A.z,Q=${f3(r)}*(.55+.4*A.x)*${G};return vec3(cos(a)*Q,.25+A.x*.7+sin(a*2.+uT*1.5+A.y*9.)*.2,sin(a)*Q);}`, `.2*sin(3.14159*u)*${G}`, { frag: `float n=texture2D(tN,vec2(q.x*.55-uT*.6+vI*3.,q.y*.2+vI)).a,s=exp(-pw(abs(n-.5)*13.,1.3));put(c0*.8+a1*(.15+s*.7)+a2*s*s*.2,(.2+s*.7)*pw(1.-y*y,1.4)*sin(3.14159*q.x),.55);` });
    for (let i = 0; i < K.n(60, 26); i++) X.push({ k: i % 6 ? 'spark' : 'flame', p: pol(R() * 6.283, r * 0.95 * Math.sqrt(R()), 0.05), d: [0, 0.9 + 1.1 * R(), 0], s: i % 6 ? 0.026 : [0.24, 0.1], t: 0.4 + R() * (L - 1.8), l: 0.9 + 0.5 * R(), b: i % 4 === 0 });
    bills(K, X, { g: 0, push: 0.3 }); return K.end(false);
  },
  ink_ult_shrine: (THREE, opt) => { // 거대한 신사 + 해골 더미 + 검은 해. 신사는 앞쪽 끝(+Z)에 솟는다
    const K = kit(THREE, opt, { r: 5, y: 0.7, life: 6.2, seed: 31 }, W, B), { r, y: S, life: L } = K.o, X = [], R = K.rnd, Z = r * 0.92, GR = `(1.-exp(-uT*5.2)*cos(uT*6.5))`;
    K.add(shrineGeo(THREE, K.low), K.mat(`attribute vec4 aC;varying vec3 vN,vV,vO;varying vec4 vC;varying float vY;void main(){vO=position;vC=aC;vN=normalMatrix*normal;vec3 p=position*${f3(S)};p.y-=${f3(S * 11)}*(1.-${GR});p.x+=sin(uT*70.)*.05*exp(-uT*4.);p.z+=${f3(Z)};vY=p.y;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, STONE, { solid: true }), null, 2);
    const a = [], b = [], n = K.n(96, 46); for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, pile = i < n * 0.74; let x, z, h; if (pile) { const q = Math.sqrt(R()) * 1.75, t = R() * 6.283; x = s * r * 0.62 + Math.cos(t) * q; z = r * 0.55 + Math.sin(t) * q * 0.8; h = Math.max(0, 1 - q / 1.85) * 1.75 * Math.sqrt(0.6 + 0.4 * R()); } else { const t = (R() * 2 - 1) * 1.1; x = Math.sin(t) * r * 0.9 + (Math.abs(t) < 0.4 ? s * 1.6 : 0); z = Math.cos(t) * r * 0.62 - 0.6; h = 0; } const sc = 0.44 + 0.26 * R(); a.push(x, h + sc * 0.42, z, sc); b.push(R() * 2 - 1, R() * 2 - 1, (h > 0.7 ? 0.35 : 0.12) + 0.45 * R(), R()); }
    K.add(skullGeo(THREE), K.mat(`attribute vec4 aC,iA,iB;varying vec3 vN,vV,vO;varying vec4 vC;varying float vY;void main(){float t=(uT-.25-iB.z)/.5,k=clamp(t,0.,1.);if(t<0.){${OFF}}vO=position*2.+iA.xyz;vC=aC;mat3 M=rotAx(vec3(0.,1.,0.),iB.x*.8+(1.-k)*4.)*rotAx(normalize(vec3(1.,0.,iB.y)),iB.y*.4+(1.-k)*7.);vN=normalMatrix*(M*normal);vec3 p=M*position*iA.w;p+=vec3(iA.x,mix(-.8,iA.y,ez(k))+sin(3.14159*k)*2.1*(1.-k*.45),iA.z);p.y+=.05*exp(-max(t-1.,0.)*6.)*sin(t*30.);vY=p.y+.3;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, STONE, { solid: true }), { iA: a, iB: b }, 2);
    K.add(new THREE.PlaneGeometry(2, 2), K.mat(`varying vec2 q;void main(){q=position.xy*1.6;vec4 m=modelViewMatrix*vec4(0.,${f3(S * 8.6)},${f3(Z + 2.4)},1.);m.xy+=q*${f3(S * 5)};gl_Position=projectionMatrix*m;}`,
      `varying vec2 q;void main(){float k=ez((uT-.1)*1.5)*(1.-smoothstep(uL-.7,uL,uT)),r=length(q)/max(k,.01),a=atan(q.y,q.x);if(k<.02)discard;float n=texture2D(tN,vec2(a*.4775+uT*.05,r*.3-uT*.18)).a,m=texture2D(tN,vec2(a*.955-uT*.07,r*.5-uT*.25)).g;float o=max(r-1.,0.),bd=1.-smoothstep(.985,1.,r),ri=exp(-pw(abs(r-1.)*42.,1.3)),fl=pw(n*.6+m*.55,3.)*exp(-o*4.2)*step(1.,r),s=exp(-pw(abs(n-.5)*30.,1.2))*bd*r*r;float e=smoothstep(1.6,1.25,length(q));vec3 c=c0*.6+c1*s*.2+c2*ri*1.1+(d1*1.2+c1*.3)*fl*1.7;gl_FragColor=vec4(tm(c)*max(bd,clamp(ri+fl*1.6,0.,1.))*e,bd+ri*.4*e+fl*.25*e);}`), null, 1);
    for (let i = 0; i < K.n(34, 16); i++) X.push({ k: 'smoke', p: [(R() - 0.5) * r * 1.5, 0.15, Z - 2.4 + R()], d: [(R() - 0.5) * 2, 0.7 * R(), -1.4 * R()], s: [0.4, 1.05], t: i < 24 ? 0.5 * R() : L - 0.9 + 0.2 * R(), l: 0.7 + 0.35 * R() });
    ink(K, X, { smoke: [0.12, 0.03, 0.045], g: 0 }); return K.end(false);
  },
  // 참격 폭풍. n = 참격 수. 전부 그리기 1번
  ink_ult_storm: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 5, n: 3200, life: 4.4, seed: 37 }, W, B), { r, life: L } = K.o, n = K.low ? Math.ceil(K.o.n * 0.45) : K.o.n, X = [], S = [], R = K.rnd, PI = Math.PI, D = [0, PI, 0.5, PI - 0.5, -0.5, PI + 0.5, 0.95, PI - 0.95, PI / 2, -PI / 2, -0.95, PI + 0.95], end = L - 0.45;
    const spot = () => { let x, z; do { const a = R() * 6.283, q = r * 0.93 * Math.sqrt(R()); x = Math.cos(a) * q; z = Math.sin(a) * q; } while (Math.hypot(x, z) < 1.05); return [x, z]; };
    const wv = Math.floor(end / 0.14), per = 10, vn = wv * per, sc = Math.floor(n * 0.08); // 0.14초마다 같은 방향으로 10개씩 몰아친다
    for (let v = 0; v < wv; v++) { const a = D[(v * 5 + (R() * 3 | 0)) % D.length] + (R() - 0.5) * 0.2, z = (R() * 1.5 - 0.45) * r * 0.6, x0 = (R() - 0.5) * r * 0.5, g = 0.34 + 0.14 * R(); for (let i = 0; i < per; i++) { const o = (i - 4.5) * g; S.push({ p: [x0 + Math.sin(a) * o, 2 + Math.cos(a) * o, z], d: DR(a + (R() - 0.5) * 0.05, r * (1.1 + 0.6 * R())), w: 0.055 + 0.035 * R(), t: 0.05 + v * 0.14 + i * 0.013, l: 0.38, c: 0.25, b: v % 4 === 0 }); } }
    for (let i = 0; i < n - vn - sc; i++) { const t = end * Math.pow(R(), 0.72), [x, z] = spot(), a = D[R() * D.length | 0] + (R() - 0.5) * 0.5, q = R(), y = 0.25 + 4 * Math.pow(R(), 1.5); S.push({ p: [x, y, z], d: DR(a, r * (0.4 + 0.75 * R()), (R() - 0.5) * 0.9), w: q < 0.45 ? 0.016 + 0.014 * R() : q < 0.94 ? 0.045 + 0.035 * R() : 0.1 + 0.05 * R(), t, l: 0.28 + 0.18 * R(), c: (R() - 0.5) * 0.7, b: R() < 0.22 }); }
    for (let i = 0; i < sc; i++) { const [x, z] = spot(), a = R() * 6.283, l = Math.min(0.9 + 1.3 * R(), 2 * (r - Math.hypot(x, z)) + 0.4); S.push({ p: [x, 0.045, z], d: [Math.cos(a) * l, 0, Math.sin(a) * l], w: 0.03 + 0.03 * R(), t: end * Math.pow(R(), 0.8), l: 0.8, b: i % 2 }); } // 바닥에 남는 자국
    cuts(K, S);
    for (let i = 0; i < K.n(170, 70); i++) { const [x, z] = spot(), a = D[R() * D.length | 0]; X.push({ k: i % 7 ? 'spark' : 'star', p: [x, 0.3 + 2 * R(), z], d: DR(a, 1 + R()), s: i % 7 ? 0.026 : [0.12, 0.42], t: end * R(), l: 0.25 + 0.2 * R(), b: i % 3 === 0 }); }
    for (let i = 0; i < K.n(40, 18); i++) { const [x, z] = spot(); X.push({ k: 'smoke', p: [x, 0.12, z], d: [0, 0.5 * R(), 0], s: [0.2, 0.55], t: end * R(), l: 0.5 }); }
    ink(K, X, { g: 1, smoke: [0.12, 0.03, 0.045] }); return K.end(false);
  },
  ink_ult_end: (THREE, opt) => { // 마무리: 왼→오, 오→왼 교차 일섬
    const K = kit(THREE, opt, { r: 5, life: 0.95, seed: 41 }, W, B), { r, life: L } = K.o, X = [], S = [], R = K.rnd;
    S.push({ p: [0, 1.9, 0], d: DR(-0.2, r * 3.4), w: 0.42, t: 0, l: L * 0.8, c: 0.5 }, { p: [0, 1.9, -0.2], d: DR(Math.PI + 0.24, r * 3.4), w: 0.34, t: 0.07, l: L * 0.78, c: -0.5, b: 1 });
    for (let i = 0; i < K.n(40, 18); i++) { const a = R() * 6.283, q = r * 0.75 * Math.sqrt(R()); S.push({ p: [Math.cos(a) * q, 0.4 + 2.2 * R(), Math.sin(a) * q], d: DR(R() * 6.283, r * (0.4 + 0.4 * R())), w: 0.02 + 0.04 * R(), t: 0.1 + 0.16 * R(), l: 0.4, b: i % 3 === 0 }); }
    cuts(K, S, { order: 13, seg: 20 }); ring(K, r, { t0: 0.05, life: L * 0.7, h: 1.2, w: r * 0.4 }); ring(K, r * 0.9, { t0: 0.14, life: L * 0.7, h: 0.6, w: r * 0.25, a: B });
    bits(K, 60, r * 0.95, { v: 8, s: 0.18, life: L * 0.95, min: 0.2, hot: 0 }, { y: 0.8, g: 16 });
    X.push({ k: 'star', p: [0, 1.9, -0.3], s: [1, 3.4], t: 0.03, l: L * 0.35 });
    for (let i = 0; i < K.n(90, 40); i++) X.push({ k: 'spark', p: [0, 1.2, 0], d: pol(R() * 6.283, r * (0.4 + 0.55 * R()), 1.8 * R() - 0.4), s: 0.036, t: 0.05 * R(), l: L * (0.45 + 0.4 * R()), b: i % 3 === 0 });
    for (let i = 0; i < K.n(24, 11); i++) X.push({ k: 'smoke', p: [0, 0.4, 0], d: pol(R() * 6.283, r * (0.5 + 0.35 * R()), 0.4 * R()), s: [0.4, 0.95], t: 0.04, l: L * (0.6 + 0.3 * R()) });
    ink(K, X, { g: 2 }); return K.end(false);
  },
};

// blood_vfx3d.js 에서 같은 도구를 같이 써요
export { kit, grid, bills, floor, ring, ribbon, pol, W, B, f3, many };
