// 스트라이커 스킬 이펙트 (three.js 0.170). 다른 *_vfx3d.js와 쓰는 방법이 같습니다. 이 파일 하나만 있으면 됩니다.
// const fx = EFFECTS.이름(THREE, { ... }); scene.add(fx.object);  매 프레임 if (!fx.update(t, dt)) fx.dispose();
// 1 = 바닥 한 칸, 앞 = +Z, 원점 = 발밑. [반복]은 끝낼 때 dispose(). 공통 옵션: enemy(상대 팀 색), low(가벼운 버전)
// mode = 'laser' | 'rocket' | 'blade' | 'hammer'.  shell:false = 임시 수트 모형을 숨기고 빛만 (게임 모델을 직접 쓸 때)
//
//   stk_suitup       { mode }        전투 시작. 0.15초·0.45초에 코어 두드리기, 0.6~1.7초 나노가 번짐, 1.75초 완성
//                                    게임 모델은 숨겨 뒀다가 1.75초에 보이게 (껍질이 2초부터 흩어지며 드러남)
//   stk_shift        { mode }        모드 전환. 바뀐 뒤의 mode. 0.42초에 새 모델로 교체. 몸을 따라다님
//   stk_laser        { len, r:0.26, wall }  레이저. len = 벽까지 거리(최대 5.5), 벽에 막히면 wall:true
//                                    한 번 만든 뒤 fx.setLen(거리)로 길이를 바꿀 수 있어요 (디톡에서 더한 것)
//   stk_hit          { mode }        맞은 상대
//   stk_rocket_shot                  로켓 쏘는 순간
//   stk_rocket       { r:1 }         [반복] 날아가는 로켓 (모형 포함)
//   stk_rocket_boom  { r:1.7 }       로켓 폭발
//   stk_blade        { len:3.8, w:0.75 }  내려찍기. fx.hits[0].t(0.17초)에 앞쪽 직선 피해
//   stk_hammer       { r:1.7, z:2.0 }    내려찍기. fx.hits[0].t(0.34초)에 앞 z칸 자리의 원형 피해
//  ─ 전환 효과: 벗은 수트가 남은 자리에 두고 움직이지 않기 ─
//   stk_exit_laser   { r:2.5, fuse:0.7 }  0.7초 뒤 자폭
//   stk_exit_rocket  { r:3.2, n:9, at:[[초, x, z], …] }  at을 주면 그 자리에 떨어져요 (디톡에서 더한 것)
//                                          fx.hits = [{t, x, z, r}] 각각의 시간·위치(이펙트 기준)에 피해
//   stk_exit_blade   { r:2.9 }            0.22초에 광역 방출
//   stk_husk         { mode:'hammer' }    [반복] 혼자 돌진하는 수트. 위치와 방향은 게임이 움직임
//   stk_husk_punch   { dir:1|-1 }         돌진 수트가 때릴 때 (상대 위치)
//   stk_husk_end     { mode, size }       수트가 가루로 흩어짐 (하위 수트는 mode:'laser', size:0.72)
//   stk_minion_in / stk_minion            2가젯 하위 수트 소환(0.72초 완성) / [반복] 대기. 공격은 stk_laser { len, r:0.17 }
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

// 스트라이커: 육각 나노 수트. 모드별 색 [짙은, 중간, 뜨거운]
const LZ = [[0.42, 0.15, 0], [2.3, 0.98, 0.07], [2.8, 2.25, 0.9]], RK = [[0.4, 0.03, 0], [2.25, 0.36, 0.03], [2.8, 1.35, 0.3]], BD = [[0.0, 0.09, 0.32], [0.05, 0.92, 2.0], [0.8, 2.1, 2.8]], HM_ = [[0.02, 0.16, 0.02], [0.42, 1.7, 0.12], [1.7, 2.7, 0.8]], NW = [[0.35, 0.4, 0.5], [1.1, 1.25, 1.5], [2.5, 2.6, 2.7]];
const MODE = { laser: [LZ, BD], rocket: [RK, LZ], blade: [BD, NW], hammer: [HM_, LZ] }, MM = (o, d = 'laser') => MODE[(o && o.mode) || d] || MODE[d];
const solo = (K, L, fn, t0 = 0, g = 0) => stage(K, { g, t0, L }, fn), FACE = `transpose(mat3(modelViewMatrix)/length(modelViewMatrix[0].xyz))`, VC = (K, c) => `vec3(${K.base(c).map(f3).join(',')})`;
const addF = (m, fn, vs) => { m.material.fragmentShader = m.material.fragmentShader.replace('void main()', fn + 'void main()'); if (vs) m.material.vertexShader = m.material.vertexShader.replace('void main()', vs + 'void main()'); return m; };
// 육각 격자: xy = 칸 중심, z = 테두리까지 거리(0~.5)
const HEX = `vec3 HX(vec2 p){vec2 s=vec2(1.,1.7320508),h=s*.5,a=mod(p,s)-h,b=mod(p-h,s)-h,g=dot(a,a)<dot(b,b)?a:b;vec2 q_=abs(g);vec2 z_=p-g;z_=vec2(floor(z_.x*2.+.5)*.5,floor(z_.y/.8660254+.5)*.8660254);return vec3(z_,.5-max(dot(q_,vec2(.5,.8660254)),q_.x));}`;
// ── 수트 모형 (키 1.95, 앞 = +Z). 흰색 부분 = 빛나는 곳 ──
const SUIT = { laser: [0x2f5f94, 0xb8323a, 0x27303f], rocket: [0xa83232, 0x4a505c, 0x23262e], blade: [0xd3dce8, 0x2a6fb5, 0x2a3140], hammer: [0x3b4637, 0xc99a2e, 0x22271f] };
function suitGeo(T, mode = 'laser', foe) {
  const [A, B, D] = foe ? [0x9a2f38, 0x4a2a30, 0x241a1e] : SUIT[mode], W = 0xffffff, L = [], k = mode === 'hammer' ? 1.16 : mode === 'blade' ? 0.92 : 1, bx = (w, h, d, x, y, z, c, b = 0.05, rx = 0, rz = 0) => L.push([rbox(T, w, h, d, b).rotateX(rx).rotateZ(rz).translate(x, y, z), c]);
  const hexd = (r, d, x, y, z, c) => L.push([new T.CylinderGeometry(r, r, d, 6).rotateX(Math.PI / 2).translate(x, y, z), c]);
  bx(0.62 * k, 0.40, 0.44 * k, 0, 1.10, 0, A, 0.09); bx(0.50 * k, 0.22, 0.36, 0, 0.83, 0, D, 0.05); bx(0.52 * k, 0.17, 0.40, 0, 0.67, 0, B, 0.05);
  for (const s of [-1, 1]) {
    bx(0.24, 0.20, 0.10, s * 0.15 * k, 1.17, 0.20 * k, B, 0.03, -0.12, s * -0.12); // 가슴판
    bx(0.27 * k, 0.25 * k, 0.32 * k, s * 0.43 * k, 1.23, 0, B, 0.07, 0, s * -0.25); bx(0.06, 0.05, 0.20, s * 0.45 * k, 1.36 + 0.02 * k, 0, W, 0.015); // 어깨
    bx(0.17 * k, 0.26, 0.18 * k, s * 0.46 * k, 1.02, 0.02, D, 0.05); bx(0.21 * k, 0.26 * k, 0.24 * k, s * 0.47 * k, 0.82, 0.10, A, 0.06, -0.35); // 팔
    bx(0.21 * k, 0.25, 0.24 * k, s * 0.17 * k, 0.50, 0, A, 0.06); bx(0.23 * k, 0.26, 0.27 * k, s * 0.18 * k, 0.26, 0.01, D, 0.06); bx(0.15, 0.10, 0.07, s * 0.18 * k, 0.40, 0.14 * k, B, 0.025); bx(0.24 * k, 0.13, 0.36 * k, s * 0.18 * k, 0.08, 0.05, B, 0.045); bx(0.05, 0.16, 0.03, s * 0.18 * k, 0.24, 0.145 * k, W, 0.012); // 다리
  }
  bx(0.24, 0.40, 0.14, 0, 1.12, -0.24 * k, D, 0.05); for (const s of [-1, 1]) L.push([new T.CylinderGeometry(0.055, 0.075, 0.12, 10).translate(s * 0.10, 0.90, -0.27 * k), 0x8a93a3]); // 등 추진기
  hexd(0.135, 0.06, 0, 1.12, 0.235 * k, 0xc7d0dd); hexd(0.10, 0.08, 0, 1.12, 0.240 * k, W); // 육각 코어
  bx(0.50, 0.45, 0.48, 0, 1.63, 0, A, 0.14); bx(0.40, 0.13, 0.10, 0, 1.635, 0.215, D, 0.04); bx(0.33, 0.055, 0.05, 0, 1.635, 0.262, W, 0.02); bx(0.30, 0.13, 0.10, 0, 1.485, 0.20, B, 0.035); for (const s of [-1, 1]) hexd(0.10, 0.07, 0, 0, 0, B), L[L.length - 1][0].rotateY(Math.PI / 2).translate(s * 0.265, 1.62, 0); // 머리: 가로 바이저
  if (mode === 'laser') { L.push([new T.CylinderGeometry(0.17, 0.14, 0.40, 12).rotateX(Math.PI / 2).translate(0.47, 0.88, 0.36), D], [new T.TorusGeometry(0.15, 0.035, 8, 18).translate(0.47, 0.88, 0.56), B], [new T.CylinderGeometry(0.11, 0.11, 0.05, 14).rotateX(Math.PI / 2).translate(0.47, 0.88, 0.56), W]); bx(0.05, 0.16, 0.26, 0, 1.88, -0.02, B, 0.02); }
  if (mode === 'rocket') for (const s of [-1, 1]) { bx(0.27, 0.27, 0.42, s * 0.43, 1.52, -0.05, B, 0.05); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) L.push([new T.CylinderGeometry(0.05, 0.05, 0.03, 10).rotateX(Math.PI / 2).translate(s * 0.43 + x * 0.063, 1.52 + y * 0.063, 0.165), 0x1a1c22], [new T.ConeGeometry(0.036, 0.06, 8).rotateX(Math.PI / 2).translate(s * 0.43 + x * 0.063, 1.52 + y * 0.063, 0.18), W]); }
  if (mode === 'blade') { for (const s of [-1, 0, 1]) L.push([new T.ConeGeometry(0.055, s ? 0.34 : 0.5, 4).scale(0.45, 1, 1.3).rotateX(-0.75).translate(s * 0.11, 1.93, -0.16), s ? B : W]); bx(0.07, 0.10, 0.34, 0.47, 0.80, 0.30, D, 0.02); }
  if (mode === 'hammer') { for (const s of [-1, 1]) { bx(0.36, 0.13, 0.40, s * 0.50, 1.42, 0, B, 0.05, 0, s * -0.3); L.push([new T.ConeGeometry(0.06, 0.24, 6).rotateZ(s * -0.7).translate(s * 0.27, 1.88, 0.02), B]); } }
  return parts(T, L);
}
// 무기 모형
const rocketGeo = (T, foe) => { const A = foe ? 0xa8323c : 0xc8382e, L = [[new T.CylinderGeometry(0.15, 0.15, 0.62, 14).rotateX(Math.PI / 2), 0xdfe3ea], [new T.ConeGeometry(0.15, 0.32, 14).rotateX(Math.PI / 2).translate(0, 0, 0.47), A], [new T.CylinderGeometry(0.157, 0.157, 0.08, 14).rotateX(Math.PI / 2).translate(0, 0, 0.18), 0x2a2d36], [new T.CylinderGeometry(0.157, 0.157, 0.05, 14).rotateX(Math.PI / 2).translate(0, 0, -0.12), A], [new T.CylinderGeometry(0.10, 0.14, 0.12, 12).rotateX(-Math.PI / 2).translate(0, 0, -0.36), 0x3b3f4a]]; for (let i = 0; i < 4; i++) L.push([rbox(T, 0.04, 0.24, 0.28, 0.012).translate(0, 0.22, -0.24).rotateZ(i * 1.571 + 0.785), A]); return parts(T, L); };
const swordGeo = (T) => { const s = new T.Shape(); [[-0.20, 0], [-0.24, 0.35], [-0.20, 2.5], [0.02, 3.2], [0.24, 2.35], [0.24, 0.35], [0.20, 0]].forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](...p)); return parts(T, [[new T.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }).translate(0, 0, -0.025), 0xffffff], [rbox(T, 0.72, 0.16, 0.22, 0.04).translate(0, -0.04, 0), 0x39455c], [new T.CylinderGeometry(0.11, 0.11, 0.26, 6).rotateX(Math.PI / 2).translate(0, -0.04, 0), 0xffffff], [new T.CylinderGeometry(0.06, 0.06, 0.55, 8).translate(0, -0.36, 0), 0x232a38]]); };
const hamGeo = (T, foe) => { const B = foe ? 0x8f3038 : 0xc99a2e, D = foe ? 0x3a2328 : 0x363f35, h = (g) => g.translate(0, -2.15, 0).scale(1.42, 1.3, 1.42).translate(0, 2.15, 0), L = [[new T.CylinderGeometry(0.08, 0.09, 2.0, 8).translate(0, 1.0, 0), 0x262b27], [h(rbox(T, 0.86, 0.80, 1.05, 0.10).translate(0, 2.15, 0)), D], [h(rbox(T, 0.94, 0.30, 0.50, 0.05).translate(0, 2.15, 0)), B], [h(rbox(T, 0.30, 0.90, 0.62, 0.05).translate(0, 2.15, 0)), 0x20261f]]; for (const s of [-1, 1]) L.push([h(new T.CylinderGeometry(0.54, 0.46, 0.30, 6).rotateX(Math.PI / 2 * s).translate(0, 2.15, s * 0.60)), B], [h(new T.CylinderGeometry(0.36, 0.36, 0.06, 6).rotateX(Math.PI / 2).translate(0, 2.15, s * 0.755)), 0xffffff], [h(new T.CylinderGeometry(0.17, 0.17, 0.09, 6).rotateZ(Math.PI / 2).translate(s * 0.46, 2.15, 0)), 0xffffff]); return parts(T, L); };
const slab = (T) => { const sh = new T.Shape(); [[-0.5, -0.6], [0.5, -0.6], [0.42, 0.25], [0.12, 0.72], [-0.2, 0.5], [-0.4, 0.55]].forEach((p, i) => sh[i ? 'lineTo' : 'moveTo'](...p)); return new T.ExtrudeGeometry(sh, { depth: 0.34, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.07, bevelSegments: 1 }).translate(0, 0, -0.17); };
const chip = (T) => parts(T, [[new T.CylinderGeometry(1, 1, 0.35, 6), 0xffffff]]);
const LIT = `bool lit_=vC.r>.95&&vC.g>.95&&vC.b>.95;`;
/* 수트 껍질. F = 나노가 번진 거리(0~1.6), out = 사라지는 정도(0~1). 육각 조각마다 따로 붙는다 */
function suit(K, mode, { F = '9.', out = '0.', body = '', fs = '', order = 6, lit = '1.', col = 'c1', hot = 'c2' } = {}) {
  const DS = `length((vO-vec3(0.,1.12,.22))*vec3(1.05,.92,.75))`;
  return addF(toy(K, suitGeo(K.THREE, mode, K.o.enemy), null, `float F_=${F};float ds=${DS};float fr=exp(-pw((F_-ds)*7.,2.));P*=1.;P+=N*fr*.075;${body}`, { gl: 46, sp: 0.9, glow: 0, order, fs: `float F_=${F},ds=${DS};vec3 fn_=abs(normalize(cross(dFdx(vO),dFdy(vO))));float ax_=fn_.z>.55?0.:fn_.x>fn_.y?1.:2.;vec2 uv=(ax_<.5?vO.xy:ax_<1.5?vO.zy:vO.xz)*8.5;vec3 hx=HX(uv);float h=hh(hx.x*.37+hx.y*1.31+3.+ax_*7.);float th=ds+(h-.5)*.24;if(F_<th)discard;float ot=${out};if(ot>0.&&h*.7+ds*.35<ot*1.12)discard;float a_=F_-th;float nw=exp(-a_*5.5),ln=1.-smoothstep(.03,.09,hx.z);${LIT}if(lit_)b=(${col}*1.15+${hot}*.55)*(${lit})*smoothstep(.1,.5,a_);b=mix(b,vec3(.05,.06,.08)+${col}*.4,nw*.6);b+=(${col}*(.8+ln*1.3)+${hot}*ln*.8)*nw*1.3;b+=${col}*1.4*step(0.001,ot)*(1.-smoothstep(0.,.14,h*.7+ds*.35-ot*1.12));${fs}` }), HEX);
}
// 바닥 육각판 물결. pr = 물결 앞머리(0~1) 식
const hexFloor = (K, r, pr, fade, { sc = 3.2, a, order = 2, bg = 0.55 } = {}) => FNF(floor(K, r, r, `vec3 hx=HX(q*${f3(sc)}*${f3(r)}*.62);float cr=length(hx.xy)/(${f3(sc)}*${f3(r)}*.62),h=hh(hx.x*.71+hx.y*1.93),d=(${pr})-cr-(h-.5)*.10;float on=step(0.,d)*step(cr,.97),w=exp(-max(d,0.)*9.)*on;float ln=(1.-smoothstep(.04,.10,hx.z))*on;float fl=step(.72,h)*(.35+.35*sin(uT*9.+h*40.));col=mix(vec3(.012,.016,.024),c1,clamp(ln*(.35+w)+w*.75+fl*.25*on,0.,1.))+c2*(ln*w*.9+w*w*.35);al=on*max(${f3(bg)},max(ln*.8,w))*(${fade});oc=.93;`, { a, order }), HEX);
// 두꺼운 폭발 한 벌
function blast(K, r, L, { A, B, n = 1, dark = [0.12, 0.10, 0.11], t0 = 0, sh = 0.09 } = {}) {
  A = A || K.A; const R = K.rnd, T = K.THREE;
  solo(K, L, () => {
    floor(K, r, r, `float n=texture2D(tN,q*.55+.2).r,m=texture2D(tN,q*1.3).a;float sec=6.28318/13.,id=floor(a/sec+.5),da=abs(a-id*sec+(n-.5)*.5*r);float sp=(1.-smoothstep(.0,.10*(1.-r)+.02,da*r))*step(r,.6+.38*hh(id+3.));float g=smoothstep(0.,.05,uP),f=1.-smoothstep(.6,1.,uP),ht=pw(1.-uP,2.);float dk=1.-smoothstep(.35,.98,r+(n-.5)*.5);float em=(1.-smoothstep(.0,.05,abs(m-.5)))*(1.-smoothstep(.2,.85,r));col=mix(vec3(.016,.013,.015),c1*1.3+c2*.6*ht,em*ht)+c1*sp*ht*.6;al=max(max(dk*.8,sp*.7),em*ht)*g*f;oc=.95;`, { a: A });
    ribbon(K, many(K.n(16 * n, 9 * n), (i) => [i, (i + 0.4 * R()) / K.n(16 * n, 9 * n), R(), i % 3 === 2 ? 1 : 0]).flat(), 5, `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318,g=1.-pw(1.-clamp(uT*8.,0.,1.),3.),b=smoothstep(.05,.3,uP)*.9;float l=${f3(r)}*(.55+.45*A.z)*g,x=mix(b,1.,u)*l;return vec3(sin(a)*x,.35+x*(.25+.75*fract(A.z*5.)),cos(a)*x);}`, `${f3(r * 0.075)}*(1.-u)*(.6+A.z)*(1.-smoothstep(.15,.34,uP))`, { a: A, b: B, frag: `float c=1.-smoothstep(.05,.55,y),e=1.-smoothstep(.45,1.,y);put(a1*1.1+a2*c*.8,e,.5);` });
    bills(K, boom(K, r, L, { n: Math.round(16 * n), core: Math.round(11 * n), sparks: Math.round(38 * n), b: 0.35, hi: 1.25 }), { g: 5, smoke: dark, a: A, b: B });
    debris(K, rockGeo(T), fling(K, K.n(Math.round(16 * n), 8), r, { v: 7, s: sh, life: L, hot: 1 }), { base: [0.08, 0.075, 0.09], y: 0.6, g: 17, gloss: 50, spec: 0.8, a: A });
  }, t0);
  solo(K, 0.45, () => { ring(K, r, { life: 0.4, h: 0.65, w: 0.9, a: A }); ring(K, r * 0.8, { t0: 0.06, life: 0.36, h: 0.35, w: 0.6, a: B || A });
    K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;float g=ez(uP*1.4);vec3 p=vec3(position.x,max(position.y,0.)*.8,position.z)*${f3(r * 0.98)}*(.15+.85*g);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){if(vO.y<0.)discard;float f=pw(1.-abs(dot(normalize(vN),normalize(vV))),2.4);put(c1+c2*f*.7,(f*.8+exp(-vO.y*9.)*.4)*pw(1.-uP,1.5),.3);}`, { side: T.FrontSide, a: A }), null, 13); }, t0);
}
// 나노 알갱이: 코어에서 뿜어져 몸을 감싸거나(dir 1) 흩어진다(dir -1)
const nano = (K, n, { t0 = 0, L = 1, dir = 1, r = 0.62, s = 0.042 } = {}) => solo(K, L, () => toy(K, chip(K.THREE), { iA: many(K.n(n, Math.ceil(n / 2)) * 4, () => K.rnd()) }, `float x=clamp(t/uL*1.55-A.x*.55,0.,1.);float up=A.y;float a=A.z*6.28318+x*5.*(A.w>.5?1.:-1.);float y1=mix(.08,1.85,up),w=${f3(r)}*(.75+.35*sin(3.14159*up));${dir > 0 ? `float e=x*x*(3.-2.*x);vec3 st=vec3(0.,1.12,.30);vec3 en=vec3(sin(a)*w,y1,cos(a)*w);c=mix(st,en,e)+vec3(sin(a),.3,cos(a))*sin(3.14159*x)*.32;` : `float e=1.-pw(1.-x,2.);c=vec3(sin(a)*w*(1.+e*1.7),y1+e*.9*(A.w-.2)-x*x*.6,cos(a)*w*(1.+e*1.7));`}s=${f3(s)}*(.6+.8*A.w)*smoothstep(0.,.10,x)*(1.-smoothstep(${dir > 0 ? '.84,1.' : '.55,1.'},x));R=rotAx(normalize(A.yzw-.45),t*9.+A.x*6.);`, { gl: 60, sp: 1, glow: 0, fs: `b=mix(vec3(.16,.19,.25),c1*1.2+c2*.4,step(.62,vA.w)*.9+.1);` }), t0);

export const EFFECTS = {
  // ═════ 전투 시작: 코어를 톡톡 두드리면 나노 수트가 온몸에 번진다 (몸에서, 같은 방향으로) ═════
  // 0.15초·0.45초 = 코어 두드리는 순간, 0.6~1.7초 = 수트가 번짐, 1.75초 = 완성, 이후 껍질이 사라지며 게임 모델이 드러남
  stk_suitup: (THREE, opt) => {
    const [A, B] = MM(opt), K = make(THREE, opt, { life: 2.35, seed: 5, mode: 'laser', shell: true }, A, B), L = K.o.life, R = K.rnd, S0 = 0.6, S1 = 1.7, FN = 1.75;
    if (K.o.shell) solo(K, L, () => suit(K, K.o.mode, { F: `smoothstep(${f3(S0 - 0.25)},${f3(S1 + 0.1)},t_)*1.75`.replace('t_', 'uT'), out: `smoothstep(${f3(FN + 0.25)},${f3(L)},uT)`, lit: `.25+1.6*exp(-max(uT-${f3(FN)},0.)*3.)*step(${f3(FN)},uT)+.55*step(${f3(FN)},uT)` }));
    // 톡, 톡: 가슴에서 육각 파동
    for (const [i, t0] of [0.15, 0.45].entries()) stage(K, { t0, L: 0.45 }, () => {
      FNF(K.add(new THREE.PlaneGeometry(2, 2), K.mat(`varying vec2 q;void main(){q=position.xy;vec3 p=vec3(position.xy*${f3(0.6 + 0.35 * i)},0.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,1.12+p.y,.36,1.);}`, `varying vec2 q;void main(){vec2 p=abs(q);float d=max(dot(p,vec2(.5,.8660254)),p.x);float g=ez(uP*1.6)*.92;float e=1.-smoothstep(.0,.07,abs(d-g)),e2=1.-smoothstep(.0,.05,abs(d-g*.6));float c=(1.-smoothstep(.16,.20,d))*(1.-uP);put(c1*1.2+c2*(e*.6+c),max(max(e,e2*.6)*pw(1.-uP,1.3),c),.5);}`), null, 15), '');
      bills(K, [{ k: 'star', p: [0, 1.12, 0.36], s: [0.3, 0.9 + 0.5 * i], l: 0.2 }, { k: 'glow', p: [0, 1.12, 0.36], s: [0.3, 0.7], l: 0.3 }, ...many(K.n(8 + 8 * i, 5), () => ({ k: 'spark', p: [0, 1.12, 0.36], d: [(R() - 0.5) * 1.3, (R() - 0.4) * 1.1, 0.3 + 0.4 * R()], s: 0.026, l: 0.25, b: R() < 0.4 }))], { g: 2 });
      ring(K, 0.8 + 0.5 * i, { life: 0.4, h: 0.12, w: 0.35, seg: 36 });
    });
    nano(K, 90, { t0: S0 - 0.05, L: 1.15 });
    // 몸을 훑는 스캔 고리와 발밑 육각판
    solo(K, 1.2, () => { ribbon(K, [0, 0, 0, 0, 1, 0.5, 0.5, 1], K.n(48, 26), `vec3 P(float u,vec4 A,float st){float y=mix(1.12,A.w>.5?1.9:.06,ez(uP*1.1)),a=u*6.28318;float w=.50+.07*sin(uT*20.);return vec3(sin(a)*w,y,cos(a)*w);}`, `.035*(1.-smoothstep(.75,1.,uP))`, { frag: `float d=step(.3,fract(q.x*24.+uT*3.));put(a1*1.3+a2*.5,(1.-smoothstep(.3,1.,y))*d,.45);` }); }, S0 + 0.05);
    solo(K, L - 0.4, () => hexFloor(K, 1.7, `clamp(uT*.95,0.,1.2)`, `1.-smoothstep(.72,1.,uP)`), 0.4);
    // 완성: 바이저가 켜지고 충격파
    stage(K, { t0: FN, L: 0.55 }, () => {
      ring(K, 2.0, { life: 0.45, h: 0.5, w: 0.8, seg: 64 }); ring(K, 1.5, { t0: 0.07, life: 0.4, h: 0.25, w: 0.5, a: B });
      bills(K, [{ k: 'star', p: [0, 1.65, 0.3], s: [0.3, 1.0], l: 0.2 }, { k: 'star', p: [0, 1.12, 0.35], s: [0.2, 0.7], l: 0.16 }, ...many(K.n(24, 11), () => ({ k: 'spark', p: pol(R() * 6.283, 0.45, 0.2 + 1.4 * R()), d: pol(R() * 6.283, 0.9 * R(), 0.6 + 0.6 * R()), s: 0.034, l: 0.3 + 0.2 * R(), b: R() < 0.4 })), ...many(K.n(12, 6), (i) => ({ k: 'smoke', p: pol(i * 0.52, 0.3, 0.08), d: pol(i * 0.52, 1.1, 0.12), s: [0.15, 0.42], l: 0.45 }))], { g: 3, smoke: [0.5, 0.5, 0.55] });
    });
    return fin(K, [{ t: 0.15, kind: 'tap' }, { t: 0.45, kind: 'tap' }, { t: FN, kind: 'ready' }]);
  },
  // 모드 전환: 새 수트가 빠르게 입혀진다. mode = 바뀐 뒤의 모드
  stk_shift: (THREE, opt) => {
    const [A, B] = MM(opt, 'rocket'), K = make(THREE, opt, { life: 0.85, seed: 7, mode: 'rocket', shell: true }, A, B), L = K.o.life, R = K.rnd;
    if (K.o.shell) solo(K, L, () => suit(K, K.o.mode, { F: `smoothstep(-.04,.42,uT)*1.8`, out: `smoothstep(.58,.85,uT)`, lit: `.4+2.*exp(-max(uT-.42,0.)*6.)*step(.42,uT)` }));
    nano(K, 60, { L: 0.45 }); solo(K, 0.8, () => hexFloor(K, 1.45, `uT*2.6`, `1.-smoothstep(.55,1.,uP)`));
    stage(K, { L: 0.3 }, () => { bills(K, [{ k: 'star', p: [0, 1.12, 0.3], s: [0.5, 1.5], l: 0.2 }], {}); ring(K, 0.4, { life: 0.3, h: 0.4, w: 0.5, from: 4 }); });
    stage(K, { t0: 0.42, L: 0.42 }, () => { ring(K, 1.7, { life: 0.38, h: 0.45, w: 0.7 }); bills(K, [{ k: 'star', p: [0, 1.65, 0.3], s: [0.4, 1.3], l: 0.2 }, ...many(K.n(20, 10), () => ({ k: 'spark', p: pol(R() * 6.283, 0.4, 0.3 + R()), d: pol(R() * 6.283, 0.9 * R() + 0.2, 0.7 * R()), s: 0.034, l: 0.28, b: R() < 0.4 }))], { g: 3 }); });
    return fin(K, [{ t: 0.42, kind: 'ready' }]);
  },
  // ═════ 레이저 모드 평타: 짧고 굵은 레이저. len = 날아간 거리, wall = 벽에 막혔는지 ═════
  stk_laser: (THREE, opt) => {
    const K = make(THREE, opt, { len: 5.5, r: 0.26, wall: false, life: 0.5, seed: 11 }, LZ, RK), { len: D, r, wall } = K.o, R = K.rnd, Z = 0.62, GR = `min(1.,uT*22.)`, TH = `(1.+.35*exp(-uT*30.))*(1.-smoothstep(.16,.36,uT))`;
    solo(K, 0.5, () => {
      const tube = (w, vs, fs, o, n = 1) => K.add(grid(THREE, K.n(18, 12), K.n(26, 14)), K.mat(`varying vec2 q;varying vec3 vN,vV;void main(){q=position.xy;float a=q.x*6.28318,g=${GR};float w=${f3(w)}*${TH}*(${vs});vN=normalMatrix*vec3(cos(a),sin(a),0.);vec4 m=modelViewMatrix*vec4(cos(a)*w,.95+sin(a)*w,${f3(Z)}+q.y*${f3(D - Z)}*g,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying vec3 vN,vV;void main(){float f=max(dot(normalize(vN),normalize(vV)),0.);float n=texture2D(tN,vec2(q.x*2.,q.y*${f3(D * 0.22)}-uT*7.)).a,m=texture2D(tN,vec2(q.x*3.,q.y*${f3(D * 0.4)}-uT*11.)).r;${fs}}`, { side: THREE.FrontSide }), null, o);
      tube(r * 1.75, `smoothstep(0.,.06,q.y+.02)*(1.+.22*sin(q.y*${f3(D * 5)}-uT*60.))`, `put(d1*(.55+n*.7)+c1*.25,pw(f,1.4)*(.42+.5*n),.55);`, 10);
      tube(r, `smoothstep(0.,.05,q.y+.03)*(1.+.12*sin(q.y*${f3(D * 9)}-uT*90.))`, `float st=smoothstep(.45,.7,n*.6+m*.45);put(mix(d1*.55+c1*.25,c1*1.05,f)+c2*st*pw(f,2.)*.45,smoothstep(.0,.4,f),.95);`, 12);
      tube(r * 0.36, `1.+.25*sin(q.y*${f3(D * 4)}-uT*70.)`, `put(c2*1.1+vec3(.5),smoothstep(0.,.4,f),.95);`, 14);
      ribbon(K, many(K.n(5, 3), (i) => [i, i / K.n(5, 3), R(), i % 2]).flat(), K.n(34, 18), `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+u*${f3(D * 2.6)}-uT*34.,w=${f3(r * 1.7)}*(1.+uP*1.5);return vec3(cos(a)*w,.95+sin(a)*w,${f3(Z)}+u*${f3(D - Z)}*${GR});}`, `.045*(1.-smoothstep(.2,.7,uP))`);
      // 바닥에 그어지는 불빛과 그을음
    });
    stage(K, { z: Z + (D - Z) / 2, L: 0.5 }, () => floor(K, r * 2.6, (D - Z) / 2, `float n=texture2D(tN,vec2(q.x*.5,q.y*${f3(D * 0.35)})).a;float x=abs(q.x);float ht=pw(1.-uP,1.6);col=c1*(exp(-x*x*9.)*1.1)*ht+c2*exp(-x*x*70.)*ht*.7;al=max(exp(-x*x*7.)*.65*ht,(1.-smoothstep(.05,.16+.1*n,x))*.6*(1.-uP))*smoothstep(1.,.93,abs(q.y));oc=.5;`, { square: true }));
    const body = K.group.children.slice(0, -1), glow = K.group.children[body.length];
    // 총구
    stage(K, { L: 0.3 }, () => {
      ribbon(K, many(K.n(12, 7), (i) => [i, i / K.n(12, 7), R(), i % 3 === 0 ? 1 : 0]).flat(), 4, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283,x=ez(uP*3.),d=mix(.1+x*.15,.3+x*(.35+.4*A.z),u);return vec3(cos(a)*d,.95+sin(a)*d,${f3(Z)}+d*.45);}`, `.075*(1.-u)*(1.-smoothstep(.25,.8,uP))`, { frag: `float e=1.-smoothstep(.4,1.,y);put(a1*1.1+a2*e*.7,e,.55);` });
      bills(K, [{ k: 'star', p: [0, 0.95, Z], s: [0.45, 1.15], l: 0.13 }, { k: 'glow', p: [0, 0.95, Z], s: [0.35, 0.6], l: 0.24 }, ...many(K.n(14, 7), () => ({ k: 'spark', p: [0, 0.95, Z], d: [(R() - 0.5) * 1.1, 0.6 * (R() - 0.3), 0.5 + 0.8 * R()], s: 0.034, l: 0.2, b: R() < 0.3 }))], { g: 3 });
    });
    // 끝: 벽이면 크게 튀고, 아니면 흩어진다
    const tip = K.group.children.length;
    stage(K, { z: D, t0: 0.045, L: 0.45 }, () => {
      const m = wall ? 1 : 0.45; bills(K, [{ k: 'star', p: [0, 0.95, wall ? -0.08 : 0], s: [0.4, 1.7 * m], l: 0.2 }, ...many(K.n(Math.round(26 * m), 6), () => ({ k: 'spark', p: [0, 0.95, -0.08], d: [(R() - 0.5) * 1.9, 1.1 * (R() - 0.25), wall ? -0.3 - 0.9 * R() : 0.4 * R()], s: 0.038, l: 0.2 + 0.22 * R(), b: R() < 0.4 })), ...(wall ? many(K.n(7, 4), () => ({ k: 'smoke', p: [(R() - 0.5) * 0.4, 0.95, -0.1], d: [(R() - 0.5) * 0.7, 0.6, -0.4], s: [0.16, 0.42], l: 0.4 })) : [])], { g: 5, smoke: [0.2, 0.18, 0.18] });
      if (wall) K.add(new THREE.PlaneGeometry(2, 2), K.mat(`varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(q.x*.75,.95+q.y*.75,-.06,1.);}`, `varying vec2 q;void main(){float r=length(q),a=atan(q.y,q.x),n=texture2D(tN,q*.6+.3).a;float g=ez(uP*2.);float e=exp(-pw((r-g*.8)*9.,2.));float c=(1.-smoothstep(.05,.45,r+(n-.5)*.4));put(mix(vec3(.02,.015,.012),c1*1.2+c2*.8,pw(1.-uP,1.6)),max(c*.95,e*.7*(1.-uP))*(1.-smoothstep(.7,1.,uP)),.8);}`), null, 9);
    });
    const ends = K.group.children.slice(tip), e = fin(K, [{ t: 0.03, kind: 'damage', len: D }]);
    e.setLen = (len) => { const l = Math.max(Z + 0.15, len), k = (l - Z) / (D - Z); for (const m of body) { m.scale.z = k; m.position.z = Z * (1 - k); } glow.scale.z = k; glow.position.z = (Z + l) / 2; for (const m of ends) m.position.z = l; }; return e;
  },
  // 맞은 상대: mode별 색
  stk_hit: (THREE, opt) => {
    const [A, B] = MM(opt), K = make(THREE, opt, { r: 1, life: 0.45, seed: 13, mode: 'laser' }, A, B), r = K.o.r, R = K.rnd;
    solo(K, 0.45, () => {
      ribbon(K, many(K.n(13, 7), (i) => [i, (i + 0.5 * R()) / K.n(13, 7), R(), i % 3 === 0 ? 1 : 0]).flat(), 4, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283,x=ez(uP*4.),k=mix(.22+x*.3,.4+x*(.45+.55*A.z),u)*${f3(r)};return ${FACE}*vec3(cos(a)*k,sin(a)*k,.45)+vec3(0.,.98,0.);}`, `${f3(r * 0.075)}*(1.-u)*(1.-smoothstep(.15,.5,uP))`, { frag: `float e=1.-smoothstep(.5,1.,y);put(a1*1.1+a2*e*.7,e,.6);` });
      bills(K, [{ k: 'star', p: [0, 0.98, 0], s: [0.3, 0.8 * r], l: 0.12, b: 1 }, ...many(K.n(20, 10), () => ({ k: 'spark', p: [0, 0.98, 0], d: pol(R() * 6.283, r * (0.4 + 0.7 * R()), 0.9 * (R() - 0.2)), s: 0.036, l: 0.2 + 0.2 * R(), b: R() < 0.4 }))], { g: 4 });
      ring(K, r * 0.85, { life: 0.32, h: 0.25, w: 0.45, seg: 36 });
    });
    return fin(K);
  },
  // ═════ 로켓 모드 ═════
  stk_rocket_shot: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.6, seed: 17 }, RK, LZ), R = K.rnd;
    solo(K, 0.6, () => bills(K, [{ k: 'star', p: [0, 1.2, 0.5], s: [0.6, 1.6], l: 0.17 }, ...many(K.n(12, 6), () => ({ k: 'fire', p: [0, 1.2, 0.5], d: [(R() - 0.5) * 0.5, 0.2 * R(), 0.3 + 0.7 * R()], s: [0.2, 0.36], l: 0.2 + 0.1 * R() })), ...many(K.n(16, 8), () => ({ k: 'smoke', p: [(R() - 0.5) * 0.2, 1.1, -0.3], d: [(R() - 0.5) * 0.9, 0.3 * R(), -0.7 - 0.8 * R()], s: [0.2, 0.6], l: 0.4 + 0.18 * R() })), ...many(K.n(16, 8), () => ({ k: 'spark', p: [0, 1.2, 0.5], d: [(R() - 0.5), 0.4 * R(), 0.7 + 0.8 * R()], s: 0.036, l: 0.25, b: 1 }))], { g: 2, smoke: [0.42, 0.39, 0.38] }));
    solo(K, 0.4, () => { ring(K, 1.0, { life: 0.34, h: 0.25, w: 0.5, seg: 36 }); });
    return fin(K);
  },
  stk_rocket: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1, seed: 19 }, RK, LZ), { r, enemy } = K.o, R = K.rnd;
    solo(K, 1, () => {
      toy(K, rocketGeo(THREE, enemy), null, `s=${f3(1.15 * r)};c=vec3(.03*sin(t*31.),1.0+.03*sin(t*23.),0.);R=rotAx(vec3(0.,0.,1.),t*5.);`, { gl: 60, sp: 1.2, glow: 0.25, order: 6 });
      // 추진 불꽃: 두꺼운 원뿔 두 겹
      for (const [w, l, hot] of [[0.21, 1.25, 0], [0.11, 0.75, 1]]) K.add(grid(THREE, K.n(18, 12), K.n(14, 8)), K.mat(`varying vec2 q;void main(){q=position.xy;float a=q.x*6.28318,g=min(1.,uT*8.),n=.12*sin(q.y*14.-uT*60.)+.07*sin(uT*97.);float w=${f3(w * r)}*(sin(3.14159*pw(q.y*.93+.06,.55))+n*q.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*w,1.+sin(a)*w,-.42*${f3(r)}-q.y*${f3(l * r)}*g*(1.+.10*sin(uT*71.)),1.);}`, `varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*2.,q.y*.8-uT*4.)).a;float al=1.-smoothstep(.35,1.,q.y+(n-.5)*.7);${hot ? 'put(c2+vec3(1.8)*(1.-q.y),al,.9);' : 'put(c1*(.7+n*.8)+c2*(1.-q.y)*.6,al*.9,.6);'}}`), null, 9 + hot);
      bills(K, [...many(K.n(30, 14), () => ({ k: 'smoke', p: [(R() - 0.5) * 0.12, 1, -0.9 * r], d: [(R() - 0.5) * 0.5, 0.25 * R(), -2.6 - 1.1 * R()], s: [0.16, 0.52], t: R(), l: 0.55 + 0.15 * R() })), ...many(K.n(14, 7), () => ({ k: 'spark', p: [0, 1, -0.6 * r], d: [(R() - 0.5) * 0.9, 0.4 * (R() - 0.5), -1.6 * R() - 0.6], s: 0.034, t: R(), l: 0.28, b: 1 }))], { loop: 1, g: 0, smoke: [0.40, 0.37, 0.37] });
      floor(K, 0.55 * r, 0.9 * r, `col=c1*.7;al=(1.-smoothstep(.1,1.,r))*.45;oc=.35;`);
    });
    return fin(K, [], true);
  },
  stk_rocket_boom: (THREE, opt) => { const K = make(THREE, opt, { r: 1.7, life: 1.0, seed: 23 }, RK, LZ); blast(K, K.o.r, K.o.life, { A: RK, B: LZ, n: 1.25 }); return fin(K, [{ t: 0, kind: 'damage', r: K.o.r }]); },
  // ═════ 에너지 블레이드 모드 평타: 일직선 내려찍기 (+Z가 앞). len = 닿는 거리 ═════
  stk_blade: (THREE, opt) => {
    const K = make(THREE, opt, { len: 3.8, w: 0.75, life: 0.95, seed: 29 }, BD, NW), { len: D, w: Wd } = K.o, R = K.rnd, HT = 0.17, TH = `mix(-1.15,1.50,pw(clamp((uT-.05)/${f3(HT - 0.05)},0.,1.),2.2))`;
    solo(K, 0.62, () => {
      toy(K, swordGeo(THREE), null, `float th=${TH},ap=smoothstep(0.,.07,t),o=smoothstep(.62,1.,k);s=${f3((D - 0.25) / 3.2)}*ap;c=vec3(0.,mix(1.35,.42,smoothstep(0.,1.5,th)),.25);P.x*=1.35;P*=1.-.15*o;R=rotAx(vec3(1.,0.,0.),th);`, { gl: 60, sp: 1.2, glow: 0, order: 8, fs: LIT + `float o=smoothstep(.55,1.,uP),n=texture2D(tN,vO.xy*.7).a;if(n<o*1.05)discard;if(lit_){float x=abs(vO.x)/.24;b=c1*(.75+.5*n)+c2*(1.-smoothstep(.0,.55,x))*.9+vec3(1.6)*(1.-smoothstep(.0,.16,x))+c2*smoothstep(.75,1.,x)*.8;}b+=c1*1.6*step(.01,o)*(1.-smoothstep(o*1.05,o*1.05+.12,n));` });
      // 내려긋는 궤적: 넓은 면
      K.add(grid(THREE, 8, K.n(36, 20)), K.mat(`varying vec2 q;varying float vD;void main(){q=vec2(position.x*2.-1.,position.y);float th=${TH},a=mix(-1.15,1.5,q.y);vD=th-a;float R_=${f3(D - 0.05)}*(1.-.03*q.x*q.x),py=mix(1.35,.42,smoothstep(0.,1.5,a));float wd=${f3(Wd * 0.95)}*smoothstep(0.,.55,q.y)*(1.-uP*.5);gl_Position=projectionMatrix*modelViewMatrix*vec4(q.x*wd,max(py+cos(a)*R_,.08),.25+sin(a)*R_,1.);}`, `varying vec2 q;varying float vD;void main(){if(vD<0.)discard;float n=texture2D(tN,vec2(q.x*.7,q.y*1.2+uT)).a,x=abs(q.x);float ed=1.-smoothstep(.55,1.,x+(n-.5)*.5);float f=exp(-vD*1.1)*(1.-smoothstep(.22,.6,uP));put(c1*(.6+n*.7)+c2*(exp(-x*x*9.)*.9+exp(-vD*9.)*.8),ed*f*smoothstep(.30,.75,q.y)*.8,.55);}`), null, 7);
    });
    // 땅이 일직선으로 쪼개진다
    stage(K, { z: 0.35 + (D - 0.35) / 2, t0: HT, L: 0.78 }, () => floor(K, Wd * 2.3, (D - 0.35) / 2 + 0.25, `float n=texture2D(tN,vec2(q.x*.4,q.y*.9)).r,m=texture2D(tN,vec2(q.x*.9,q.y*2.)).a;float y=q.y*.5+.5,x=q.x+(n-.5)*.16;float g=step(y,uP*9.);float tp=pw(sin(3.14159*clamp(y,0.,1.)),.4);float cr=1.-smoothstep(.085*tp,.085*tp+.05,abs(x)+(m-.5)*.05);float br=0.;{float k=fract(y*7.+step(0.,x)*.5)-.5;br=(1.-smoothstep(.0,.05,abs(k-abs(x)*.55+(m-.5)*.12)))*(1.-smoothstep(.25,.72,abs(x)))*step(.05,y);}float ht=pw(1.-uP,1.6);float dk=(1.-smoothstep(.25,.85,abs(x)+(n-.5)*.5))*tp;col=mix(vec3(.010,.014,.022),c1*(1.3*ht+.1)+c2*ht,max(cr,br*.8))+vec3(2.)*cr*pw(ht,3.)+c1*exp(-abs(x)*5.)*ht*.5;al=max(max(dk*.75,cr),br*.85)*g*(1.-smoothstep(.6,1.,uP));oc=.93;`, { square: true, y: 0.03 }));
    // 갈라진 틈에서 차례로 솟는 빛의 칼날
    solo(K, 0.6, () => {
      ribbon(K, many(K.n(26, 14), (i) => [i, (i + 0.5) / K.n(26, 14), R(), i % 4 === 3 ? 1 : 0]).flat(), 7, `vec3 P(float u,vec4 A,float st){float tt=clamp((uT-A.y*.09)/.42,0.,1.),h=ez(tt*2.6)*(.8+1.3*A.z)*(1.-.35*tt),sd=(A.x-2.*floor(A.x*.5)>.5?1.:-1.)*(.45+.55*fract(A.z*7.));return vec3(sd*${f3(Wd * 0.62)}*(1.+u*1.1),u*h*step(.001,tt),.55+A.y*${f3(D - 0.7)}+u*.25);}`, `.19*(1.-u)*(1.-smoothstep(.45,1.,clamp((uT-A.y*.09)/.42,0.,1.)))`, { frag: `float n=texture2D(tN,vec2(q.x*.9-uT*3.,vI*.17)).a,c=1.-smoothstep(.05,.5,y),e=1.-smoothstep(.5,1.,y);put(a1*(.8+n*.5)+a2*c*.8+vec3(.8)*c*(1.-q.x),e*(.6+.5*n),.6);` });
      bills(K, [{ k: 'star', p: [0, 0.4, D - 0.4], s: [0.6, 1.9], l: 0.2 }, ...many(K.n(38, 18), (i) => { const z = 0.5 + (i / 38) * (D - 0.6); return { k: 'spark', p: [0, 0.15, z], d: [(R() - 0.5) * 1.7, 0.6 + 1.0 * R(), 0.3 * R()], s: 0.038, t: 0.09 * i / 38, l: 0.28 + 0.25 * R(), b: R() < 0.4 }; }), ...many(K.n(14, 7), (i) => ({ k: 'smoke', p: [0, 0.1, 0.5 + (i / 14) * (D - 0.6)], d: [(i % 2 ? 1 : -1) * (0.6 + 0.5 * R()), 0.2, 0], s: [0.18, 0.48], t: 0.05, l: 0.45 }))], { g: 5, smoke: [0.34, 0.37, 0.42] });
      debris(K, rockGeo(THREE), fling(K, K.n(12, 6), 1.2, { v: 5, s: 0.085, life: 0.6, hot: 0.4 }), { base: [0.15, 0.15, 0.17], y: 0.1, g: 17 });
    }, HT);
    stage(K, { z: D - 0.4, t0: HT, L: 0.4 }, () => ring(K, 1.2, { life: 0.36, h: 0.35, w: 0.6, seg: 40 }));
    return fin(K, [{ t: HT, kind: 'damage', len: D, w: Wd }]);
  },
  // ═════ 해머 모드 평타: 거대한 해머 내려찍기. r = 피해 반경, z = 찍는 자리 ═════
  stk_hammer: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.7, z: 2.0, life: 1.45, seed: 31 }, HM_, LZ), { r, z: Z, enemy } = K.o, R = K.rnd, HT = 0.34;
    solo(K, 0.95, () => {
      // 나노가 모여 해머가 되고, 뒤로 젖혔다가 쾅
      addF(toy(K, hamGeo(THREE, enemy), null, `float bk=smoothstep(0.,.20,t),sw=pw(clamp((t-.22)/${f3(HT - 0.22)},0.,1.),2.6);float th=mix(-.35-.55*bk,1.52,sw);float bo=exp(-max(t-${f3(HT)},0.)*11.)*sin(max(t-${f3(HT)},0.)*34.)*.14;s=${f3((Z - 0.2) / 2.15 * 1.05)}*(1.+.10*bk);c=vec3(0.,mix(1.15,.62,sw)+max(bo,0.),.18);R=rotAx(vec3(0.,0.,1.),-.55*(1.-sw)*bk)*rotAx(vec3(1.,0.,0.),th-max(bo,0.));`, { gl: 50, sp: 0.9, glow: 0, order: 7, fs: LIT + `vec3 fn_=abs(normalize(cross(dFdx(vO),dFdy(vO))));float ax_=fn_.z>.55?0.:fn_.x>fn_.y?1.:2.;vec3 hx=HX((ax_<.5?vO.xy:ax_<1.5?vO.zy:vO.xz)*5.);float h=hh(hx.x*.37+hx.y*1.31+ax_*7.);float in_=smoothstep(0.,.17,uT)*1.15,o=smoothstep(.70,1.,uP)*1.1;if(h>in_||h<o)discard;if(lit_)b=c1*1.3+c2*(.5+1.2*exp(-max(uT-${f3(HT)},0.)*7.)*step(${f3(HT)},uT));b+=(c1*1.2+c2*.5)*exp(-(in_-h)*7.)*(1.-smoothstep(.17,.3,uT));b+=c1*1.3*step(.01,o)*(1.-smoothstep(o,o+.15,h));` }), HEX);
      // 머리가 지나간 두꺼운 궤적
      K.add(grid(THREE, 8, K.n(28, 16)), K.mat(`varying vec2 q;varying float vD;void main(){q=vec2(position.x*2.-1.,position.y);float sw=pw(clamp((uT-.22)/${f3(HT - 0.22)},0.,1.),2.6),th=mix(-.9,1.52,sw),a=mix(-.9,1.52,q.y);vD=th-a;float R_=${f3(Z)};gl_Position=projectionMatrix*modelViewMatrix*vec4(q.x*.70*smoothstep(0.,.5,q.y)+.45*pw(1.-q.y,1.5),max(mix(1.15,.62,q.y)+cos(a)*R_*.96,.1),.18+sin(a)*R_,1.);}`, `varying vec2 q;varying float vD;void main(){if(vD<0.||uT<.225)discard;float n=texture2D(tN,vec2(q.x*.8,q.y*1.1)).a;put(c1*(.6+n*.7)+c2*exp(-vD*5.)*.7,(1.-smoothstep(.6,1.,abs(q.x)+(n-.5)*.4))*exp(-vD*1.0)*(1.-smoothstep(${f3(HT)},${f3(HT + 0.18)},uT))*.85,.55);}`), null, 6);
    });
    solo(K, 0.26, () => nano(K, 40, { L: 0.26, r: 0.9, s: 0.05 }));
    stage(K, { z: Z, t0: HT, L: 1.1 }, () => {
      FNF(floor(K, r * 1.08, r * 1.08, `float n=texture2D(tN,q*.55+.2).r,m=texture2D(tN,q*1.4).a;float g=ez(uP*8.);if(r>g)discard;vec3 hx=HX(q*4.6);float cr_=length(hx.xy)/4.6,h=hh(hx.x*.71+hx.y*1.93);float ln=1.-smoothstep(.03,.10,hx.z);float sec=6.28318/10.,id=floor(a/sec+.5),da=abs(a-id*sec+(n-.5)*.6*r);float ck=(1.-smoothstep(.045*(1.-r)+.008,.045*(1.-r)+.022,da*r))*step(r,.65+.32*hh(id+3.));float ht=pw(1.-uP,1.7);float wv=exp(-pw((cr_-ez(uP*3.5)*1.1)*6.,2.));float dk=(1.-smoothstep(.70,1.,r+(n-.5)*.3))*.85;col=vec3(.016,.017,.015)*(1.+n);col=mix(col,c1*(.25+ht)+c2*wv*.6,ln*(.25+wv+ht*.4)*step(cr_,.86));col=mix(col,c1*1.4*ht+c2*ht*1.1+vec3(1.4)*pw(ht,4.),ck);al=max(dk,ck)*(1.-smoothstep(.68,1.,uP+(m-.5)*.25));oc=.96;`, { y: 0.03 }), HEX);
      toy(K, slab(THREE), { iA: many(K.n(14, 8), (i) => [(i + 0.25 + 0.5 * R()) / K.n(14, 8), R(), R(), R()]).flat() }, `float a=A.x*6.28318,x=clamp((t-.01-A.w*.04)/.13,0.,1.),up=1.-pw(1.-x,3.);up+=.18*sin(3.14159*x);float dn=smoothstep(.62,1.,k+A.y*.08);float z=.26+.26*A.y;float d=${f3(r)}*(.72+.16*A.z);c=vec3(sin(a)*d,(up-1.)*1.8*z-dn*2.*z+.42*z,cos(a)*d);P*=vec3(z*1.15,z*(1.1+.8*A.w),z);R=rotAx(vec3(0.,1.,0.),a)*rotAx(vec3(1.,0.,0.),.42+.45*A.z)*rotAx(vec3(0.,0.,1.),(A.y-.5)*.5);`, { gl: 24, sp: 0.35, glow: 0, fs: `float n=texture2D(tN,vO.xy*.7+vA.yz).a,n2=texture2D(tN,vO.xy*1.9+vO.z).r;b=mix(vec3(.09,.095,.09),vec3(.33,.33,.29),n)*(.7+.6*n2);b+=c1*1.4*exp(-max(vO.y+.45,0.)*4.5)*pw(1.-uP,1.6);` });
    });
    stage(K, { z: Z, t0: HT, L: 0.55 }, () => {
      ring(K, r * 1.12, { life: 0.42, h: 0.75, w: 1.2, seg: 60 }); ring(K, r * 0.9, { t0: 0.07, life: 0.36, h: 0.4, w: 0.8, a: LZ });
      ribbon(K, many(K.n(14, 8), (i) => [i, (i + 0.4 * R()) / K.n(14, 8), R(), i % 3 === 2 ? 1 : 0]).flat(), 5, `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318,g=1.-pw(1.-clamp(uT*8.,0.,1.),3.),b=smoothstep(.1,.5,uP)*.9;float l=${f3(r)}*(.5+.45*A.z)*g,x=mix(b,1.,u)*l;return vec3(sin(a)*x,.1+x*(.35+.8*fract(A.z*5.)),cos(a)*x);}`, `${f3(r * 0.08)}*(1.-u)*(.6+A.z)*(1.-smoothstep(.3,.65,uP))`, { frag: `float c=1.-smoothstep(.05,.55,y),e=1.-smoothstep(.45,1.,y);put(a1*1.1+a2*c*.8,e,.55);` });
      bills(K, [{ k: 'star', p: [0, 0.4, 0], s: [0.8, 2.2], l: 0.18 }, ...many(K.n(24, 12), (i) => ({ k: 'smoke', p: pol(i * 0.262, r * 0.55, 0.1), d: pol(i * 0.262, r * (0.45 + 0.3 * R()), 0.25 * R()), s: [0.24, 0.62], l: 0.4 + 0.15 * R() })), ...many(K.n(34, 16), () => ({ k: 'spark', p: [0, 0.2, 0], d: pol(R() * 6.283, r * (0.4 + 0.7 * R()), 0.5 + 1.4 * R()), s: 0.04, l: 0.3 + 0.24 * R(), b: R() < 0.4 }))], { g: 6, smoke: [0.40, 0.39, 0.36] });
      debris(K, rockGeo(THREE), fling(K, K.n(18, 9), r, { v: 6.5, s: 0.11, life: 0.55, hot: 0.4 }), { base: [0.18, 0.18, 0.16], y: 0.2, g: 19 });
    });
    return fin(K, [{ t: HT, kind: 'damage', r, z: Z }]);
  },
  // ═════ 전환 효과 (벗어 놓은 수트 자리에서) ═════
  // 레이저 → 다른 모드: 빈 수트가 달아오르다 자폭
  stk_exit_laser: (THREE, opt) => {
    const K = make(THREE, opt, { r: 2.5, fuse: 0.7, life: 1.85, seed: 37, shell: true }, LZ, RK), { r, fuse: T0 } = K.o, R = K.rnd;
    if (K.o.shell) solo(K, T0 + 0.03, () => suit(K, 'laser', { body: `float j=uP*uP;s=1.+.10*j*(.5+.5*sin(t*70.));c=vec3(sin(t*91.)*.05*j,0.,cos(t*83.)*.05*j);`, lit: `.5+2.*uP`, fs: `float g=uP*uP;float n=texture2D(tN,uv*.07).r;float ck=1.-smoothstep(.0,.05+.05*g,abs(n-.5));b=mix(b,b*.6+c1*g*.9,.8);b+=(c1*1.6+c2*1.4*g)*max(ck,ln*.6)*g*(.7+.5*sin(uT*46.));` }));
    solo(K, T0, () => {
      floor(K, r, r, `float bl=.55+.45*sin(uT*uT*70.);float rg=1.-smoothstep(.010,.024,abs(r-.965));float c_=1.-smoothstep(.0,.05,abs(r-(1.-uP)*.93));float st=step(.5,fract(a*18./6.28318+uT*.6))*step(.86,r)*step(r,.94);col=mix(vec3(.02,.012,.005),c1*1.2+c2*.3,max(max(rg,c_),st*bl));al=max(.28*(1.-smoothstep(.97,1.,r)),max(max(rg,c_*.9),st*.9*bl));oc=.85;`);
      ribbon(K, many(K.n(16, 8), (i) => [i, i / K.n(16, 8), R(), i % 3 === 0 ? 1 : 0]).flat(), 8, `vec3 P(float u,vec4 A,float st){float f=fract(uT*(1.6+A.z)+A.x*.37),x=1.-clamp(f+u*.25,0.,1.);float a=A.y*6.283+x;return vec3(cos(a)*x*1.5,.3+A.z*1.3*(.4+.6*x)+.5*(1.-x),sin(a)*x*1.5);}`, `.05*uP*sin(3.14159*u)`, {});
    });
    solo(K, 1.1, () => { }, T0); blast(K, r, 1.1, { A: LZ, B: RK, n: 1.7, t0: T0, sh: 0.12 });
    stage(K, { t0: T0, L: 0.8 }, () => debris(K, parts(THREE, [[rbox(THREE, 1.4, 1.0, 0.3, 0.08), 0xffffff]]), fling(K, K.n(18, 9), r * 1.05, { v: 9, s: 0.13, life: 0.8, hot: 1 }), { base: [0.05, 0.11, 0.22], b2: [0.42, 0.06, 0.07], y: 1.0, g: 15, gloss: 60, spec: 1.2 }));
    return fin(K, [{ t: T0, kind: 'damage', r }]);
  },
  // 로켓 → 다른 모드: 빈 수트가 로켓을 쏘아 올리고, 주위에 마구 떨어진다. fx.hits = [{t, x, z, r}]
  stk_exit_rocket: (THREE, opt) => {
    const at = opt && opt.at, K = make(THREE, opt, { r: 3.2, n: at ? at.length : 9, br: 1.05, life: 2.75, seed: 41, shell: true }, RK, LZ), { r, n: N, br, enemy } = K.o, R = K.rnd;
    const H = at ? at.map(([t, x, z]) => ({ t, x, z, r: br, kind: 'damage' })) : many(N, (i) => { const a = i * 2.39996 + 0.5 * R(), d = r * Math.sqrt((i + 0.35) / N); return { t: 0.95 + i * 0.12 + 0.05 * R(), x: Math.sin(a) * d, z: Math.cos(a) * d, r: br, kind: 'damage' }; }), iA = H.flatMap((h, i) => [h.x, h.z, h.t, (i * 0.37) % 1]);
    if (K.o.shell) solo(K, 1.0, () => suit(K, 'rocket', { out: `smoothstep(.62,1.,uP)`, lit: `.6+.8*sin(uT*30.)*sin(uT*30.)`, body: `c=vec3(0.,-.05*abs(sin(t*28.))*step(t,.55),0.);` }));
    // 솟아오르는 로켓
    solo(K, 0.95, () => {
      toy(K, rocketGeo(THREE, enemy), { iA: many(N, (i) => [i / N, R(), R(), (i % 2) * 2 - 1]).flat() }, `float x=max(t-A.x*.42,0.);float y=x*x*26.+x*3.;s=.62*step(.001,x)*(1.-smoothstep(5.5,7.5,y));c=vec3(A.w*.42+(A.y-.5)*y*.22,1.6+y,(A.z-.5)*y*.22);R=rotAx(vec3(1.,0.,0.),-1.5708);`, { gl: 60, sp: 1, glow: 0.25 });
      bills(K, many(N, (i) => i).flatMap((i) => [{ k: 'glow', p: [((i % 2) * 2 - 1) * 0.42, 1.6, 0], s: [0.3, 0.55], t: (i / N) * 0.42, l: 0.14, b: 1 }, ...many(K.n(4, 2), () => ({ k: 'smoke', p: [((i % 2) * 2 - 1) * 0.42, 1.5, 0], d: [(R() - 0.5) * 0.9, 0.7 * R() + 0.2, (R() - 0.5) * 0.9], s: [0.16, 0.5], t: (i / N) * 0.42, l: 0.42 })), { k: 'flame', p: [((i % 2) * 2 - 1) * 0.42, 1.7, 0], d: [0, 2.6, 0], s: [0.26, 0.12], t: (i / N) * 0.42, l: 0.26 }]), { g: 0, smoke: [0.42, 0.39, 0.38] });
    });
    solo(K, K.o.life, () => {
      // 떨어질 자리 표시
      K.add(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), K.mat(`attribute vec4 iA;varying vec2 q;varying float vK;void main(){q=position.xz;vK=(uT-iA.z+.55)/.55;gl_Position=projectionMatrix*modelViewMatrix*vec4(iA.x+q.x*${f3(br)},.045,iA.y+q.y*${f3(br)},1.);}`, `varying vec2 q;varying float vK;void main(){if(vK<0.||vK>1.)discard;float r=length(q),a=atan(q.x,q.y);float rg=1.-smoothstep(.02,.045,abs(r-.92)),c_=1.-smoothstep(.02,.05,abs(r-mix(1.,.12,vK)));float cx=(1.-smoothstep(.02,.045,min(abs(q.x),abs(q.y))))*step(.55,r)*step(r,.92);put(mix(vec3(.03,.008,.004),c1*1.2+c2*.4,max(max(rg,c_),cx)),max(.34*step(r,.92),max(max(rg,c_),cx))*smoothstep(0.,.15,vK),.85);}`), { iA }, 2);
      // 내리꽂히는 로켓과 꼬리
      toy(K, rocketGeo(THREE, enemy), { iA }, `float x=(t-A.z+.30)/.30;s=1.0*step(0.,x)*step(x,1.);float e=1.-x;c=vec3(A.x+e*1.2,.35+e*6.5,A.y-e*.6);R=rotAx(vec3(0.,0.,1.),-.18)*rotAx(vec3(1.,0.,0.),1.5708)*rotAx(vec3(0.,0.,1.),t*8.);`, { gl: 60, sp: 1, glow: 0.35, order: 7 });
      ribbon(K, iA, 8, `vec3 P(float u,vec4 A,float st){float x=(uT-A.z+.30)/.30,e=clamp(1.-x+u*.42,0.,1.4);return vec3(A.x+e*1.2,.5+e*6.5,A.y-e*.6);}`, `.20*(1.-u)*step(0.,uT-A.z+.30)*step(uT-A.z,.05)`, { frag: `float n=texture2D(tN,vec2(q.x*1.4+uT*5.,y*.4)).a,e=1.-smoothstep(.2,1.,y);put(c1*(.8+n*.6)+c2*e*(1.-q.x)*1.1,e*(1.-q.x*.8)*(.6+.5*n),.55);` });
      // 폭발 고리와 그을음
      K.add(grid(THREE, K.n(34, 20), 4), K.mat(`attribute vec4 iA;varying vec2 q;varying float vK;void main(){q=position.xy;vK=(uT-iA.z)/.38;float a=q.x*6.28318,g=ez(clamp(vK,0.,1.)*1.2),R_=${f3(br)}*(.15+.95*g)-q.y*.42*(1.-g*.5);gl_Position=projectionMatrix*modelViewMatrix*vec4(iA.x+cos(a)*R_,.05+.5*q.y*(1.-q.y)*2.,iA.y+sin(a)*R_,1.);}`, `varying vec2 q;varying float vK;void main(){if(vK<0.||vK>1.)discard;float n=texture2D(tN,vec2(q.x*4.,q.y*.5-uT)).a,e=exp(-q.y*5.);put(c1*(.7+n*.6)+c2*e*.8,(e*.9+n*.4*(1.-q.y))*pw(1.-vK,1.2),.5);}`), { iA }, 4);
      K.add(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), K.mat(`attribute vec4 iA;varying vec2 q;varying float vK;void main(){q=position.xz;vK=(uT-iA.z)/.75;gl_Position=projectionMatrix*modelViewMatrix*vec4(iA.x+q.x*${f3(br)},.03+iA.w*.008,iA.y+q.y*${f3(br)},1.);}`, `varying vec2 q;varying float vK;void main(){if(vK<0.||vK>1.)discard;float r=length(q),n=texture2D(tN,q*.5+.3).r,m=texture2D(tN,q*1.2).a;float dk=1.-smoothstep(.3,.95,r+(n-.5)*.6),em=(1.-smoothstep(0.,.06,abs(m-.5)))*(1.-smoothstep(.2,.8,r)),ht=pw(1.-vK,2.);put(mix(vec3(.016,.013,.014),c1*1.3+c2*.6,em*ht),max(dk*.8,em*ht)*(1.-smoothstep(.55,1.,vK)),.95);}`), { iA }, 1);
      bills(K, H.flatMap((h) => { const p = (y) => [h.x, y, h.z]; return [{ k: 'star', p: p(0.5), s: [0.6, 1.7], t: h.t, l: 0.16 }, ...many(K.n(7, 4), () => ({ k: 'fire', p: p(0.35), d: pol(R() * 6.283, br * (0.3 + 0.3 * R()), 0.4 + 0.7 * R()), s: [0.26, 0.55], t: h.t + 0.03 * R(), l: 0.32 + 0.16 * R(), b: R() < 0.3 })), ...many(K.n(5, 2), () => ({ k: 'smoke', p: p(0.5), d: pol(R() * 6.283, br * 0.5, 0.9), s: [0.3, 0.7], t: h.t + 0.08, l: 0.5 })), ...many(K.n(9, 4), () => ({ k: 'spark', p: p(0.3), d: pol(R() * 6.283, br * (0.5 + 0.7 * R()), 0.4 + 0.9 * R()), s: 0.038, t: h.t, l: 0.3 + 0.2 * R(), b: 1 }))]; }), { g: 5, smoke: [0.11, 0.095, 0.10] });
    });
    return fin(K, H);
  },
  // 블레이드 → 다른 모드: 수트가 빛의 칼날로 갈라지며 사방으로 방출
  stk_exit_blade: (THREE, opt) => {
    const K = make(THREE, opt, { r: 2.9, life: 1.2, seed: 43, shell: true }, BD, NW), { r } = K.o, R = K.rnd, T0 = 0.22;
    if (K.o.shell) solo(K, T0 + 0.12, () => suit(K, 'blade', { out: `smoothstep(.45,1.,uP)`, lit: `1.+2.*uP`, fs: `b+=(c1*1.1+c2*.7)*uP*uP;` }));
    solo(K, T0 + 0.02, () => { ring(K, 0.35, { life: T0, h: 0.5, w: 0.6, from: r * 2.2 }); ribbon(K, many(K.n(18, 9), (i) => [i, i / K.n(18, 9), R(), i % 3 === 0 ? 1 : 0]).flat(), 8, `vec3 P(float u,vec4 A,float st){float x=clamp(uP*1.2+u*.3-A.z*.2,0.,1.);x*=x;float a=A.y*6.283+x*1.5,d=mix(${f3(r * 0.75)},.1,x);return vec3(cos(a)*d,mix(.2+A.z*1.4,1.,x),sin(a)*d);}`, `.07*sin(3.14159*u)`, {}); });
    stage(K, { t0: T0, L: 0.95 }, () => {
      hexFloor(K, r * 1.02, `ez(uP*3.4)*1.12`, `1.-smoothstep(.5,1.,uP)`, { sc: 2.6, bg: 0.62 });
      // 날아가는 빛의 검들
      toy(K, swordGeo(THREE), { iA: many(K.n(10, 7), (i) => [i / K.n(10, 7), R(), R(), i % 2]).flat() }, `float e=1.-pw(1.-clamp(t/.40,0.,1.),2.4),a=A.x*6.28318+e*.35;float d=${f3(r * 0.80)}*e;s=.40*smoothstep(0.,.05,t)*(1.-smoothstep(.5,.85,k))*(.85+.3*A.y);P.x*=1.3;P.y-=1.6;c=vec3(sin(a)*d,.75+.25*A.w,cos(a)*d);R=rotAx(vec3(0.,1.,0.),a)*rotAx(vec3(1.,0.,0.),1.5);`, { gl: 60, sp: 1, glow: 0, order: 8, fs: LIT + `if(lit_){float x=abs(vO.x)/.24;b=c1*.9+c2*(1.-smoothstep(.0,.5,x))+vec3(1.4)*(1.-smoothstep(0.,.2,x));}` });
      ribbon(K, many(K.n(10, 7), (i) => [i, i / K.n(10, 7), R(), 0]).flat(), 9, `vec3 P(float u,vec4 A,float st){float t_=max(uT-u*.16,0.),e=1.-pw(1.-clamp(t_/.40,0.,1.),2.4),a=A.y*6.28318+e*.35,d=${f3(r * 0.74)}*e;return vec3(sin(a)*d,.80,cos(a)*d);}`, `.22*(1.-u)*(1.-smoothstep(.25,.55,uP))`, { frag: `float n=texture2D(tN,vec2(q.x*1.2-uT*3.,y*.4)).a,e=1.-smoothstep(.2,1.,y);put(a1*(.8+n*.5)+a2*e*.6,e*(1.-q.x)*(.6+.5*n),.5);` });
    });
    stage(K, { t0: T0, L: 0.55 }, () => {
      ring(K, r * 1.03, { life: 0.46, h: 1.0, w: 1.3, seg: 72 }); ring(K, r * 0.85, { t0: 0.08, life: 0.4, h: 0.5, w: 0.8, a: NW });
      K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;float g=ez(uP*1.5);vec3 p=vec3(position.x,max(position.y,0.)*.7,position.z)*${f3(r)}*(.1+.9*g);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){if(vO.y<0.)discard;float f=pw(1.-abs(dot(normalize(vN),normalize(vV))),2.2),n=texture2D(tN,vec2(atan(vO.x,vO.z)*.955,vO.y*.7-uT*2.)).a;put(c1*(.6+n)+c2*f*.7,(f*.9+smoothstep(.55,.8,n)*.25+exp(-vO.y*9.)*.5)*pw(1.-uP,1.4),.35);}`, { side: THREE.FrontSide }), null, 13);
      ribbon(K, many(K.n(10, 6), (i) => [i, i / 10, R(), i % 2]).flat(), K.n(13, 8), `vec3 P(float u,vec4 A,float st){float a=A.y*6.283,d=u*${f3(r * 0.95)}*ez(uP*4.);return vec3(cos(a)*d,.9*(1.-u)+.15,sin(a)*d)+jit(u,A.x,st,8.)*.55*u;}`, `.07*(1.-u*.6)*(1.-uP)`);
      bills(K, [{ k: 'star', p: [0, 1, 0], s: [1.0, 2.8], l: 0.22 }, { k: 'glow', p: [0, 1, 0], s: [0.8, 1.9], l: 0.36 }, ...many(K.n(44, 20), () => ({ k: 'spark', p: [0, 1, 0], d: pol(R() * 6.283, r * (0.4 + 0.6 * R()), 1.0 * (R() - 0.2)), s: 0.042, l: 0.3 + 0.24 * R(), b: R() < 0.4 }))], { g: 3 });
    });
    return fin(K, [{ t: T0, kind: 'damage', r }]);
  },
  // 해머 → 다른 모드: 벗은 수트가 혼자 상대에게 돌진 [반복, 수트를 따라다니고 +Z = 돌진 방향]. mode를 주면 그 수트
  stk_husk: (THREE, opt) => {
    const mode = (opt && opt.mode) || 'hammer', [A, B] = MODE[mode], K = make(THREE, opt, { seed: 47, mode, shell: true, size: 1 }, A, B), { size: z } = K.o, R = K.rnd;
    solo(K, 1, () => {
      if (K.o.shell) suit(K, mode, { body: `s=${f3(z)};c=vec3(0.,.22+.05*sin(t*9.),0.);R=rotAx(vec3(0.,0.,1.),sin(t*13.)*.05)*rotAx(vec3(1.,0.,0.),.48);`, lit: `1.1+.6*sin(uT*17.)` });
      const J = [[-0.18, 0.34, -0.30], [0.18, 0.34, -0.30], [-0.10, 0.86, -0.72], [0.10, 0.86, -0.72]];
      bills(K, [...J.flatMap((p) => many(K.n(9, 4), () => ({ k: 'flame', p: p.map((v) => v * z), d: [(R() - 0.5) * 0.25, -0.3 * R(), (-1.0 - 0.7 * R()) * z], s: [0.24 * z, 0.09], t: R(), l: 0.2 + 0.1 * R(), b: R() < 0.3 }))), ...many(K.n(14, 7), () => ({ k: 'smoke', p: [(R() - 0.5) * 0.4, 0.3, -0.7 * z], d: [(R() - 0.5) * 0.6, 0.2 * R(), -1.6 * z], s: [0.16, 0.45], t: R(), l: 0.45 })), ...many(K.n(12, 6), () => ({ k: 'spark', p: [(R() - 0.5) * 0.5, 0.2, -0.3], d: [(R() - 0.5) * 0.8, 0.5 * R(), -1.4], s: 0.032, t: R(), l: 0.28, b: R() < 0.4 }))], { loop: 1, g: 1, smoke: [0.30, 0.30, 0.30] });
      ribbon(K, many(K.n(8, 5), (i) => [i, i / K.n(8, 5), R(), i % 3 === 0 ? 1 : 0]).flat(), 9, `vec3 P(float u,vec4 A,float st){float f=fract(uT*(2.+A.z)+A.x*.37),a=A.y*6.283,w=${f3(0.55 * z)}+.2*A.z;return vec3(cos(a)*w,max(.95*${f3(z)}+sin(a)*w*1.5,.08),.7-f*1.6-u*(.5+.7*A.z));}`, `.045*sin(3.14159*u)*sin(3.14159*fract(uT*(2.+A.z)+A.x*.37))`);
      floor(K, 0.75 * z, 0.85 * z, `col=mix(vec3(.008,.012,.008),c1*.8,exp(-pw((r-.75)*7.,2.)));al=(1.-smoothstep(.4,1.,r))*.5;oc=.75;`);
    });
    return fin(K, [], true);
  },
  // 돌진 수트의 주먹질 (상대 위치). dir 1 | -1
  stk_husk_punch: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.05, dir: 1, life: 0.45, seed: 53 }, HM_, LZ), { r, dir } = K.o, R = K.rnd;
    solo(K, 0.45, () => {
      FNF(K.add(new THREE.PlaneGeometry(2, 2), K.mat(`varying vec2 q;void main(){q=position.xy;float g=.55+.6*ez(uP*3.);vec4 c=modelViewMatrix*vec4(${f3(0.12 * dir)},1.02,0.,1.);c.xy+=q*${f3(r * 0.8)}*g;c.z+=.75;gl_Position=projectionMatrix*c;}`, `varying vec2 q;void main(){vec2 p=abs(q);float d=max(dot(p,vec2(.5,.8660254)),p.x);float e=1.-smoothstep(.0,.10,abs(d-.80)),e2=1.-smoothstep(0.,.06,abs(d-.52)),in_=(1.-smoothstep(.40,.46,d));put(c1*1.2+c2*(e*.7+in_*(1.-uP)),max(max(e,e2*.8),in_*pw(1.-uP,3.))*pw(1.-uP,1.2),.6);}`), null, 15), '');
      bills(K, [{ k: 'star', p: [0, 1, 0], s: [0.5, 1.6 * r], l: 0.17 }, ...many(K.n(22, 10), () => ({ k: 'spark', p: [0, 1, 0], d: pol(R() * 6.283, r * (0.5 + 0.7 * R()), 0.9 * (R() - 0.2)), s: 0.04, l: 0.22 + 0.18 * R(), b: R() < 0.4 })), ...many(K.n(6, 3), (i) => ({ k: 'smoke', p: [0, 0.9, 0], d: pol(i, r * 0.6, 0.2), s: [0.2, 0.42], l: 0.32 }))], { g: 4, smoke: [0.36, 0.36, 0.33] });
      ring(K, r, { life: 0.34, h: 0.3, w: 0.5, seg: 40 });
    });
    return fin(K);
  },
  // 수트가 수명을 다해 나노 가루로 흩어진다 (돌진 수트, 하위 수트 공용). size = 크기
  stk_husk_end: (THREE, opt) => {
    const mode = (opt && opt.mode) || 'hammer', [A, B] = MODE[mode], K = make(THREE, opt, { life: 0.85, seed: 59, mode, shell: true, size: 1 }, A, B), z = K.o.size, R = K.rnd;
    if (K.o.shell) solo(K, 0.6, () => suit(K, mode, { body: `s=${f3(z)};c=vec3(0.,.10*(1.-k),0.);`, out: `smoothstep(.05,1.,uP)`, lit: `1.-uP` }));
    nano(K, 54, { L: 0.8, dir: -1, r: 0.5 * z });
    solo(K, 0.45, () => { ring(K, 1.1 * z, { life: 0.4, h: 0.25, w: 0.5, seg: 40 }); bills(K, many(K.n(16, 8), () => ({ k: 'spark', p: pol(R() * 6.283, 0.3, 0.3 + R()), d: pol(R() * 6.283, 0.8 * R(), 0.7 * R()), s: 0.03, l: 0.35 })), { g: 2 }); });
    return fin(K);
  },
  // ═════ 2가젯: 하위 수트 소환 → 대기 [반복]. 공격은 stk_laser { len, r:0.17 } ═════
  stk_minion_in: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.95, seed: 61, shell: true, size: 0.72 }, BD, LZ), z = K.o.size, R = K.rnd;
    if (K.o.shell) solo(K, 0.95, () => suit(K, 'laser', { F: `smoothstep(.12,.72,uT)*1.75`, body: `s=${f3(z)};c=vec3(0.,.16,0.);`, lit: `1.` }));
    solo(K, 0.95, () => { hexFloor(K, 1.05, `uT*2.2`, `1.-smoothstep(.7,1.,uP)`, { sc: 3.6 });
      // 하늘에서 내려오는 설계도 빛기둥
      K.add(grid(THREE, K.n(6, 6), 8), K.mat(`varying vec2 q;void main(){q=position.xy;float a=q.x*6.28318,g=smoothstep(0.,.12,uP);gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*.58,.03+q.y*2.6*g,sin(a)*.58,1.);}`, `varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*3.,q.y*.6+uT*1.2)).a;float sc=step(.55,fract(q.y*16.+uT*3.)),e=1.-smoothstep(.0,.06,min(fract(q.x*6.),1.-fract(q.x*6.)));put(c1*(.6+n*.6)+c2*e*.4,(sc*.18+e*.6+.10)*(1.-q.y)*(1.-smoothstep(.55,.95,uP)),.35);}`), null, 9); });
    nano(K, 40, { t0: 0.05, L: 0.7, r: 0.5 * z });
    stage(K, { t0: 0.72, L: 0.35 }, () => { ring(K, 1.2, { life: 0.32, h: 0.3, w: 0.5, seg: 40 }); bills(K, [{ k: 'star', p: [0, 1.35, 0.2], s: [0.3, 1.0], l: 0.2, b: 1 }], {}); });
    return fin(K, [{ t: 0.72, kind: 'ready' }]);
  },
  stk_minion: (THREE, opt) => {
    const K = make(THREE, opt, { seed: 67, shell: true, size: 0.72 }, BD, LZ), z = K.o.size, R = K.rnd;
    solo(K, 1, () => {
      if (K.o.shell) suit(K, 'laser', { body: `s=${f3(z)};c=vec3(0.,.16+.045*sin(t*3.4),0.);R=rotAx(vec3(1.,0.,0.),.06);`, lit: `1.05+.2*sin(uT*6.)`, col: 'd1', hot: 'd2' });
      bills(K, [-0.13, 0.13].flatMap((x) => many(K.n(8, 4), () => ({ k: 'flame', p: [x, 0.19, 0], d: [(R() - 0.5) * 0.08, -0.22, (R() - 0.5) * 0.08], s: [0.15, 0.05], t: R(), l: 0.18 + 0.08 * R() }))), { loop: 1, g: 0 });
      FNF(floor(K, 0.62, 0.62, `vec2 p=abs(q);float d=max(dot(p,vec2(.5,.8660254)),p.x);float ln=1.-smoothstep(.02,.05,abs(d-.80)),in_=1.-smoothstep(.0,.8,r);col=mix(vec3(.006,.012,.022),c1*1.1+c2*.2,ln)+c1*in_*.4;al=max(.42*(1.-smoothstep(.80,.84,d)),ln);oc=.8;`), '');
    });
    return fin(K, [], true);
  },
};
// 미리보기용 모형 (정점 색). suitGeometry(THREE, mode)
export const suitGeometry = (THREE, mode, enemy) => { const g = suitGeo(THREE, mode, enemy), c = g.getAttribute('gC'), L = (MODE[mode] || MODE.laser)[0][1], k = 1 / Math.max(...L); for (let i = 0; i < c.count; i++) if (c.getX(i) > 0.95 && c.getY(i) > 0.95 && c.getZ(i) > 0.95) c.setXYZ(i, Math.min(1, L[0] * k + 0.25), Math.min(1, L[1] * k + 0.25), Math.min(1, L[2] * k + 0.25)); g.setAttribute('color', c); return g; };
