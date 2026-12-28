// 캡틴 실드 스킬 이펙트 (three.js 0.170). 다른 *_vfx3d.js와 쓰는 방법이 같습니다. 이 파일 하나만 있으면 됩니다.
// const fx = EFFECTS.이름(THREE, { r, life, enemy, low, ... }); scene.add(fx.object);  매 프레임 if (!fx.update(t, dt)) fx.dispose();
// 1 = 바닥 한 칸, 앞 = +Z, 원점 = 발밑. [반복]은 끝낼 때 dispose()
// 모든 이펙트 공통 옵션: enemy(상대 팀 색), low(가벼운 버전)
//
// 주문서의 12개 
//   captain_swing        { r:2.5, ang:110, dir:1|-1 }   0.14초에 맞고 0.45초에 끝
//   captain_hit          { big }                        0.35초
//   captain_rush_start                                  0.5초
//   captain_rush         { fast:2스타파워 }              [반복]
//   captain_slam         { r:2.4 }                      0.1초에 쾅, 1.2초에 끝
//   captain_shield_get                                  0.6초
//   captain_shield       .setAmount(0~1) .hit()         [반복]
//   captain_shield_break                                0.6초
//   captain_throw        { r:0.55, back, plate }        [반복] plate:true면 방패 모양도 그림
//   captain_mark_cast    { r:4.5 }                      0.6초
//   captain_mark         { life:5 } .hit()              life초
//   captain_mark_hit                                    0.4초
// 덤: captain_wallhit   부메랑은 벽을 통과하지도 부수지도 못함. 벽에 닿으면 이걸 부르고 바로 돌아오기 (-Z = 튕겨 나가는 쪽)
//     captain_catch     돌아온 방패를 잡을 때
//     captain_heal_fly  { to:{x,z} = 상대→나 }  표식 회복 빛이 나에게 날아옴. fx.hits[0].t초에 회복 (상대 위치에 두고 회전하지 않기)
//     captain_ko        { to:{x,z} = 상대→나 }  1스타파워 처치 보호막. fx.hits[0].t초에 보호막
// shieldGeometry(THREE, enemy) = 미리보기용 방패 모형 (정점 색, 앞면 +Z)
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

// 캡틴 실드: 금빛 S + 빨강·파랑 햇살 방패. 색 [짙은, 중간, 뜨거운]
const BR = [[0.42, 0.19, 0], [2.2, 1.22, 0.12], [2.8, 2.25, 0.95]]; // 금색 #FFC93A
const EM = [[0.015, 0.06, 0.36], [0.13, 0.55, 1.9], [0.8, 1.65, 2.7]]; // 파랑 #2463C4
const SIL = [[0.42, 0.47, 0.56], [1.0, 1.13, 1.38], [2.3, 2.45, 2.7]], CRD = [[0.3, 0.008, 0.015], [1.55, 0.13, 0.15], [2.2, 0.75, 0.65]]; // 은색, 빨강
const DA = lin(0xc3ccd9), DB = lin(0x2463c4), DG = lin(0xffc93a);
const VC = (K, c) => `vec3(${K.base(c).map(f3).join(',')})`; // 상대 팀이면 빨강 계열로
// 문장: 위아래가 뾰족한 S. e.x = S, e.y = 동그란 판 안쪽
const EMB = `vec2 emb(vec2 p){float r=length(p);p*=1.12;vec2 q=p.y>0.?p:-p;q.x/=1.22;vec2 h=q-vec2(0.,.235);float a=atan(h.y,h.x),l=length(h);bool gap=a>-1.5708&&a<.42;float d=gap?min(length(h-.235*vec2(.913,.408)),length(q)):abs(l-.235);d-=.128;float tp=max(abs(q.x)-.30*(1.-(q.y-.44)/.38),max(.44-q.y,q.y-.80));d=min(d,tp);return vec2(1.-smoothstep(-.015,.02,d),1.-smoothstep(.93,.97,r));}`;
function plate(THREE, foe) { // 방패 (앞면 +Z): 은테, 금테, 햇살 무늬, 금빛 S
  const T = THREE, L = [], cy = (r, d, z, c, n = 32) => L.push([new T.CylinderGeometry(r, r, d, n).rotateX(Math.PI / 2).translate(0, 0, z), c]);
  cy(0.95, 0.1, 0.02, 0xc3ccd9); cy(0.78, 0.1, 0.05, 0xf0b428);
  for (let i = 0; i < 16; i++) L.push([new T.CylinderGeometry(0.72, 0.72, 0.1, 2, 1, false, (i / 16) * 6.2832, 6.2832 / 16).rotateX(Math.PI / 2).translate(0, 0, 0.07), i % 2 ? (foe ? 0x8a1f2b : 0x2463c4) : 0xc42c37]);
  for (let i = 0; i < 12; i++) L.push([new T.SphereGeometry(0.045, 6, 5).translate(Math.cos(i * 0.5236) * 0.86, Math.sin(i * 0.5236) * 0.86, 0.08), 0xf2f5fa]);
  const pt = []; for (let i = 0; i <= 14; i++) { const a = 0.42 + (i / 14) * (4.712 - 0.42); pt.push(new T.Vector3(Math.cos(a) * 0.235 * 1.25, 0.235 + Math.sin(a) * 0.235, 0.17)); }
  const all = [...pt, ...pt.slice(0, -1).reverse().map((v) => new T.Vector3(-v.x, -v.y, v.z))]; L.push([new T.TubeGeometry(new T.CatmullRomCurve3(all), 44, 0.1, 6), 0xffc93a]);
  for (const q of [1, -1]) L.push([new T.ConeGeometry(0.16, 0.3, 4).rotateZ(q > 0 ? 0 : Math.PI).translate(0, q * 0.62, 0.16), 0xffc93a]);
  return parts(T, L);
}
const solo = (K, L, fn, t0 = 0, g = 0) => stage(K, { g, t0: t0 + (K.off || 0), L }, fn);

// 카메라를 보는 회전 (물건의 앞면 +Z가 화면 쪽)
const FACE = `transpose(mat3(modelViewMatrix)/length(modelViewMatrix[0].xyz))`;
// 바닥 햇살 문양: 16갈래. R = 뻗은 길이(0~1), 결과 rc = 색, ra = 진하기
const RAYS = (K) => `float n=texture2D(tN,q*.9+.1).a,n2=texture2D(tN,q*2.3+.4).r,w=fract(a*8./6.28318+.25),s=step(.5,w),e=min(abs(w-.5),min(w,1.-w))*2.;float sg=e*r*.39;vec3 cb=${VC(K, [0.03, 0.17, 0.75])},cr=${VC(K, [0.72, 0.025, 0.05])};float tipR=R*mix(1.,.82,s),in_=1.-smoothstep(tipR-.02,tipR,r+(.5-e)*.22);float ed=(1.-smoothstep(.006,.016,sg))*step(.2,r);float rimr=1.-smoothstep(.0,.03,abs(r+(.5-e)*.22-tipR+.02));vec3 rc=mix(cb,cr,s)*(.55+.75*n)*(.8+.4*smoothstep(.45,.6,n2));rc=mix(rc,${VC(K, [1.5, 0.82, 0.1])}*(.7+.5*n),max(ed,rimr));float ra=in_*(.72+.28*n);`;
// 휘어진 방패판의 모양(SDF, 음수 = 안쪽)
const HEAT_S = `float hs(vec2 p){p.x=abs(p.x);float w=.66*pw(1.-clamp((-p.y-.05)/.95,0.,1.),.62);return max(p.x-w,p.y-.78+.12*p.x*p.x*2.2-.05*cos(p.x*6.));}`;
function slab(T) { const sh = new T.Shape(); [[-0.5, -0.6], [0.5, -0.6], [0.42, 0.25], [0.12, 0.72], [-0.2, 0.5], [-0.4, 0.55]].forEach((p, i) => sh[i ? 'lineTo' : 'moveTo'](...p)); return new T.ExtrudeGeometry(sh, { depth: 0.34, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.07, bevelSegments: 1 }).translate(0, 0, -0.17); }

export const EFFECTS = {
  // ═════ 일반 공격: 방패로 크게 휘두르기. dir 1 = 왼→오, -1 = 오→왼 (번갈아) ═════
  captain_swing: (THREE, opt) => {
    const K = make(THREE, opt, { r: 2.5, ang: 110, dir: 1, life: 0.45, seed: 5 }, SIL, BR), { r, ang, dir, life: L } = K.o, arc = (ang * Math.PI) / 180, R = K.rnd;
    solo(K, L, () => { arcBlade(K, { r, w: r * 0.46, h: 0.85, span: arc, tilt: -0.5 * dir, dir }); arcBlade(K, { r: r * 0.99, w: r * 0.13, h: 0.93, span: arc * 0.97, tilt: -0.5 * dir, dir, a: BR, order: 9 }); arcBlade(K, { r: r * 0.8, w: r * 0.2, h: 0.66, span: arc * 0.9, tilt: -0.4 * dir, dir, a: EM, lag: 0.12, order: 8 }); arcBlade(K, { r: r * 0.6, w: r * 0.14, h: 0.52, span: arc * 0.8, tilt: -0.3 * dir, dir, a: CRD, lag: 0.2, order: 8 }); });
    solo(K, L, () => { floor(K, r, r, `float h=${f3(arc / 2)},x=(a*${f3(-dir)}+h)/(2.*h),hd=ez(uP*2.);if(abs(a)>h||x>hd)discard;float n=texture2D(tN,vec2(a*2.,r*.5)).a,m=texture2D(tN,vec2(a*.7,r*3.-uT)).r;float s=smoothstep(.25,.95,r)*step(r,.985);float gr=smoothstep(.60,.72,n)*smoothstep(.55,.9,r);s*=smoothstep(0.,.25,x)*smoothstep(1.,.75,x);gr*=smoothstep(0.,.15,x)*smoothstep(1.,.85,x);col=d0*.6+d1*(.3+m*.5)+d2*gr*.5;al=(s*.25*(.4+m)+gr*.7)*(1.-smoothstep(.35,1.,uP));oc=.75;`);
      bills(K, [...many(K.n(34, 15), () => { const x = R(), a = (x - 0.5) * arc * -dir, d = r * (0.6 + 0.35 * R()); return { k: 'spark', p: [Math.sin(a) * d, 0.5 + 0.6 * R(), Math.cos(a) * d], d: [Math.sin(a - dir * 0.8) * 0.9, 0.5 * R(), Math.cos(a - dir * 0.8) * 0.9], s: 0.034, t: x * L * 0.24, l: 0.24 + 0.16 * R(), b: R() < 0.6 }; }), ...many(K.n(12, 6), () => { const x = R(), a = (x - 0.5) * arc * -dir; return { k: 'smoke', p: [Math.sin(a) * r * 0.75, 0.12, Math.cos(a) * r * 0.75], d: [Math.sin(a) * 0.4, 0.12, Math.cos(a) * 0.4], s: [0.18, 0.44], t: x * L * 0.24, l: 0.36 }; })], { smoke: [0.55, 0.48, 0.42], g: 4 }); });
    return fin(K, [{ t: 0.14, kind: 'damage', r, arc }]);
  },
  // 방패에 맞는 순간. big = 세게 (돌진, 찍기)
  captain_hit: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.05, big: false, life: 0.35, seed: 7 }, BR, SIL), r = K.o.r * (K.o.big ? 1.45 : 1), R = K.rnd;
    pop(K, 0, 0, 0, { r, a: BR, b: SIL, n: K.o.big ? 30 : 18, L: 0.33, y: 0.95 });
    solo(K, 0.26, () => ribbon(K, many(K.n(8, 5), (i) => [i, i / 8, R(), i % 2]).flat(), 6, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+A.z*.6,d=${f3(r)}*(.25+.75*ez(uP*1.6))*mix(.45,1.15,u);return vec3(cos(a)*d,.95+sin(A.z*20.)*.35*u,sin(a)*d);}`, `${f3(r * 0.11)}*sin(3.14159*u)*(1.-uP)`, { frag: `float c=1.-smoothstep(.2,.9,y);put(a1*1.2+a2*c*.8,c,.7);` }));
    solo(K, 0.35, (L) => debris(K, rockGeo(THREE), fling(K, K.n(K.o.big ? 14 : 7, 4), r * 1.1, { v: 5, s: 0.075, life: L, hot: 0.5 }), { base: DA, b2: DG, y: 0.8, g: 13, gloss: 60, spec: 1 }));
    return fin(K);
  },

  // ═════ 궁극기: 돌진 (몸에 붙여서 반복, +Z가 앞) → 찍기 ═════
  captain_rush_start: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.5, life: 0.5, seed: 9 }, EM, BR), r = K.o.r, R = K.rnd;
    solo(K, 0.5, (L) => { ring(K, r * 1.25, { life: L * 0.75, h: 0.45, w: 0.8, a: BR }); floor(K, r, r, SCORCH); bills(K, [{ k: 'star', p: [0, 0.9, 0.4], s: [0.8, 1.9], l: 0.24, b: 1 }, ...many(K.n(22, 11), () => { const a = (R() - 0.5) * 1.5; return { k: 'smoke', p: [0, 0.2, 0], d: [Math.sin(a) * r * 1.2, 0.35 * R(), -Math.cos(a) * r * (0.7 + 0.8 * R())], s: [0.25, 0.65], l: L * (0.6 + 0.35 * R()) }; })], { smoke: [0.62, 0.53, 0.45] }); });
    return fin(K);
  },
  captain_rush: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.05, fast: false, seed: 11 }, EM, BR), { r, fast } = K.o, R = K.rnd, sp = fast ? 1.55 : 1, len = fast ? 3.8 : 2.7;
    solo(K, 1, () => {
      // 앞을 가르는 충격 껍질
      for (const [i, col] of [[0, EM], [1, BR]]) K.add(grid(THREE, K.n(40, 22), K.n(12, 7)), K.mat(`varying vec2 q;void main(){q=position.xy;float a=(q.x-.5)*3.0,v=q.y,g=min(1.,uT*7.);float n=texture2D(tN,vec2(q.x*1.5,v*.7-uT*${f3(1.6 * sp)})).a;float w=${f3(r * (i ? 0.82 : 1.06))}*(1.+v*.75)+n*v*.28;vec3 p=vec3(sin(a)*w,.95+cos(a)*cos(q.x*3.14159-1.5708)*.0+sin(q.x*3.14159)*${f3(r * (i ? 0.62 : 0.86))}*(1.-v*.35)-.5*(1.-sin(q.x*3.14159)),${f3(r * (i ? 0.98 : 1.12))}*cos(a*.72)-v*${f3(len * (i ? 0.7 : 1))}*g);p.y=max(p.y,.06);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
        `varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*2.2,q.y*.7-uT*${f3(2.6 * sp)})).a,m=texture2D(tN,vec2(q.x*5.,q.y*.45-uT*${f3(3.8 * sp)})).g;float st=smoothstep(.45,.85,n*.6+m*.5),e=exp(-q.y*11.),ed=smoothstep(0.,.08,q.x)*smoothstep(1.,.92,q.x),f=pw(1.-q.y,1.5);put(c0*1.2+c1*(st*1.1+e)+c2*(e*.9+st*st*f*.6),(e*.9+st*f*.85+f*.12)*ed,.5);}`, { a: col }), null, 8 + i);
      ribbon(K, many(K.n(14, 7), (i) => [i, i / 14, R(), i % 2]).flat(), 10, `vec3 P(float u,vec4 A,float st){float f=fract(uT*${f3(2.4 * sp)}+A.z),a=A.y*6.283;float w=${f3(r)}*(.75+.5*A.z);return vec3(cos(a)*w,.95+sin(a)*w*.75,1.2-f*${f3(len * 1.5)}-u*${f3(1.1 * sp)});}`, `.045*sin(3.14159*u)*sin(3.14159*fract(uT*${f3(2.4 * sp)}+A.z))`, { a: CRD, b: CRD });
      ribbon(K, many(K.n(4, 3), (i) => [i, i / 4 + 0.125, R(), 0]).flat(), 16, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283;return vec3(cos(a)*.42+sin(u*7.-uT*15.+A.x*2.)*.10*u,1.+sin(a)*.42+cos(u*6.-uT*13.+A.x)*.08*u,.3-u*${f3(len * 1.15)}*min(1.,uT*6.));}`, `.17*(1.-u)`, { a: CRD, b: CRD });
      bills(K, [...many(K.n(fast ? 34 : 22, 11), (i) => ({ k: fast && i % 2 ? 'flame' : 'smoke', p: [(R() - 0.5) * 1.2, 0.15 + 0.2 * R(), -0.3], d: [(R() - 0.5) * 0.9, 0.35 * R(), -len * (0.5 + 0.6 * R())], s: [0.22, 0.55], t: R(), l: 0.34 + 0.2 * R(), b: 0 })), ...many(K.n(26, 12), () => ({ k: 'spark', p: [(R() - 0.5) * 1.6, 0.1, 0.7], d: [(R() - 0.5) * 1.5, 0.5 * R(), -len * (0.6 + 0.6 * R())], s: 0.035, t: R(), l: 0.22 + 0.2 * R(), b: 1 }))], { loop: 1, a: BR, b: BR, smoke: [0.6, 0.51, 0.43], g: 2 });
      floor(K, r * 0.95, len * 0.75, `float n=texture2D(tN,vec2(q.x*.8,q.y*.3+uT*${f3(1.5 * sp)})).a;col=c1*(.4+n)+c2*pw(n,4.);al=(1.-smoothstep(.3,1.,r))*smoothstep(.35,.8,n+.25*(1.-abs(q.x)))*.7;oc=.4;`); });
    return fin(K, [], true);
  },
  // 돌진 끝: 방패로 땅을 찍고 보호막 획득
  captain_slam: (THREE, opt) => {
    const K = make(THREE, opt, { r: 2.4, life: 1.2, seed: 13 }, BR, EM), { r } = K.o, L = K.o.life - 0.1, R = K.rnd;
    // 0~0.1초: 커다란 빛의 방패가 내려꽂힌다
    solo(K, 0.16, () => { K.add(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), K.mat(`varying vec2 q;void main(){q=position.xz;float x=clamp(uT/.1,0.,1.);x*=x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x*${f3(r * 0.62)}*(1.35-.35*x),mix(2.6,.12,x),position.z*${f3(r * 0.62)}*(1.35-.35*x),1.);}`, `${EMB}varying vec2 q;void main(){float r=length(q),a=atan(q.x,q.y);if(r>1.)discard;float w=step(.5,fract(a*8./6.28318+.25));vec2 m=emb(vec2(-q.x,q.y)/.62);float rm=smoothstep(.84,.88,r);vec3 col=mix(mix(d1,${VC(K, CRD[1])},w)*.7,c1*1.1+c2*.3,max(m.x,rm));put(col,(.5+.5*max(m.x,rm))*smoothstep(0.,.05,uT)*(1.-smoothstep(.1,.16,uT)),.75);}`), null, 12);
      ribbon(K, many(K.n(10, 6), (i) => [i, i / 10, R(), 0]).flat(), 5, `vec3 P(float u,vec4 A,float st){float x=clamp(uT/.1,0.,1.);float a=A.y*6.283;return vec3(sin(a)*${f3(r * 0.6)},mix(2.6,.1,x*x)+u*1.6*(1.-x*x),cos(a)*${f3(r * 0.6)});}`, `.05*(1.-u)`); });
    K.off = 0.1;
    solo(K, L, () => {
      // 갈라진 땅: 틈에서 금빛이 새어 나온다
      floor(K, r * 1.12, r * 1.12, `float n=texture2D(tN,q*.55+.2).r,m=texture2D(tN,q*1.15).a,m2=texture2D(tN,q*2.1+.3).g;float sec=6.28318/11.,id=floor(a/sec+.5),da=abs(a-id*sec+(n-.5)*.55*r+(m2-.5)*.12);float wd=.05*(1.-r)*(.6+hh(id+4.))+.008,re=step(r,.6+.38*hh(id+9.));float br=(1.-smoothstep(wd,wd+.012,da*r))*re,gl=exp(-max(da*r-wd,0.)*16.)*re;float cr=max(br,(1.-smoothstep(.0,.035,abs(m-.5)))*(1.-smoothstep(.45,.85,r)));float g=smoothstep(0.,.06,uP),f=1.-smoothstep(.7,1.,uP),ht=pw(1.-uP,1.3);cr*=step(r,g*1.1);float dk=(1.-smoothstep(.45,1.,r+(n-.5)*.5))*.55;col=mix(vec3(.015,.012,.02),(c1*1.4+c2*.9*ht)*ht,cr)+c1*gl*ht*.30*g;al=max(dk,cr)*g*f;oc=mix(1.,.7,cr*ht);`, { order: 1 });
      // 방패 무늬 햇살 + 금빛 S
      FNF(floor(K, r * 0.86, r * 0.86, `float R=ez(uP*7.);${RAYS(K)}float f=1.-smoothstep(.0,.16,uP*1.9-1.05+r*.35+(n-.5)*.7),bn=smoothstep(.0,.06,uP*1.9-1.13+r*.35+(n-.5)*.7)*f;float ht=pw(1.-uP,4.);col=rc*(1.+ht*1.2)+c1*bn*1.6;al=ra*f;vec2 m=vec2(gs(r*7.)*1.,1.-smoothstep(.50,.51,r));float mk=smoothstep(.02,.08,uP)*f;{float w8=abs(fract(a*8./6.28318)-.5)*2.;m.x=max(m.x,(1.-smoothstep(.0,.05,w8-1.+r*2.3))*step(r,.46)*(.55+.45*n));}float sh_=gs((q.x+q.y*.5+1.2-uP*4.)*5.);col=mix(col,${VC(K, [0.008, 0.02, 0.07])},m.y*mk*.92);float rg=1.-smoothstep(.02,.035,abs(r-.52*.97));col=mix(col,c1*(.75+.35*n)+c2*(.12+sh_*.6+ht),max(m.x,rg)*mk);al=max(al,max(m.y,rg)*mk*.95);oc=.95;`, { y: 0.05, order: 2 }), EMB); });
    // 솟아오른 땅 조각
    solo(K, L, () => toy(K, slab(THREE), { iA: many(K.n(15, 9), (i) => [(i + 0.25 + 0.5 * R()) / K.n(15, 9), R(), R(), R()]).flat() }, `float a=A.x*6.28318,x=clamp((t-.02-A.w*.05)/.16,0.,1.),up=1.-pw(1.-x,3.);up+=.18*sin(3.14159*x);float dn=smoothstep(.62,1.,k+A.y*.08);float z=.30+.34*A.y*A.y;float d=${f3(r)}*(.74+.16*A.z);c=vec3(sin(a)*d,(up-1.)*2.2*z-.02-dn*2.2*z+.62*z,cos(a)*d);s=1.;P*=vec3(z*1.05*(1.-.35*clamp(P.y,0.,1.)),z*(1.45+1.1*A.w),z);R=rotAx(vec3(0.,1.,0.),a)*rotAx(vec3(1.,0.,0.),.35+.5*A.z)*rotAx(vec3(0.,0.,1.),(A.y-.5)*.5);`, { gl: 24, sp: 0.35, glow: 0, fs: `float n=texture2D(tN,vO.xy*.7+vA.yz).a,n2=texture2D(tN,vO.xy*1.9+vO.z).r;b=mix(vec3(.10,.085,.10),vec3(.34,.29,.27),n)*(.7+.6*n2);b+=c1*1.6*exp(-max(vO.y+.45,0.)*4.5)*pw(1.-uP,1.6);b+=c1*.8*(1.-smoothstep(.0,.05,abs(n2-.5)))*pw(1.-uP,3.);` }));
    // 충격파: 반구 껍질 + 두꺼운 고리 두 겹
    solo(K, 0.34, () => K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;float g=ez(uP*1.3);vec3 p=vec3(position.x,max(position.y,0.)*.62,position.z)*${f3(r * 1.02)}*(.2+.8*g);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){if(vO.y<0.)discard;float f=pw(1.-abs(dot(normalize(vN),normalize(vV))),2.2);float n=texture2D(tN,vec2(atan(vO.x,vO.z)*.955,vO.y*.6-uT*2.)).a;float o=pw(1.-uP,1.4);put(c1*(.6+n)+c2*f*.5,(f*.9+smoothstep(.55,.8,n)*.25+exp(-vO.y*9.)*.5)*o,.35);}`, { side: THREE.FrontSide }), null, 7));
    solo(K, 0.6, (l) => { ring(K, r * 1.12, { life: l * 0.7, h: 0.55, w: 0.9 }); ring(K, r * 1.0, { t0: 0.1, life: l * 0.8, h: 0.3, w: 0.7, a: SIL }); });
    // 틈에서 곧게 뿜는 빛 칼날
    solo(K, 0.5, () => ribbon(K, many(K.n(22, 12), (i) => [i, i / K.n(22, 12) + 0.03 * R(), R(), i % 5 === 4 ? 1 : 0]).flat(), 5, `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318,g=1.-pw(1.-clamp((uT-A.z*.05)*7.,0.,1.),3.),l=${f3(r)}*(.35+.75*fract(A.z*7.))*g,b=smoothstep(.35,1.,uP)*.8;float x=mix(b,1.,u)*l,d=${f3(r * 0.24)}+x*.62;return vec3(sin(a)*d,.04+x*.80,cos(a)*d);}`, `${f3(r * 0.085)}*(.5+A.z)*(1.-u)*smoothstep(0.,.06,uT)*(1.-uP*.6)`, { b: SIL, frag: `float n=texture2D(tN,vec2(q.x*1.6-uT*3.,y*.3)).a,c=1.-smoothstep(.05,.55,y),e=1.-smoothstep(.45,1.,y);put(a1*(.9+n*.5)+a2*c*.6,e*(.55+.6*n)*(1.-smoothstep(.55,1.,uP)),.5);` }));
    solo(K, 0.95, (l) => { bills(K, [{ k: 'star', p: [0, 0.3, 0], s: [0.8, 2.0], l: 0.16 }, ...many(K.n(30, 14), (i) => { const a = (i / 30) * 6.283 + R() * 0.2; return { k: 'smoke', p: pol(a, r * 0.8, 0.1), d: pol(a, r * (0.35 + 0.25 * R()), 0.22 * R()), s: [0.2, 0.5 + 0.2 * R()], l: l * (0.6 + 0.35 * R()) }; }), ...many(K.n(54, 24), () => { const a = R() * 6.283; return { k: 'spark', p: pol(a, r * 0.2, 0.2), d: pol(a, r * (0.4 + 0.75 * R()), 0.6 + 1.7 * R()), s: 0.036, l: 0.4 + 0.45 * R(), b: 0 }; })], { smoke: [0.5, 0.45, 0.42], g: 6 });
      debris(K, rockGeo(THREE), fling(K, K.n(22, 11), r, { v: 8, s: 0.11, life: l, hot: 0.8 }), { base: [0.24, 0.2, 0.19], y: 0.2, g: 20 }); });
    return fin(K, [{ t: 0.1, kind: 'damage', r }, { t: 0.2, kind: 'shield' }]);
  },

  // ═════ 보호막 (몸에 붙여서 반복). amount가 클수록 방패판이 많다. hit() = 맞았을 때 ═════
  captain_shield: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.98, plates: 5, seed: 17 }, EM, BR), { r, plates: n } = K.o, uA = { value: 1 }, uH = { value: -9 }; let now = 0, want = 1; const PR = r * 1.2, PH = 1.12, PW = 0.84, sp = PW / PR;
    solo(K, 1, () => {
      // 에너지 막: 꼭대기에서 햇살 결이 흘러내린다. 가운데는 비워서 캐릭터가 보인다
      const d = K.add(orbGeo(K), K.mat(`uniform float uA;varying vec3 vN,vV,vO;void main(){vO=position;float g=ez(uT*4.);vec3 p=position*vec3(${f3(r * 1.06)},1.08,${f3(r * 1.06)})*(.7+.3*g)+vec3(0.,.98,0.);p.y=max(p.y,.02);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `uniform float uA,uH;varying vec3 vN,vV,vO;void main(){vec3 N=normalize(vN);float f=1.-max(dot(N,normalize(vV)),0.),ri=pw(f,2.4);float a=atan(vO.x,vO.z),h=acos(clamp(vO.y,-1.,1.))/3.14159;float n=texture2D(tN,vec2(a*.4775+uT*.05,h*1.1-uT*.35)).a,n2=texture2D(tN,vec2(a*.955-uT*.08,h*.7-uT*.6)).r;float w=abs(fract(a*8./6.28318+uT*.06)-.5)*2.;float rib=pw(w,10.)*(.5+1.1*n);float st=smoothstep(.5,.78,n*.65+n2*.45);float hq=max(uT-uH,0.),hb=exp(-hq*6.)*step(uH,uT),wv=gs((h-hq*2.6)*9.)*hb;float ap=smoothstep(0.,.25,uT*2.-h),ed=gs((uT*2.2-h)*8.);float o=.35+.65*uA;float sp_=pw(max(dot(N,normalize(vec3(-.45,.65,.6))),0.),50.);put(c1*(.55+ri*1.1+st*.5)+d1*(ed+rib*ri*1.2)+c2*(ri*ri*.6+sp_*.9+wv*.8+hb*ri),(ri*.85+rib*(.20+ri*.8)+st*(.06+ri*.35)+.05+sp_*.8+wv*.6+hb*.12+ed*.5)*ap*o,.6);}`, { side: THREE.FrontSide }), null, 7);
      // 떠서 도는 방패판: 금테, 파란 판, 금빛 S. 빛을 받는 볼록한 면
      const inst = many(n, (i) => [i / n, i, 0, 0]).flat(), m = K.add(new THREE.PlaneGeometry(2, 2, 10, 4), K.mat(`attribute vec4 iA;uniform float uA;varying vec2 q;varying vec3 vN,vV;varying float vO,vB;void main(){q=position.xy;float on=clamp(uA*${f3(n)}-iA.y,0.,1.);vO=on;float g=1.-pw(1.-clamp(uT*3.2-iA.x*.7,0.,1.),3.);float a=iA.x*6.28318+uT*.75+(1.-g)*2.2+q.x*${f3(sp)}*.62;float R=${f3(PR)}*(1.7-.7*g)+.05*(1.-q.x*q.x);float y=.92+sin(uT*1.8+iA.y*1.7)*.05+q.y*${f3(PH * 0.5)}*mix(.6,1.,step(.001,on));vec3 rd=vec3(sin(a),0.,cos(a));vB=g;vN=normalMatrix*normalize(rd+vec3(cos(a),0.,-sin(a))*q.x*.35+vec3(0.,q.y*.35,0.));vec4 mv=modelViewMatrix*vec4(rd.x*R,y,rd.z*R,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
        `uniform float uH;${HEAT_S}${EMB}varying vec2 q;varying vec3 vN,vV;varying float vO,vB;void main(){if(vO<=0.)discard;vec2 p=vec2(q.x*.80,q.y*.98-.08);float d=hs(p);if(d>.03)discard;float e=.02;vec2 gd=vec2(hs(p+vec2(e,0.))-d,hs(p+vec2(0.,e))-d)/e;vec3 N=normalize(vN),V=normalize(vV);float bk=step(dot(N,V),0.);float bv=smoothstep(-.13,-.10,d)*(1.-smoothstep(-.03,.0,d));float bz=(d+.065)/.065;vec3 T=normalize(vec3(gd*bz*1.1,1.));vec3 M=normalize(N*T.z+vec3(T.x,T.y,0.)*(1.-2.*bk)*.9);float li=max(dot(M,normalize(vec3(-.4,.8,.5))),0.),s=pw(max(dot(M,normalize(vec3(-.3,.75,.65))),0.),24.);vec2 em=emb(vec2(p.x,p.y-.10)/.52);float n=texture2D(tN,p*.6+vec2(iq(vB),-uT*.12)).a;float hb=exp(-max(uT-uH,0.)*7.)*step(uH,uT),sw=gs((p.x+p.y*.7+2.2-fract(uT*.4)*5.)*4.5);vec3 pan=c1*(.18+.32*n+.25*li)+c0*.8+c1*exp(d*9.)*.55;vec3 gd_=d1*(.38+.62*li)+d2*(s*.9+sw*.35);vec3 col=mix(pan+c2*(sw*.22+hb*.5),gd_,max(bv,em.x*(1.-bk)));float al=mix(.62,.97,max(bv,em.x*(1.-bk)))*(1.-smoothstep(-.012,.004,d));al*=mix(1.,.42,bk)*(.25+.75*smoothstep(0.,.6,vO))*vB;float dis=smoothstep(vO-.1,vO+.1,n*.9);al*=1.-dis*step(vO,.98);put(col,al,.95);}`.replace('iq(vB)', 'vB*.3')), { iA: inst }, 8);
      for (const x of [d, m]) { x.material.uniforms.uH = uH; x.material.uniforms.uA = uA; } 
      floor(K, r * 1.35, r * 1.35, `float w=fract(a*8./6.28318+uT*.06),e=abs(w-.5)*2.;float ln=1.-smoothstep(.012,.03,abs(r-.80));float n=texture2D(tN,vec2(a*.955+uT*.1,r-uT*.4)).a;float ry=(1.-smoothstep(.0,.08,1.-e+(r-.82)*4.2-.35))*smoothstep(.82,.835,r);col=mix(c1*(.7+n*.6)+c2*ln*.2,d1*(.7+.4*n),ry);al=(ln*.8+ry*.8+smoothstep(.35,.8,r)*step(r,.8)*.28*(.4+n))*smoothstep(0.,.25,uT);oc=.6;`); });
    const e = fin(K, [], true), up = e.update; e.update = (t, d = 0.016) => { uA.value += (want - uA.value) * (1 - Math.exp(-14 * d)); return up((now = t), d); }; e.setAmount = (v) => { want = Math.max(0, Math.min(1, v)); }; e.hit = () => { uH.value = now; }; return e;
  },
  // 보호막을 얻는 순간
  captain_shield_get: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.25, life: 0.6, seed: 47 }, EM, BR), r = K.o.r, R = K.rnd;
    solo(K, 0.6, () => { ring(K, r * 1.25, { life: 0.42, h: 0.5, w: 0.7, a: EM });
      FNF(floor(K, r * 1.1, r * 1.1, `float R=ez(uP*5.);${RAYS(K)}float f=1.-smoothstep(.45,1.,uP);col=rc*1.15+c2*.5*pw(1.-uP,4.);al=ra*f;oc=.9;`), '');
      // 몸을 감아 오르는 빛 띠 (파랑과 금색)
      ribbon(K, many(K.n(6, 4), (i) => [i, i / K.n(6, 4), R(), i % 2]).flat(), K.n(26, 14), `vec3 P(float u,vec4 A,float st){float x=ez(uT*3.2)*1.25-u*.55;float a=A.y*6.283+x*4.6;float w=${f3(r * 0.86)}*sqrt(max(1.-pw(abs(clamp(x,0.,1.)*1.9-.85),2.),.02));return vec3(sin(a)*w,.05+clamp(x,0.,1.)*2.05,cos(a)*w);}`, `.15*sin(3.14159*u)*(1.-uP*.7)`, { frag: `float n=texture2D(tN,vec2(q.x*2.-uT*3.,y*.4)).a,c=exp(-y*y*14.),e=1.-smoothstep(.4,1.,y);put(a1*(1.+n*.5)+a2*c*.7,e*(.5+.6*n)*(1.-smoothstep(.55,1.,uP)),.55);` });
      // 바닥에서 솟는 빛 기둥 커튼
      K.add(grid(THREE, K.n(48, 28), 6), K.mat(`varying vec2 q;void main(){q=position.xy;float a=q.x*6.28318,g=ez(uP*3.);gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*${f3(r * 0.9)},.03+q.y*1.7*g,sin(a)*${f3(r * 0.9)},1.);}`, `varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*4.,q.y*.4-uT*1.6)).a,w=abs(fract(q.x*8.)-.5)*2.;float b=pw(1.-q.y,1.8);put(c1*(.5+n)+d1*pw(w,8.)*b+c2*exp(-q.y*10.)*.6,(b*smoothstep(.35,.8,n)*.7+exp(-q.y*10.)*.6)*(1.-smoothstep(.35,.95,uP)),.4);}`), null, 9);
      bills(K, [{ k: 'star', p: [0, 2.0, 0], s: [0.3, 1.1], t: 0.24, l: 0.26, b: 1 }, ...many(K.n(30, 14), () => ({ k: 'spark', p: pol(R() * 6.283, 0.85 + 0.3 * R(), 0.1), d: [0, 1.3 + 1.0 * R(), 0], s: 0.032, t: 0.2 * R(), l: 0.4, b: R() < 0.6 }))], { g: 0 }); });
    return fin(K);
  },
  captain_shield_break: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.1, life: 0.6, seed: 19 }, EM, BR), r = K.o.r, R = K.rnd;
    solo(K, 0.6, (L) => { const s = new THREE.Shape(); s.moveTo(-0.5, 0.4); s.lineTo(0.6, 0.25); s.lineTo(0.1, -0.7); s.closePath(); debris(K, new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }), many(K.n(24, 12), () => { const a = R() * 6.283; return [Math.cos(a), Math.sin(a), r * (1.0 + 0.5 * R()), 1 + 3.5 * R(), 0.2 * (0.6 + 0.8 * R()), 0, L * (0.7 + 0.3 * R()), 1]; }), { base: DB, b2: lin(0x8fd0ff), y: 0.95, g: 9, gloss: 70, spec: 1.2, start: 0.7 }); ring(K, r * 1.2, { life: 0.4, h: 0.25, w: 0.5 }); bills(K, [{ k: 'star', p: [0, 1, 0], s: [0.7, 1.6], l: 0.22 }]); });
    return fin(K);
  },

  // ═════ 1가젯: 부메랑 방패. 날아가는 방패(반복, +Z가 진행 방향). back = 돌아올 때 ═════
  captain_throw: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.55, back: false, plate: false, seed: 23 }, BR, SIL), { r, back, enemy } = K.o, R = K.rnd, dr = back ? -1 : 1;
    solo(K, 1, () => { if (K.o.plate) toy(K, plate(THREE, enemy), null, `s=${f3(r * 1.02)};P.y+=.1;c=vec3(0.,.95+sin(t*9.)*.03,0.);R=rotAx(vec3(1.,0.,0.),-.28)*rotAx(vec3(0.,1.,0.),t*${f3(24 * dr)})*rotAx(vec3(1.,0.,0.),-1.5708);`, { gl: 60, sp: 1.1, glow: 0.25, order: 6 });
      K.add(grid(THREE, K.n(56, 32), 5), K.mat(`varying vec2 q;void main(){q=position.xy;float a=q.x*6.28318,R=${f3(r)}*mix(1.28,.62,q.y);float y=.95-sin(.28)*sin(a)*R;gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*R,y,sin(a)*R*.96,1.);}`, `varying vec2 q;void main(){float s=fract(q.x*2.${dr > 0 ? '+' : '-'}uT*5.2);s=${dr > 0 ? 's' : '1.-s'};float n=texture2D(tN,vec2(q.x*3.-uT*${f3(4 * dr)},q.y)).a;float e=gs((q.y-.12)*8.),t=pw(s,2.2);put(c1*(t+.2)+c2*e*t,(e*(.35+t)+(1.-q.y)*t*.55*(.5+n)),.45);}`), null, 9);
      ribbon(K, many(K.n(7, 4), (i) => [i, i / 6 - 0.5, R(), i % 2]).flat(), 14, `vec3 P(float u,vec4 A,float st){return vec3(A.y*${f3(r * 2)}*(1.-u*.55),.95+sin(u*8.-uT*16.+A.x*2.)*.09*u,-.15-u*(1.5+A.z*1.1)*min(1.,uT*6.));}`, `.085*(1.-u)`, { frag: `float c=exp(-y*y*20.),g=exp(-y*y*4.)*(1.-y);put(a1*1.1+a2*c*.8,(c+g*.5)*pw(1.-q.x,1.3),.45);` });
      floor(K, r * 1.5, r * 1.5, `col=c1*.6;al=(1.-smoothstep(.1,1.,r))*.5;oc=.35;`);
      bills(K, many(K.n(18, 9), () => ({ k: 'spark', p: [(R() - 0.5) * r * 1.8, 0.95, -0.1], d: [(R() - 0.5) * 0.6, -0.3 * R(), -1.6 * R()], s: 0.036, t: R(), l: 0.3, b: 1 })), { loop: 1, g: 1 }); });
    return fin(K, [], true);
  },
  // 벽에 막혀 튕기는 순간. 벽은 그대로. 원점 = 부딪힌 벽면의 바닥, -Z = 방패가 날아온 쪽 (튕겨 나가는 쪽)
  captain_wallhit: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1, life: 0.6, seed: 29 }, BR, SIL), r = K.o.r, R = K.rnd;
    solo(K, 0.6, (L) => { K.add(new THREE.CircleGeometry(1, 40), K.mat(`varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(q.x*${f3(r)},max(.95+q.y*${f3(r)},.02),-.05,1.);}`, `varying vec2 q;void main(){float r=length(q),a=atan(q.y,q.x),p=ez(uP*2.2);float w=gs((r-p*.9)*13.)*(1.-uP);float n=texture2D(tN,vec2(a*.955,.3)).a;float ry=pw(n,3.)*(1.-smoothstep(p*.4,p*.95,r))*(1.-uP)*1.6;float c=exp(-r*7.)*pw(1.-uP,3.);put(c1*(.8+w)+c2*(w*.5+c+ry*.3),(w+ry+c)*step(r,.99),.45);}`), null, 14);
      bills(K, [{ k: 'star', p: [0, 0.95, -0.15], s: [0.8, 1.9 * r], l: 0.24 }, ...many(K.n(30, 14), () => { const a = R() * 6.283, d = 0.5 + R(); return { k: 'spark', p: [0, 0.95, -0.1], d: [Math.cos(a) * d * r, Math.sin(a) * d * 0.8, -(0.4 + 1.1 * R())], s: 0.04, l: 0.28 + 0.25 * R(), b: R() < 0.4 }; }), ...many(K.n(8, 4), () => ({ k: 'smoke', p: [(R() - 0.5) * 0.8, 0.5 + R() * 0.8, -0.1], d: [(R() - 0.5) * 0.6, 0.2, -0.5], s: [0.15, 0.4], l: L * (0.6 + 0.35 * R()) }))], { g: 6, smoke: [0.5, 0.44, 0.38] }); });
    return fin(K);
  },
  // 돌아온 방패를 잡는 순간
  captain_catch: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1, life: 0.45, seed: 31 }, BR, SIL), r = K.o.r;
    solo(K, 0.45, () => { ring(K, r * 1.15, { life: 0.4, h: 0.2, w: 0.45 }); bills(K, [{ k: 'star', p: [0, 1, 0.45], s: [0.6, 1.5], l: 0.24 }, ...many(K.n(18, 9), () => ({ k: 'spark', p: pol(K.rnd() * 6.283, 1.3, 1), d: [0, 0, 0], s: 0.03, l: 0.2 }))], {}); });
    return fin(K);
  },

  // ═════ 2가젯: 방패 표식 (상대 몸에 붙임). life초 뒤 사라짐. hit() = 맞아서 회복될 때 ═════
  captain_mark: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.95, y: 2.45, life: 5, seed: 37 }, BR, EM), { r, y, life: L } = K.o, R = K.rnd, uH = { value: -9 }; let now = 0; const DROP = 0.2;
    solo(K, L, () => {
      const Y = `float g=clamp(t/${f3(DROP)},0.,1.);g*=g;float hb=exp(-max(t-uH,0.)*8.)*step(uH,t),sq=exp(-max(t-${f3(DROP)},0.)*9.)*step(${f3(DROP)},t)*sin((t-${f3(DROP)})*34.);float yy=${f3(y)}+(1.-g)*1.3+sin(t*2.4)*.05*g-sq*.10;`;
      // 뒤쪽 햇살 후광: 시간이 지나면 한 갈래씩 꺼진다
      const halo = K.add(new THREE.PlaneGeometry(2, 2), K.mat(`uniform float uH;varying vec2 q;varying float vB;void main(){float t=uT;${Y}vB=hb;q=position.xy;vec4 c=modelViewMatrix*vec4(0.,yy,0.,1.);c.xy+=q*.80*(.3+.7*g)*(1.+hb*.22);c.z-=.12;gl_Position=projectionMatrix*c;}`, `varying vec2 q;varying float vB;void main(){float r=length(q),a=atan(q.x,q.y)/6.28318;a=fract(a+1.);float k=a*16.,id=floor(k),w=abs(fract(k)-.5)*2.;float on=clamp((1.-uP)*16.-id,0.,1.);float ln=mix(.80,.96,mod(id,2.));float ra=(1.-smoothstep(.62,.72,w+max(r-.52,0.)*1.7))*smoothstep(.46,.48,r)*(1.-smoothstep(ln-.03,ln,r));float bl=uP>.8?.6+.4*sin(uT*20.):1.;float gl=exp(-max(r-.5,0.)*6.)*(1.-smoothstep(.8,1.,r));vec3 col=mix(c0*.5,c1*1.05+c2*.25*smoothstep(.75,.6,r),on);put(mix(c1*.7,col,ra)+c2*vB*.5*ra,(ra*mix(.38,1.,on)+gl*(.28+vB*.5)*(1.-ra))*bl*smoothstep(0.,.1,uT),mix(.3,1.,ra));}`), null, 15); halo.material.uniforms.uH = uH;
      // 진짜 입체 방패 메달: 돌면서 떨어져 쾅 박힌다
      const md = toy(K, plate(THREE, K.o.enemy), null, `${Y}c=vec3(0.,yy,0.);s=.42*(.4+.6*g)*(1.+hb*.25)*(1.-smoothstep(.97,1.,k));float ya=(1.-g)*9.+sin(t*1.5)*.38+hb*sin(t*60.)*.15;R=${FACE}*rotAx(vec3(0.,1.,0.),ya)*rotAx(vec3(1.,0.,0.),-.12);`, { gl: 46, sp: 1.3, glow: 0.35, order: 16 }); md.material.vertexShader = md.material.vertexShader.replace('attribute vec4 iA', 'uniform float uH;attribute vec4 iA'); md.material.uniforms.uH = uH;
      // 발밑 햇살 봉인
      floor(K, r * 1.12, r * 1.12, `float ro=uT*.35;vec2 q0=q;a+=ro;float g=ez(max(uT-${f3(DROP)},0.)*5.),n=texture2D(tN,q*.9).a;float w=abs(fract(a*6./6.28318)-.5)*2.,w2=abs(fract(a*6./6.28318+.5)-.5)*2.;float ln=1.-smoothstep(.014,.03,abs(r-.70));float ry=(1.-smoothstep(.30,.40,w+(r-.72)*2.2))*smoothstep(.74,.76,r)*(1.-smoothstep(.96,.98,r));float rn=(1.-smoothstep(.12,.2,w2))*smoothstep(.52,.54,r)*(1.-smoothstep(.62,.64,r));float bl=uP>.8?.6+.4*sin(uT*20.):1.;float hb=0.;col=c1*(.65+n*.6)+c2*ln*.25;al=(ln+ry+rn*.8+smoothstep(.1,.7,r)*step(r,.70)*.30*(.4+n))*g*bl;oc=.75;`); 
      // 위로 새는 금빛 줄기
      bills(K, many(K.n(10, 5), () => ({ k: 'spark', p: pol(R() * 6.283, r * 0.8, 0.05), d: [0, 0.7 + 0.5 * R(), 0], s: 0.024, t: R(), l: 0.8 })), { loop: 1, g: 0 }); });
    pop(K, 0, 0, DROP, { r: 0.8, a: BR, b: SIL, L: 0.32, n: 14, y, rg: 0 }); stage(K, { t0: DROP, L: 0.4 }, () => ring(K, r * 1.3, { life: 0.36, h: 0.3, w: 0.5 }));
    const e = fin(K), up = e.update; e.update = (t, d) => up((now = t), d); e.hit = () => { uH.value = now; }; return e;
  },
  // 표식을 거는 순간 퍼지는 고리
  captain_mark_cast: (THREE, opt) => {
    const K = make(THREE, opt, { r: 4.5, life: 0.6, seed: 41 }, BR, EM), r = K.o.r, R = K.rnd;
    solo(K, 0.6, () => {
      ring(K, r, { life: 0.52, h: 0.75, w: 1.0, from: 0.08, seg: 80 }); ring(K, r * 0.8, { t0: 0.07, life: 0.45, h: 0.35, w: 0.7, from: 0.08, seg: 64, a: EM });
      // 물결을 따라 달리는 햇살
      floor(K, r, r, `float p=ez(uP*1.4),f=1.-smoothstep(.45,1.,uP);float k=a*12./6.28318,w=abs(fract(k)-.5)*2.,id=floor(k+.0);float n=texture2D(tN,vec2(a*.955,r*1.3-uT*1.8)).a,n2=texture2D(tN,vec2(a*1.91,r*.8-uT*1.2)).r;float b=(p-r)/max(p,.05);float wd=.40*min(b*3.2,1.)*(1.-smoothstep(.22,.62,b));float ry=(1.-smoothstep(wd-.06,wd+.02,w))*step(0.,b)*smoothstep(.0,.02,b);float tr=smoothstep(.55,.0,b)*step(0.,b)*smoothstep(.45,.75,n*.6+n2*.5);col=c1*(.75+.5*n)+c2*exp(-b*14.)*step(0.,b)*.5;al=(ry*(.35+.75*smoothstep(.3,.65,n))+tr*.5)*f;oc=.55;`);
      // 발밑의 방패 봉인
      FNF(floor(K, 1.5, 1.5, `float R=ez(uP*5.);${RAYS(K)}float f=1.-smoothstep(.4,1.,uP);vec2 m=vec2(max((1.-smoothstep(.0,.05,abs(fract(a*8./6.28318)-.5)*2.-1.+r*2.0))*step(r,.5)*(.55+.45*n),1.-smoothstep(.015,.03,abs(r-.53))),1.-smoothstep(.54,.55,r));col=rc*1.1;al=ra;col=mix(col,${VC(K, [0.008, 0.02, 0.07])},m.y*.9);col=mix(col,c1+c2*(.2+pw(1.-uP,4.)),m.x);al=max(al,m.y)*f*smoothstep(0.,.06,uP);oc=.95;`, { y: 0.05, order: 2 }), EMB);
      // 사방으로 날아가는 작은 방패
      toy(K, plate(THREE, K.o.enemy), { iA: many(K.n(12, 7), (i) => [(i + 0.5) / K.n(12, 7), R(), R(), R()]).flat() }, `float x=ez(k*1.35),a=A.x*6.28318;c=vec3(sin(a)*x*${f3(r * 0.92)},.45+.35*sin(3.14159*x)+A.y*.15,cos(a)*x*${f3(r * 0.92)});s=.27*smoothstep(0.,.12,k)*(1.-smoothstep(.55,.85,k));R=rotAx(vec3(cos(a),0.,-sin(a)),1.25)*rotAx(vec3(0.,1.,0.),0.)*rotAx(vec3(0.,0.,1.),0.);R=rotAx(vec3(0.,1.,0.),t*26.+A.z*6.)*rotAx(vec3(1.,0.,0.),-1.35);`, { gl: 50, sp: 1.1, glow: 0.4 });
      ribbon(K, many(K.n(12, 7), (i) => [i, (i + 0.5) / K.n(12, 7), R(), i % 3 === 2 ? 1 : 0]).flat(), 10, `vec3 P(float u,vec4 A,float st){float x=ez(clamp(uP*1.35-u*.22,0.,1.)),a=A.y*6.28318;return vec3(sin(a)*x*${f3(r * 0.92)},.45+.35*sin(3.14159*x),cos(a)*x*${f3(r * 0.92)});}`, `.13*(1.-u)*(1.-smoothstep(.55,.9,uP))`);
      bills(K, [{ k: 'star', p: [0, 0.9, 0], s: [0.6, 1.5], l: 0.2 }, ...many(K.n(44, 20), () => ({ k: 'spark', p: [0, 0.4, 0], d: pol(R() * 6.283, r * (0.6 + 0.35 * R()), 0.6 * R()), s: 0.036, l: 0.35 + 0.22 * R() }))], { g: 1.5 }); });
    return fin(K, [{ t: 0.15, kind: 'mark', r }]);
  },
  // 표식 있는 상대를 때려 회복할 때 (상대 몸에서)
  captain_mark_hit: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.95, life: 0.4, seed: 45 }, BR, GREEN), r = K.o.r, R = K.rnd;
    solo(K, 0.4, () => {
      // 표식이 깨지듯 튀는 금빛 조각
      ribbon(K, many(K.n(9, 6), (i) => [i, i / K.n(9, 6), R(), 0]).flat(), 5, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+A.z*.5,x=ez(uP*1.8),d=${f3(r)}*mix(.25+x*.55,.45+x*.95,u);return ${FACE}*vec3(cos(a)*d,sin(a)*d,.5)+vec3(0.,1.05,0.);}`, `.10*sin(3.14159*pw(u,.6))*(1.-uP)`, { frag: `float c=1.-smoothstep(.1,.6,y),e=1.-smoothstep(.6,1.,y);put(a1*1.1+a2*c*.6,e,.6);` });
      // 몸을 감아 오르는 초록 기운
      ribbon(K, many(K.n(5, 3), (i) => [i, i / K.n(5, 3), R(), 1]).flat(), K.n(18, 10), `vec3 P(float u,vec4 A,float st){float x=ez(uP*1.5)*1.2-u*.5,a=A.y*6.283+x*4.;x=clamp(x,0.,1.);float w=.5+.15*sin(3.14159*x);return vec3(sin(a)*w,.2+x*1.6,cos(a)*w);}`, `.10*sin(3.14159*u)*(1.-uP*.6)`, { frag: `float n=texture2D(tN,vec2(q.x*2.-uT*3.,y*.4)).a,c=exp(-y*y*12.),e=1.-smoothstep(.4,1.,y);put(a1*(1.+n*.5)+a2*c*.6,e*(.5+.6*n)*(1.-smoothstep(.6,1.,uP)),.5);` });
      bills(K, many(K.n(16, 8), () => ({ k: 'spark', p: [0, 1, 0], d: pol(R() * 6.283, r * (0.6 + 0.5 * R()), 0.7 * R()), s: 0.03, l: 0.3, b: R() < 0.6 })), { g: 0 }); });
    return fin(K);
  },
  // 표식 있는 상대를 때렸을 때: 상대(원점)에서 to = {x,z} (나와의 차이)로 회복 빛이 날아온다
  captain_heal_fly: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.15, seed: 43 }, GREEN, BR), R = K.rnd, { T, D, g } = K, tf = 0.4;
    solo(K, tf + 0.25, () => { ribbon(K, many(K.n(5, 3), (i) => [i, i / 5, R(), i % 3 === 2 ? 1 : 0]).flat(), K.n(24, 13), `vec3 P(float u,vec4 A,float st){float x=clamp((uT-A.y*.1)/${f3(tf)}-u*.5,0.,1.);x=x*x*(3.-2.*x);float s=sin(3.14159*x),a=A.y*6.283+x*4.;return vec3(cos(a)*.6*s,1.+s*.7+sin(a)*.4*s,x*${f3(D)});}`, `.19*(1.-u*.7)*sin(3.14159*u*.95+.1)`, { frag: `float n=texture2D(tN,vec2(q.x*2.5-uT*3.,y*.4)).a,c=exp(-y*y*16.),g=1.-smoothstep(.35,1.,y);put(a1*(.8+n*.6)+a2*c*.7,g*(.45+.65*n)*(1.-q.x*.7)*(1.-smoothstep(.75,1.,uP)),.45);` });
      drift(K, plusGeo(THREE), K.n(3, 2), `float x=clamp((t-A.x*.16)/${f3(tf)},0.,1.),s=sin(3.14159*x);gS=smoothstep(0.,.1,x)*(1.-smoothstep(.9,1.,x));return vec3((A.y-.5)*1.3*s,1.+s*(.5+A.w*.6),x*x*(3.-2.*x)*${f3(D)});`, 0.13, 'vec3(.18,.80,.22)', GREEN, 1); }, 0, g);
    heal(K, T.x, T.z, tf, 0.75); return fin(K, [{ t: tf, kind: 'heal' }]);
  },

  // ═════ 1스타파워: 처치하면 상대(원점)에서 to로 방패 조각이 모여 보호막 500 ═════
  captain_ko: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.15, seed: 47 }, BR, EM), R = K.rnd, { T, D, g } = K, tf = 0.55;
    pop(K, 0, 0, 0, { r: 1.2, a: BR, b: SIL, n: 22, L: 0.45 });
    solo(K, tf + 0.06, () => { toy(K, plate(THREE, K.o.enemy), { iA: many(K.n(7, 4), (i) => [i / 7, R(), R(), R()]).flat() }, `float x=clamp((t-A.x*.12)/.42,0.,1.),e=x*x*x,o=1.-pw(1.-min(x*2.2,1.),3.),a=A.x*6.283;c=mix(vec3(cos(a)*1.0*o,.9+o*(.5+A.y*.7),sin(a)*1.0*o),vec3(0.,1.,${f3(D)}),e);s=.23*smoothstep(0.,.08,x)*(1.-.5*e)*(1.-smoothstep(.97,1.,x));R=rotAx(normalize(A.yzw-.4),t*10.);`, { gl: 60, sp: 1, glow: 0.45 });
      ribbon(K, many(K.n(7, 4), (i) => [i, i / 7, R(), i % 2]).flat(), 12, `vec3 Q(float x,vec4 A){float e=x*x*x,o=1.-pw(1.-min(x*2.2,1.),3.),a=A.y*6.283;return mix(vec3(cos(a)*o,.9+o*(.5+A.z*.5),sin(a)*o),vec3(0.,1.,${f3(D)}),e);}vec3 P(float u,vec4 A,float st){return Q(clamp((uT-A.y*.12)/.42-u*.22,0.,1.),A);}`, `.07*(1.-u)`); }, 0, g);
    stage(K, { x: T.x, z: T.z, t0: tf, L: 0.55 }, () => { ring(K, 1.35, { life: 0.45, h: 0.35, w: 0.6, a: EM }); FNF(floor(K, 1.25, 1.25, `vec2 e=emb(vec2(-q.x,q.y+.08)*1.1);float g=ez(uP*4.);al=(e.x+e.y*.3)*smoothstep(g+.02,g-.1,r)*(1.-smoothstep(.2,.7,uP));col=mix(d1*.7,c1*1.1,e.x);oc=.6;`), EMB); bills(K, [{ k: 'star', p: [0, 1, 0], s: [0.8, 1.9], l: 0.26 }, ...many(K.n(22, 10), () => ({ k: 'spark', p: pol(R() * 6.283, 0.7, 0.1), d: [0, 1.4 + 0.8 * R(), 0], s: 0.034, l: 0.45, b: R() < 0.5 }))], { g: 0 }); });
    return fin(K, [{ t: tf, kind: 'shield' }]);
  },
};
// 미리보기용 방패 모형 (정점 색, 앞면 +Z)
export const shieldGeometry = (THREE, enemy) => { const g = plate(THREE, enemy); g.setAttribute('color', g.getAttribute('gC')); return g; };
