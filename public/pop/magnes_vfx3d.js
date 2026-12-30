// 매그네스 스킬 이펙트 (three.js 0.170). 다른 *_vfx3d.js와 쓰는 방법이 같습니다. 이 파일 하나만 있으면 됩니다.
// const fx = EFFECTS.이름(THREE, { ... }); scene.add(fx.object);  매 프레임 if (!fx.update(t, dt)) fx.dispose();
// 1 = 바닥 한 칸, 앞 = +Z, 원점 = 발밑. [반복]은 끝낼 때 dispose(). 공통 옵션: enemy(상대 팀 색), low(가벼운 버전)
// tone: 'violet'(보라 + 빨강·파랑 양극, 기본) | 'blue'(파랑) | 'magnet'(빨강 + 파랑)
//
//  ─ 평타 ─
//   mgn_cast                          전자기파 쏘는 손동작
//   mgn_wave   { r:1 }                [반복] 날아가는 전자기파. 위치와 방향은 게임이 움직임
//   mgn_hit    { r:1 }                금속이 아닌 적이 맞았을 때 (700)
//   mgn_grab   { y:0.9 }              금속을 붙잡는 순간 (철제벽, 금속 적, 로켓·총알)
//   mgn_hold   { kind, size, y:1.7 }  [반복] 떠 있는 금속. kind = 'wall' | 'scrap' | 'rocket' | 'bullet' | 'none'(적을 띄웠을 때. 적 모델은 게임이 y로 올림)
//   mgn_tether { len, y1:1.7 }        [반복] 손과 금속을 잇는 줄. 매그네스 위치에 두고 금속 쪽으로 회전, len = 거리
//   mgn_throw                         던지는 순간 (금속이 있던 자리, 던지는 방향으로 회전)
//   mgn_fly    { kind, size }         [반복] 날아가는 금속
//   mgn_crash  { r:1.7 }              부딪친 자리. 바로 피해
//  ─ 스타파워 ─
//   mgn_slow                          [반복] 1스타파워. 느려진 적
//   mgn_squash                        2스타파워. 금속 적을 우그러뜨림. fx.hits = 3번 짓누르는 시간과 피해 비율(part)
//               const cr = crumpleModel(THREE, 적모델, { height: 적키 });  재생 중 매 프레임 cr.set(fx.crush(t))
//   mgn_bound                         [반복] 찌그러져 공격할 수 없는 동안. cr.set(0.95) 유지, 끝나면 0.25초 동안 0으로 줄이고 cr.restore()
//  ─ 궁극기 ─
//   mgn_ult_charge { size:1.35, from:3.6 }  고철 모으기. 1.0초에 발사. 매그네스 위치
//   mgn_ult_ball   { size:1.35, speed }     [반복] 굴러가는 고철 공. speed = 초당 이동 칸
//   mgn_ult_end    { r:2.6 }                끝에서 폭발. 바로 피해
//   mgn_shield_break { r:1.15 }             보호막이 즉시 깨지는 순간 (보호막 쓴 적 위치)
//  ─ 가젯 ─
//   mgn_crush  { r:4.2 }              1가젯. 0초에 범위 안 적 공격을 멈추고, 0.3~1.25초 동안 분쇄 (fx.hits: freeze, crush)
//   mgn_freeze { kind, y:1 }          [반복] 공중에 멈춘 적 공격. kind = 'bullet' | 'rocket' | 'none'(게임 모델 그대로)
//   mgn_shred  { kind, y:1 }          갈려서 가루가 되는 자리. 0.16초에 게임 모델 숨기기
//   mgn_control { r:4.2 }             2가젯 발동. 0.15초에 적용
//   mgn_puppet { h:2.0 }              [반복] 조종당하는 적. h = 적의 키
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

// 매그네스: 보랏빛 자기력 + 빨강(N극)·파랑(S극) + 진짜 쇳덩이. [짙은, 중간, 뜨거운]
const VI = [[0.17, 0.03, 0.66], [1.05, 0.27, 2.6], [2.1, 1.35, 2.9]], BL = [[0.0, 0.09, 0.62], [0.06, 0.55, 2.6], [0.75, 1.8, 2.9]], RD = [[0.55, 0.0, 0.07], [2.5, 0.15, 0.30], [2.9, 1.0, 0.95]], IC = [[0.0, 0.16, 0.5], [0.15, 1.1, 2.3], [1.2, 2.3, 2.9]], EL = VI, SPK = [[0.6, 0.2, 0.02], [2.6, 1.35, 0.3], [2.9, 2.5, 1.4]];
// tone: 'violet'(보라 + 양극) | 'blue'(파랑) | 'magnet'(빨강 + 파랑)
const PAL = { violet: { A: VI, B: BL, N: RD, S: BL }, blue: { A: BL, B: IC, N: IC, S: BL }, magnet: { A: BL, B: RD, N: RD, S: BL } }, pal = (o) => PAL[(o && o.tone) || 'violet'] || PAL.violet;
const solo = (K, L, fn, t0 = 0, g = 0) => stage(K, { g, t0, L }, fn), FACE = `transpose(mat3(modelViewMatrix)/length(modelViewMatrix[0].xyz))`, CY = BL, GD = SPK;
const SPIN = `vec2 rt(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(p.x*c-p.y*s,p.x*s+p.y*c);}`;
// ═════ 진짜 번개: 날카롭게 꺾이고 여러 겹으로 갈라지는 줄기를 미리 만들어 둔다 ═════
// 꺾기: 선분마다 가운데 점을 옆으로 밀어내기를 되풀이
function jag(R, pts, it, amp = 0.2, flat = 1) {
  for (let k = 0; k < it; k++) { const o = [pts[0]]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * amp * 2, t = 0.38 + 0.24 * R(); o.push([a[0] + (b[0] - a[0]) * t + (R() - 0.5) * l, a[1] + (b[1] - a[1]) * t + (R() - 0.5) * l * flat, a[2] + (b[2] - a[2]) * t + (R() - 0.5) * l], b); } pts = o; }
  return pts;
}
// 가지치기: 줄기에서 갈래, 갈래에서 잔가지. 결과 = [{p 점들, w 굵기, u0,u1 진행도, l 단계}]
function fork(R, a, b, { it = 6, amp = 0.2, w = 1, n = 6, lv = 2, spread = 0.9, len = 0.42, flat = 1, u0 = 0, u1 = 1, l = 0, from = 0.12, fix } = {}, out = []) {
  let p = jag(R, Array.isArray(a[0]) ? a : [a, b], it, amp, flat); if (fix) p = p.map(fix); out.push({ p, w, u0, u1, l });
  if (lv > 0) for (let k = 0; k < n; k++) {
    const f = from + (0.94 - from) * ((k + R()) / n), i = Math.min(p.length - 2, Math.max(1, Math.floor(f * (p.length - 1)))), j = Math.min(p.length - 1, i + 4), A = p[i], D = [0, 1, 2].map((q) => p[j][q] - p[Math.max(0, i - 4)][q]), T = [0, 1, 2].map((q) => p[p.length - 1][q] - p[0][q]), L = Math.hypot(...T), dl = Math.hypot(...D) || 1, m = L * len * (0.45 + 0.75 * R()) * (1 - f * 0.45), v = [0, 1, 2].map((q) => D[q] / dl * 0.55 + T[q] / L * 0.75 + (R() - 0.5) * 2 * spread * (q === 1 ? flat : 1)), vl = Math.hypot(...v) || 1, uu = u0 + (u1 - u0) * f;
    fork(R, A, [0, 1, 2].map((q) => A[q] + v[q] / vl * m), { it: Math.max(2, it - 2), amp: amp * 1.1, w: w * (0.36 + 0.2 * R()), n: Math.max(2, Math.round(n * 0.45)), lv: lv - 1, spread, len: 0.5, flat, u0: uu, u1: uu + (u1 - u0) * 0.35, l: l + 1, from: 0.25, fix }, out);
  }
  return out;
}
/* 줄기들을 두 겹(퍼지는 빛 + 또렷한 심)으로 그린다. st = [{p, w, u0, u1, l, v 모양 번호, t 시작 시각, s 난수}]
   life(GLSL): u(진행도), T(시작 뒤 흐른 시간), V(모양 번호), L(단계), S(난수)로 w_(굵기 배율), b_(밝기), h_(흰 정도)를 정한다. w_=0이면 안 보임 */
function volt(K, st, life, { a, glow = 4.2, ga = 0.34, order = 13, hook = 'vec3 H(vec3 p){return p;}', scale = 1 } = {}) {
  const T = K.THREE, thin = (p, m) => { const o = [p[0]]; let k = p[0]; for (let i = 1; i < p.length - 1; i++) if (Math.hypot(p[i][0] - k[0], p[i][1] - k[1], p[i][2] - k[2]) >= m) o.push((k = p[i])); if (o.length > 1 && Math.hypot(...p[p.length - 1].map((v, q) => v - k[q])) < m * 0.6) o.pop(); o.push(p[p.length - 1]); return o; };
  const build = (halo) => {
    const P = [], Q = [], N = [], M = [], V = [], ix = []; let c = 0;
    for (const g of st) { if (halo && g.l > 1) continue; const W = g.w * scale, p = thin(g.p, halo ? Math.max(W * glow * 0.8, 0.12) : W * 1.9), n = p.length, tot = g.p.length; let f0 = 0; const len = [0]; for (let i = 1; i < n; i++) len.push((f0 += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]))); if (f0 < 1e-3) continue;
      for (let i = 0; i < n; i++) { const A = p[i], b = i ? p[i - 1] : A.map((v, k) => 2 * v - p[1][k]), d = i < n - 1 ? p[i + 1] : A.map((v, k) => 2 * v - p[n - 2][k]), f = len[i] / f0, kn = 0.82 + 0.36 * Math.abs(Math.sin(i * 12.9 + W * 91)), w = W * (halo ? 1 : kn) * (g.l || g.tp ? 1 - f * 0.92 : 1) * (g.ends ? Math.min(1, 5 * f + 0.05, 5 * (1 - f) + 0.05) : 1), u = g.u0 + (g.u1 - g.u0) * f; for (const e of [-1, 1]) { P.push(...A); Q.push(...b); N.push(...d); M.push(e, w, u, g.l); V.push(g.v || 0, g.t || 0, g.s ?? 0, f); } if (i < n - 1) ix.push(c, c + 1, c + 2, c + 1, c + 3, c + 2); c += 2; } }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('pB', new T.Float32BufferAttribute(Q, 3)); geo.setAttribute('pN', new T.Float32BufferAttribute(N, 3)); geo.setAttribute('gM', new T.Float32BufferAttribute(M, 4)); geo.setAttribute('gV', new T.Float32BufferAttribute(V, 4)); geo.setIndex(new T.BufferAttribute(new Uint32Array(ix), 1)); return geo;
  };
  const vs = (k) => `attribute vec3 pB,pN;attribute vec4 gM,gV;varying float vY,vB,vH,vL,vU,vF;${hook}void main(){float u=gM.z,L=gM.w,V=gV.x,T=uT-gV.y,S=gV.z,F=gV.w,w_=1.,b_=1.,h_=1.;${life}if(w_<=.001){gl_Position=vec4(2.,2.,2.,1.);return;}vec4 c=modelViewMatrix*vec4(H(position),1.),a=modelViewMatrix*vec4(H(pB),1.),n=modelViewMatrix*vec4(H(pN),1.);vec2 s0=c.xy/-c.z,d1=normalize(s0-a.xy/-a.z+1e-6),d2=normalize(n.xy/-n.z-s0+1e-6),t=normalize(d1+d2+1e-5),m=vec2(-t.y,t.x);float mi=1./max(dot(m,vec2(-d1.y,d1.x)),.62);c.xy+=m*gM.x*gM.y*w_*mi*${k};vY=gM.x;vB=b_;vH=h_;vL=L;vU=u;vF=F;gl_Position=projectionMatrix*c;}`;
  K.add(build(1), K.mat(vs(f3(glow)), `varying float vY,vB,vH,vL,vU,vF;void main(){float y=abs(vY),g=pw(1.-y,2.2);put(c0*.9+c1*(.55+g*.5),g*${f3(ga)}*vB*(vL>.5?.55:1.)*smoothstep(0.,.12,vF)*smoothstep(1.,.86,vF),.2);}`, { a }), null, order - 1);
  K.add(build(0), K.mat(vs('1.'), `varying float vY,vB,vH,vL,vU,vF;void main(){float y=abs(vY),aa=fwidth(vY)*1.2;float co=1.-smoothstep(.36-aa,.36+aa+.10,y),bo=1.-smoothstep(1.-aa*1.5-.12,1.,y);vec3 cl=mix(c0*1.2+c1*.75,c1*1.25+c2*.35,smoothstep(.95,.55,y));cl=mix(cl,mix(c1*1.5+c2*.3,c2*1.1+vec3(1.5),vH),co*(.35+.65*vH));put(cl*(.55+.45*min(vB,1.3)),bo*min(1.,vB*1.15),.95);}`, { a }), null, order);
}
// 하늘 번개의 일생: 가는 길잡이가 내려오고 → 번쩍 → 모양을 바꿔 두 번 더 → 식어 가는 자국
const STRIKE = (Z = 1) => `float x=T/${f3(Z)};if(x<-.06)w_=0.;else if(x<0.){w_=(V<.5&&u<(x+.06)*17.5)?.34:0.;h_=.7;}else if(x<.075){w_=V<.5?1.45-x*3.:0.;b_=1.4;}else if(x<.10){w_=V<.5?.45:0.;b_=.7;h_=.3;}else if(x<.175){w_=(V>.5&&V<1.5)?1.12:0.;b_=1.25;}else if(x<.205){w_=(V>.5&&V<1.5)?.38:0.;b_=.6;h_=.2;}else if(x<.265){w_=V>1.5?.86:0.;b_=1.1;}else{float k=(x-.265)/.27;w_=(V>1.5&&k<1.)?.42*(1.-k)*step(k*.9,hh(floor(u*34.)+S*7.)+.25):0.;b_=1.-k;h_=.35*(1.-k);}`;
// 땅으로 퍼지는 번개 무늬: 가운데에서 밖으로 달려 나가고, 흰빛 → 파랑 → 남색으로 식는다
const CREEP = (L, sp = 9) => `float k=T/${f3(L)};if(T<0.||k>1.||u>T*${f3(sp)}+.02)w_=0.;else{float hd=exp(-max(T*${f3(sp)}-u,0.)*3.),ht=pw(1.-k,1.5);float fl=hh(floor(uT*17.)+S*31.+L*3.);w_=(.45+.75*ht+.5*hd)*(1.-smoothstep(.55,1.,k+S*.12))*(L<.5?1.:(fl>.28||T<.16)?1.:.25);b_=.35+.8*ht+hd*.5;h_=min(1.,ht*ht*1.1+hd*.7+(fl>.9?.5:0.));}`;
const LOOPV = (nv, rate) => `float q_=floor(uT*${f3(rate)}+S*3.),c_=mod(q_*3.+floor(hh(q_)*2.),${f3(nv)});float f_=fract(uT*${f3(rate)}+S*3.);w_=abs(V-c_)<.5?(1.15-.55*f_)*(.65+.6*hh(q_*1.7+S)):0.;b_=1.2-.5*f_;h_=1.-.6*f_;`;
// 땅에 번지는 나뭇가지 모양 번개 줄기
const roots = (K, r, { arms = 7, w = 0.075, n = 5, lv = 2, a0 = 0, a1 = 6.283, y = 0.05, x = 0, z = 0, it = 5, r0 = 0.03, lim } = {}) => { const R = K.rnd, o = [], cl = (p) => { let dx = p[0] - x, dz = p[2] - z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz); if (lim) a = Math.max(-lim, Math.min(lim, a)); d = Math.min(d, r * 0.985); return [x + Math.sin(a) * d, y, z + Math.cos(a) * d]; }; arms = K.n(arms, Math.ceil(arms * 0.6)); for (let i = 0; i < arms; i++) { const full = a1 - a0 > 6, a = a0 + (a1 - a0) * (full ? (i + 0.55 * R()) / arms : arms === 1 ? 0.5 : (i + 0.15 + 0.7 * R()) / arms), d = r * (0.72 + 0.28 * R()), s = Math.sin(a), c = Math.cos(a); for (const g of fork(R, [x + s * r * r0, y, z + c * r * r0], [x + s * d, y, z + c * d], { it: K.low ? it - 1 : it, amp: 0.21, w, n: K.n(n, 3), lv: K.low ? 1 : lv, spread: 0.75, len: 0.55, flat: 0, from: 0.1, fix: lim ? cl : undefined })) o.push({ ...g, tp: 1, s: (i * 0.37 + R() * 0.2) % 1 }); } return o; };
// 몸 주위를 튀는 전기 [반복]: 모양 여러 벌을 번갈아 보여 준다
const bodyArcs = (K, n, { r = 0.55, y0 = 0.15, y1 = 1.75, w = 0.055, rate = 11, order = 12, hook, ex } = {}) => { const R = K.rnd, NV = K.n(7, 4), st = []; for (let v = 0; v < NV; v++) for (let i = 0; i < K.n(Math.ceil(n * 0.55), 2); i++) { const a = R() * 6.283, sw = (0.9 + 1.5 * R()) * (R() < 0.5 ? 1 : -1), a_ = y0 + (y1 - y0) * R(), b_ = y0 + (y1 - y0) * R(), rr = r * (0.88 + 0.3 * R()), p = many(5, (j) => { const f = j / 4; return [Math.cos(a + sw * f) * rr, a_ + (b_ - a_) * f, Math.sin(a + sw * f) * rr]; }); for (const g of fork(R, p, null, { it: 2, amp: 0.24, w, n: 2, lv: 1, spread: 1, len: 0.35 })) st.push({ ...g, v, ends: g.l === 0, s: (i * 0.29) % 1 }); } if (ex) ex(st, NV, R); volt(K, st, LOOPV(NV, rate), { order, hook }); };
// 만화풍 소용돌이 줄기: 흰 가장자리 + 색 몸통 + 짙은 뒷면
const BRUSH = `float n=texture2D(tN,vec2(q.x*1.3-uT*2.2,y*.35+vI*.29)).a,m=texture2D(tN,vec2(q.x*3.1-uT*3.4,q.y*.45+vI*.17)).r;float w=y+(n-.5)*.55+(m-.5)*.25;float bo=1.-smoothstep(.62,.80,w),mi=1.-smoothstep(.34,.50,w),co=1.-smoothstep(.10,.24,w);vec3 cl=mix(mix(c0,d0,step(.5,vB))*1.2,a1*1.05,mi);cl=mix(cl,a2*.95+vec3(.35),co*(1.-q.x*.5));float fade=smoothstep(1.,.55,q.x+(n-.5)*.6);`;
// 유리처럼 깨진 공간 조각
function glass(K, n, { r, L, s = 0.34, y = 0.4, up = 1.6, a = VI, b = CY } = {}) {
  const R = K.rnd; n = K.n(n); const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute([0, 1, 0, -0.9, -0.55, 0, 0.8, -0.75, 0], 3)); g.setAttribute('bc', new K.THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1], 3));
  K.add(g, K.mat(`attribute vec4 iA,iB;attribute vec3 bc;varying vec3 vb,vP;varying float vS,vF;void main(){vb=bc;vS=iB.w;float a=iA.x*6.28318,e=1.-pw(1.-uP,2.6);mat3 R=rotAx(normalize(iB.xyz-.5),iB.w*6.28+uT*(2.+5.*iB.x));vec3 p=R*(position*vec3(1.,.6+.9*iB.y,1.))*${f3(s)}*(.4+1.1*iA.z)*min(1.,uP*12.);vec3 c=vec3(cos(a),0.,sin(a))*${f3(r)}*(.12+iA.y*e);c.y=${f3(y)}+e*${f3(up)}*iA.w-uP*uP*1.6*iB.z;vP=p+c;vF=abs((mat3(modelViewMatrix)*(R*vec3(0.,0.,1.))).z);gl_Position=projectionMatrix*modelViewMatrix*vec4(p+c,1.);}`,
    `varying vec3 vb,vP;varying float vS,vF;void main(){float e=min(vb.x,min(vb.y,vb.z)),ln=1.-smoothstep(.02,.06,e),gl=exp(-e*9.);float n=texture2D(tN,vP.xy*.35+vS).r,m=texture2D(tN,vP.zy*.8+vS*3.).a;float f=1.-smoothstep(.55,1.,uP+vS*.15);vec3 c=vec3(.01,.01,.03)+c1*smoothstep(.45,.8,n)*.6+d1*smoothstep(.6,.8,m)*.35;c+=(d1*1.0+d2*1.2)*ln+c1*gl*.8+vec3(2.)*pw(vF,18.)*.6;put(c,max(.80,ln)*f,.95);}`, { a, b }), { iA: many(n, (i) => [(i + R()) / n, 0.35 + 0.75 * R(), R(), R()]).flat(), iB: many(n * 4, () => R()) }, 11);
}

// ═════ 고철 모형 (지름 약 1) ═════
const shp = (T, p) => { const s = new T.Shape(); p.forEach((v, i) => s[i ? 'lineTo' : 'moveTo'](...v)); s.closePath(); return s; }, ext = (T, s, d, b = 0.025) => new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1, curveSegments: 10 }).translate(0, 0, -d / 2), circ_ = (T, x, y, r) => { const h = new T.Path(); h.absarc(x, y, r, 0, 6.2832, true); return h; };
const S1 = 0xb9bfce, S2 = 0x8b91a3, S3 = 0x5d6274;
const gearGeo = (T) => { const p = []; for (let i = 0; i < 10; i++) for (const [d, r] of [[-0.24, 0.37], [-0.16, 0.5], [0.10, 0.5], [0.18, 0.37]]) { const a = (i + d) / 10 * 6.2832; p.push([Math.cos(a) * r, Math.sin(a) * r]); } const s = shp(T, p); s.holes.push(circ_(T, 0, 0, 0.15)); const h = new T.Shape(); h.absarc(0, 0, 0.235, 0, 6.2832); h.holes.push(circ_(T, 0, 0, 0.15)); return parts(T, [[ext(T, s, 0.12), S1], [ext(T, h, 0.20), S3]]); };
const beamGeo = (T) => { const w = 0.20, h = 0.24, k = 0.045; return parts(T, [[ext(T, shp(T, [[-w, -h], [w, -h], [w, -h + k * 1.6], [k, -h + k * 1.9], [k, h - k * 1.9], [w, h - k * 1.6], [w, h], [-w, h], [-w, h - k * 1.6], [-k, h - k * 1.9], [-k, -h + k * 1.9], [-w, -h + k * 1.6]]), 1.35, 0.012), S2], ...many(6, (i) => [new T.CylinderGeometry(0.03, 0.03, 0.04, 6).translate(i % 2 ? 0.12 : -0.12, h + 0.015, -0.5 + Math.floor(i / 2) * 0.5), S1])]); };
const plateGeo = (T) => { const s = shp(T, [[-0.5, -0.34], [0.32, -0.42], [0.5, -0.12], [0.44, 0.36], [0.05, 0.30], [-0.10, 0.44], [-0.46, 0.30]]); s.holes.push(circ_(T, 0.18, 0.02, 0.09)); const g = ext(T, s, 0.05, 0.02), P = g.getAttribute('position'); for (let i = 0; i < P.count; i++) { const x = P.getX(i); P.setZ(i, P.getZ(i) + x * x * 0.55); } g.computeVertexNormals(); return parts(T, [[g, S1], ...[[-0.36, -0.22], [-0.34, 0.2], [0.34, 0.24], [0.25, -0.30]].map(([x, y]) => [new T.SphereGeometry(0.045, 8, 6).translate(x, y, x * x * 0.55 + 0.045), S3])]); };
const pipeGeo = (T) => parts(T, [[new T.CylinderGeometry(0.13, 0.13, 0.95, 14, 1, true), S2], [new T.CylinderGeometry(0.095, 0.095, 0.95, 14, 1, true).scale(-1, 1, 1), 0x2a2d38], [new T.TorusGeometry(0.15, 0.04, 6, 16).rotateX(1.5708).translate(0, 0.46, 0), S1], [new T.TorusGeometry(0.15, 0.04, 6, 16).rotateX(1.5708).translate(0, -0.46, 0), S1]]);
const nutGeo = (T) => { const s = shp(T, many(6, (i) => [Math.cos(i * 1.0472) * 0.42, Math.sin(i * 1.0472) * 0.42])); s.holes.push(circ_(T, 0, 0, 0.21)); return parts(T, [[ext(T, s, 0.26, 0.04), S1]]); };
const shardGeo = (T) => parts(T, [[ext(T, shp(T, [[-0.16, -0.5], [0.20, -0.30], [0.10, 0.5], [-0.06, 0.12]]), 0.05, 0.03), S2]]);
const SCRAP = [gearGeo, beamGeo, plateGeo, pipeGeo, nutGeo, shardGeo];
// 철제벽에서 뜯어낸 조각, 로켓, 총알
const PIECE = {
  wall: (T) => { const s = shp(T, [[-0.52, -0.48], [0.18, -0.52], [0.30, -0.40], [0.52, -0.46], [0.50, 0.30], [0.36, 0.36], [0.30, 0.52], [-0.34, 0.50], [-0.40, 0.36], [-0.54, 0.34]]), L = [[ext(T, s, 0.34, 0.04), S2]]; for (const z of [-1, 1]) { L.push([rbox(T, 0.62, 0.62, 0.05, 0.02).translate(-0.02, 0, z * 0.215), S3], [rbox(T, 0.82, 0.09, 0.07, 0.02).rotateZ(0.78).translate(-0.02, 0, z * 0.24), S1]); for (const [x, y] of [[-0.42, -0.38], [0.38, -0.36], [0.36, 0.24], [-0.40, 0.22], [-0.02, 0.42], [-0.02, -0.42]]) L.push([new T.SphereGeometry(0.05, 8, 6).scale(1, 1, 0.7).translate(x, y, z * 0.215), S1]); } return parts(T, L); },
  scrap: (T) => { const L = [], add = (g, sc, rx, ry, x, y, z) => { const q = g(T), c = q.getAttribute('gC'), m = q.scale(sc, sc, sc).rotateX(rx).rotateY(ry).translate(x, y, z); L.push([m, c.getX(0) > 0.6 ? S1 : S2]); }; add(gearGeo, 0.95, 0.3, 0.5, 0.05, 0.12, 0.12); add(beamGeo, 0.75, 0.7, -0.6, -0.05, -0.05, -0.05); add(plateGeo, 0.85, 1.2, 0.9, 0.05, -0.25, 0.05); add(pipeGeo, 0.7, 0.4, 1.2, -0.28, 0.15, -0.1); add(nutGeo, 0.5, 0.9, 0.2, 0.36, 0.22, -0.12); return parts(T, L); },
  rocket: (T) => { const L = [[new T.CylinderGeometry(0.17, 0.17, 0.62, 14).rotateX(1.5708), 0xc9cedb], [new T.ConeGeometry(0.17, 0.34, 14).rotateX(1.5708).translate(0, 0, 0.48), 0xb8443c], [new T.CylinderGeometry(0.178, 0.178, 0.08, 14).rotateX(1.5708).translate(0, 0, 0.16), S3], [new T.CylinderGeometry(0.11, 0.15, 0.12, 12).rotateX(-1.5708).translate(0, 0, -0.36), S3]]; for (let i = 0; i < 4; i++) L.push([rbox(T, 0.04, 0.24, 0.26, 0.012).translate(0, 0.23, -0.24).rotateZ(i * 1.5708 + 0.785), 0xb8443c]); return parts(T, L); },
  bullet: (T) => parts(T, [[new T.CylinderGeometry(0.15, 0.15, 0.36, 14).rotateX(1.5708).translate(0, 0, -0.1), 0xc79a4a], [new T.SphereGeometry(0.15, 14, 10).scale(1, 1, 1.7).translate(0, 0, 0.08), S1], [new T.TorusGeometry(0.15, 0.022, 6, 14).translate(0, 0, -0.22), S3]]),
};
// 쇠 질감: 하늘과 땅이 비치는 띠 + 긁힌 자국 + 녹. hot = 자기력으로 달아오르는 정도(식)
const MET = (hot = '0.') => `vec3 nn=normalize(vN);float n=texture2D(tN,vO.xy*.9+vO.z*.6+vA.yz).a,m=texture2D(tN,vec2(vO.x*4.5+vO.z*3.,vO.y*.8)+vA.x).r,rn=texture2D(tN,vO.zy*.7+vO.x*.5+vA.zx).r;float rf=nn.y*.5+.5+nn.x*.18+(n-.5)*.16+(m-.5)*.10;float s=.10+smoothstep(.30,.40,rf)*.32+smoothstep(.58,.66,rf)*.62-smoothstep(.74,.84,rf)*.38+smoothstep(.90,.97,rf)*.5;b*=mix(vec3(.13,.14,.19),vec3(1.42,1.42,1.40),s);float ru=smoothstep(.55,.70,rn*.75+n*.35);b=mix(b,vec3(.30,.115,.045)*(.5+.9*n)*(.5+s),ru*.6);float rm=pw(1.-max(dot(nn,normalize(vV)),0.),3.);float hh_=${hot};b+=c1*rm*.07+(c1*.9+c2*.35)*hh_*(smoothstep(.63,.70,n)*.16+rm*.22);`;
const metal = (K, geo, iA, vs, { hot = '0.', order = 6, a } = {}) => toy(K, geo, iA ? { iA } : null, vs, { gl: 60, sp: 1.1, glow: 0, order, fs: MET(hot), a });
// 고철 여러 종류를 섞어 뿌린다. body 안에서 A = (번호/n, 난수, 난수, 난수)
const scraps = (K, n, body, o = {}) => { const S = K.low ? SCRAP.filter((_, i) => i !== 3) : SCRAP, R = K.rnd, per = Math.ceil(K.n(n, Math.ceil(n * 0.6)) / S.length), N = per * S.length; S.forEach((g, k) => metal(K, g(K.THREE), many(per, (i) => [(i * S.length + k) / N, R(), R(), R()]).flat(), body, o)); };
// 막대자석 둘레의 자기력선: 빨강(N) → 파랑(S). 점선이 흐른다
const dipole = (K, p, { r, y = 1, n = 7, w = 0.06, sp = 1.5, fade = '1.', grow = '1.', ax = [0, 1, 0], order = 9 } = {}) => { const v = K.THREE ? new K.THREE.Vector3(...ax).normalize() : null, u = Math.abs(v.y) > 0.9 ? new K.THREE.Vector3(1, 0, 0) : new K.THREE.Vector3(0, 1, 0), a = u.clone().cross(v).normalize(), b = v.clone().cross(a), q = (x) => `vec3(${[x.x, x.y, x.z].map(f3).join(',')})`; return ribbon(K, many(K.n(n, Math.ceil(n * 0.6)), (i) => [i, i / K.n(n, Math.ceil(n * 0.6)), 0.55 + 0.45 * ((i * 0.618) % 1), 0]).flat(), K.n(30, 18), `vec3 P(float u,vec4 A,float st){float th=.22+u*2.70,s=sin(th),R_=${f3(r)}*A.z*s*s*(${grow}),f=A.y*6.28318+uT*${f3(sp * 0.5)};return vec3(0.,${f3(y)},0.)+${q(v)}*cos(th)*R_*.92+(${q(a)}*cos(f)+${q(b)}*sin(f))*s*R_;}`, `${f3(w)}*(.55+.45*sin(3.14159*u))*(${fade})`, { a: p.N, b: p.S, frag: `float f=fract(q.x*5.-uT*${f3(sp)}+vI*.37);float ds=smoothstep(0.,.12,f)*smoothstep(.78,.55,f);float k=smoothstep(.42,.58,q.x);vec3 x1=mix(c1,d1,k),x2=mix(c2,d2,k);float c=1.-smoothstep(.10,.42,y),e=1.-smoothstep(.45,1.,y);put(mix(mix(c0,d0,k)*1.2+x1*.7,x2+vec3(.3),c*ds),e*(.35+.65*ds),.75);`, order }); };
// 두 극이 맞물려 도는 바닥 소용돌이
const polarFloor = (K, p, r, { gone = '0.', grow = '1.', order = 2, bg = 0.6 } = {}) => floor(K, r, r, `float g=${grow};if(r>g)discard;float n=texture2D(tN,q*.6+uT*.04).r,m=texture2D(tN,q*1.7).a;float tw=uT*.35;vec2 e=vec2(cos(tw),sin(tw))*.46;vec2 d1_=q-e,d2_=q+e;float ph=atan(d1_.y,d1_.x)-atan(d2_.y,d2_.x);float a1_=atan(d1_.y,d1_.x)+atan(d2_.y,d2_.x);float ln=abs(fract(ph*${f3(Math.round((2.2 + r * 0.45) * 6.28318) / 6.28318)}+(n-.5)*.35)-.5)*2.;float dash=smoothstep(.30,.62,texture2D(tN,vec2(ph*1.59155,log(length(d1_)/max(length(d2_),.02)+.02)*.55-uT*.45)).a);float l=(1.-smoothstep(.0,.30,ln))*(.25+.95*dash);float k=smoothstep(-.12,.12,length(d1_)-length(d2_));vec3 x1=mix(c1,d1,k),x2=mix(c2,d2,k);float po=exp(-pw(min(length(d1_),length(d2_))*5.5,2.));float w=.955+(m-.5)*.03;float rg=1.-smoothstep(.008,.026,abs(r-w));float ti=(1.-smoothstep(.0,.35,abs(fract(a*7.64)-.5)*2.-.1))*step(.86,r)*step(r,.93);col=vec3(.013,.011,.026)*(1.+n*1.6)+x1*.10*(1.-r)+(x1*.95+x2*.35*dash)*l*smoothstep(1.,.75,r)+(x1*.9+x2*.3)*po*.55+(x1+x2*.35)*rg+x1*ti*.7;al=max(${f3(bg)}*1.15*(1.-smoothstep(.93,1.,r)),max(max(l*.9*smoothstep(1.,.8,r),po*.9),max(rg,ti*.8)))*(1.-(${gone}));oc=.93;`, { order, a: p.N, b: p.S });
// 쇠가 부딪치는 불꽃
const sparks = (K, n, r, { y = 0.6, L = 0.6, v = 1, t0 = 0 } = {}) => { const R = K.rnd; bills(K, many(K.n(n, Math.ceil(n / 2)), () => ({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.4 + 0.9 * R()) * v, r * 0.5 * (R() - 0.1) * v + 0.2), s: 0.028 + 0.022 * R(), t: t0, l: L * (0.45 + 0.55 * R()), b: R() < 0.3 })), { g: 8, a: SPK, b: SPK }); };
// 터져 나가는 고철 (튀어 올랐다 떨어져 구른다)
const flingScrap = (K, n, r, { s = 0.34, y = 0.6, up = 5, hot = `pw(1.-uP,3.)*1.4` } = {}) => scraps(K, n, `float a=A.x*6.28318*3.+A.y*2.,v=.35+.75*A.z,q_=min(t/(.55+.35*A.w),1.),e=1.-pw(1.-q_,1.8);float vy=${f3(up)}*(.45+.75*A.w),yy=${f3(y)}+vy*t-.5*15.*t*t;float fl=.09*${f3(s / 0.34)};float tb=(vy+sqrt(vy*vy+30.*${f3(y)}))/15.;if(t>tb){float t2=t-tb;yy=max(vy*.28*t2-7.5*t2*t2,0.);}c=vec3(sin(a)*${f3(r)}*v*e,max(yy,0.)+fl,cos(a)*${f3(r)}*v*e);s=${f3(s)}*(.55+.8*A.y)*(1.-smoothstep(.82,1.,k));float sp=min(t,tb+.15);R=rotAx(normalize(A.yzw-.45),sp*(7.+9.*A.y)+A.x*20.);`, { hot });
// 땅이 갈라진 자국
const crater = (K, p, r, L) => { solo(K, L, () => floor(K, r * 1.05, r * 1.05, `float n=texture2D(tN,q*.55+.2).r,m=texture2D(tN,q*1.5).a;float s1=6.28318/11.,i1=floor(a/s1+.5),e1=abs(a-i1*s1+(n-.5)*.5*r+(m-.5)*.25)*r;float ck=(1.-smoothstep(.030*(1.-r)+.005,.030*(1.-r)+.022,e1))*step(r,.60+.36*hh(i1+3.));float s2=6.28318/27.,i2=floor(a/s2+.5),e2=abs(a-i2*s2+(m-.5)*.3)*r;ck=max(ck,(1.-smoothstep(.004,.015,e2))*step(.3,r)*step(r,.4+.5*hh(i2)));float rg=(1.-smoothstep(.0,.05,abs(r-.34-(n-.5)*.18)));ck=max(ck,rg*.7);float ht=pw(1.-uP,1.8);float dk=1.-smoothstep(.45,.98,r+(n-.5)*.55);col=mix(vec3(.014,.012,.020)*(1.+m),c1*(.15+1.2*ht)+c2*ht*.9,ck);al=max(dk*.85,ck)*(1.-smoothstep(.62,1.,uP+(m-.5)*.22));oc=.95;`, { order: 1, a: p.A })); };

// 전자기파 한 겹: 앞으로 휜 두꺼운 띠. span 벌어진 각, h 높이
const waveBand = (K, { r, z = 0, h = 0.4, y = 1, span = 1.1, a, b, k = '1.', al = '1.', order = 10, sq = 0 }) => K.add(grid(K.THREE, K.n(34, 20), K.n(8, 5)), K.mat(`varying vec2 q;void main(){q=vec2(position.x*2.-1.,position.y*2.-1.);float a=q.x*${f3(span)},R_=${f3(r)}*(${k});float bz=1.-q.y*q.y;float ht=${f3(h)}*(1.-.55*q.x*q.x)*(.8+.2*(${k}));vec3 p=vec3(sin(a)*R_*(1.+.05*bz),${f3(y)}+q.y*ht,${f3(z)}+(cos(a)-1.)*R_*1.15+bz*.16);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  `varying vec2 q;void main(){float x=abs(q.x),n=texture2D(tN,vec2(q.x*1.6+uT*1.5,q.y*.5-uT*3.)).a,m=texture2D(tN,vec2(q.x*3.-uT*2.,q.y*.9+uT)).r;float w=abs(q.y)+(n-.5)*.5*(.4+x);float bo=1.-smoothstep(.72,.90,w),co=1.-smoothstep(.12,.30,w);float ln=.5+.5*sin(q.y*22.+sin(q.x*9.-uT*30.)*1.6);float ed=1.-smoothstep(.72,1.,x+(m-.5)*.25);vec3 c=mix(c0*1.3,c1*1.1,smoothstep(.75,.45,w));c+=c2*ln*.35*bo;c=mix(c,c2*1.05+vec3(.45),co);c+=d1*smoothstep(.55,.95,x)*.8;put(c,bo*ed*(.78+.22*max(co,ln))*(${al}),.9);}`, { a, b }), null, order);
// 고철 공. grow = 모인 정도(식), roll = 구른 각도(식), y = 중심 높이(식)
function ball(K, p, { R: rr, n = 60, roll = '0.', y = '0.', from = 0, hot = '.35' } = {}) {
  const pos = `float th=acos(clamp(1.-2.*fract(A.x+.013),-1.,1.)),ph=A.x*${f3(n * 2.39996)};vec3 dr=vec3(sin(th)*cos(ph),cos(th),sin(th)*sin(ph));mat3 Q=rotAx(vec3(1.,0.,0.),${roll})*rotAx(vec3(0.,1.,0.),.4);vec3 bp=Q*(dr*${f3(rr)}*(.66+.24*A.y))+vec3(0.,${y},0.);mat3 bR=Q*rotAx(normalize(A.yzw-.45),A.x*31.);float bs=${f3(rr * 0.62)}*(.75+.55*A.w);`;
  scraps(K, n, from ? `${pos}float x=clamp(t*1.45-A.w*.55-.05,0.,1.),e=x*x*(3.-2.*x);float a0=A.y*6.28318+A.x*9.,d0=${f3(from)}*(.65+.45*A.z);float sw=e*3.2;vec3 g0=vec3(sin(a0+sw)*d0*(1.-e*.8),.12+2.2*sin(3.14159*min(e*1.1,1.))*(.4+A.z)+e*(${y})*.9,cos(a0+sw)*d0*(1.-e*.8));float e2=smoothstep(.55,1.,e);c=mix(g0,bp,e2);float sh=smoothstep(0.,.10,t);s=mix(.30*(.7+.6*A.w),bs,e2)*sh;c.y+=.03*sin(t*60.+A.x*40.)*(1.-e2);R=bR*rotAx(vec3(.6,.7,.3),(1.-e2)*(3.+t*7.));` : `${pos}c=bp;s=bs;R=bR;`, { hot });
  // 속에 든 자석 핵: 반은 빨강, 반은 파랑
  K.add(new K.THREE.IcosahedronGeometry(1, K.low ? 3 : 5), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;mat3 Q=rotAx(vec3(1.,0.,0.),${roll});float g=${from ? `smoothstep(.15,.95,uT)` : '1.'};vec4 m=modelViewMatrix*vec4(Q*position*${f3(rr * 0.74)}*g+vec3(0.,${y},0.),1.);vN=normalMatrix*(Q*position);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){float n=texture2D(tN,vO.xy*.7+vO.z*.5+uT*.1).r,m=texture2D(tN,vO.zy*1.5+vO.x-uT*.2).a;float k=smoothstep(-.03,.03,vO.x);float v=1.-smoothstep(0.,.09,abs(m-.5+(n-.5)*.4));float f=max(dot(normalize(vN),normalize(vV)),0.);vec3 x1=mix(d1,c1,k),x2=mix(d2,c2,k);vec3 c=vec3(.012,.010,.03)+x1*(.45+.5*n)*(.4+.6*f)+(x1+x2*.9)*v;gl_FragColor=vec4(tm(c),1.);}`, { solid: true, a: p.N, b: p.S, side: K.THREE.FrontSide }), null, 5);
}
const held = (K, kind, vs, o) => { if (PIECE[kind]) metal(K, PIECE[kind](K.THREE), null, vs, o); };
const smokeRing = (K, n, r, L, { t0 = 0, y = 0.12, s = 1 } = {}) => { const R = K.rnd; bills(K, many(K.n(n, Math.ceil(n / 2)), (i) => ({ k: 'smoke', p: pol(i / n * 6.283, r * 0.35, y), d: pol(i / n * 6.283 + R() * 0.4, r * (0.5 + 0.4 * R()), 0.3 * R()), s: [0.22 * s, 0.6 * s], t: t0, l: L * (0.7 + 0.3 * R()) })), { g: 0, smoke: [0.36, 0.31, 0.30] }); };

export const EFFECTS = {
  // ═════ 평타 1단계: 전자기파 ═════
  mgn_cast: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { life: 0.42, seed: 5 }, p.A, p.B), R = K.rnd;
    solo(K, 0.42, () => {
      waveBand(K, { r: 0.95, z: 0.95, h: 0.50, span: 1.25, a: p.A, b: p.N, k: `.3+.9*ez(uP*2.)`, al: `pw(1.-uP,1.4)` });
      ribbon(K, many(K.n(8, 5), (i) => [i, i / 8, R(), i % 2]).flat(), 12, `vec3 P(float u,vec4 A,float st){float x=clamp(uP*1.6-u*.45,0.,1.),a=A.y*6.283+x*4.,d=.75*(1.-x)+.10;return vec3(cos(a)*d,1.05+sin(a)*d,.45+.45*x);}`, `.10*sin(3.14159*u)*(1.-smoothstep(.55,1.,uP))`, { a: p.N, b: p.S, frag: BRUSH + `put(cl,bo*.95,.9);` });
      bills(K, [{ k: 'star', p: [0, 1.05, 0.7], s: [0.3, 1.0], l: 0.14 }, ...many(K.n(12, 6), () => ({ k: 'spark', p: [0, 1.05, 0.6], d: [(R() - 0.5) * 1.3, 0.6 * (R() - 0.3), 0.4 + 0.7 * R()], s: 0.034, l: 0.24, b: R() < 0.5 }))], { g: 2 });
    });
    return fin(K);
  },
  // [반복] 날아가는 전자기파. +Z = 방향. 위치는 게임이 움직임
  mgn_wave: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { r: 1, seed: 7 }, p.A, p.B), S = K.o.r, R = K.rnd;
    solo(K, 1, () => {
      const IN = `min(1.,.35+uT*7.)`;
      waveBand(K, { r: 0.98 * S, z: 0.35, h: 0.46 * S, span: 1.12, a: p.A, b: p.N, k: IN, order: 12 });
      waveBand(K, { r: 0.76 * S, z: -0.10, h: 0.36 * S, span: 1.05, a: p.N, b: p.A, k: IN, al: '.85', order: 11 });
      waveBand(K, { r: 0.56 * S, z: -0.48, h: 0.28 * S, span: 1.0, a: p.S, b: p.A, k: IN, al: '.75', order: 10 });
      { const st = [], NV = K.n(7, 4); for (let v = 0; v < NV; v++) for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.55 * S; for (const g of fork(R, [x, 1 + 0.2 * (R() - 0.5), 0.3 - Math.abs(i - 1) * 0.3], [x * 0.5 + (R() - 0.5) * 0.3, 1 + 0.4 * (R() - 0.5), -1.2 * S], { it: 4, amp: 0.22, w: 0.045, n: 3, lv: 1 })) st.push({ ...g, tp: 1, v, s: i * 0.31 }); } volt(K, st, LOOPV(NV, 14), { order: 13, a: p.A }); }
      floor(K, 0.9 * S, 0.8 * S, `float n=texture2D(tN,q+uT).a;float w=.5+.5*sin(r*26.-uT*40.);col=mix(vec3(.01,.008,.03),c1*.9,exp(-r*2.)*(.5+.5*w));al=(1.-smoothstep(.2,1.,r+(n-.5)*.3))*.6;oc=.7;`);
      // 끌려오는 쇳가루
      metal(K, shardGeo(THREE), many(K.n(12, 6), (i) => [i / 12, R(), R(), R()]).flat(), `float f=fract(t*(1.3+A.y)+A.x*1.7);c=vec3((A.z-.5)*1.7*(1.-f*.5),.15+.9*f+.3*A.w,.2-1.5*f);s=.15*(.5+A.w)*sin(3.14159*f);R=rotAx(normalize(A.yzw-.4),t*12.+A.x*9.);`, { hot: '.5' });
    });
    return fin(K, [], true);
  },
  // 금속이 아닌 적이 맞았을 때 (700)
  mgn_hit: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { r: 1, life: 0.55, seed: 11 }, p.A, p.B), r = K.o.r, R = K.rnd;
    solo(K, 0.55, () => {
      for (const [a, sg] of [[p.N, -1], [p.S, 1]]) ribbon(K, many(K.n(5, 3), (i) => [i, i / 5, R(), 0]).flat(), 14, `vec3 P(float u,vec4 A,float st){float x=ez(uP*2.4),a=(A.y-.5)*2.2+${sg > 0 ? '0.' : '3.14159'},v=u*2.-1.;float d=${f3(r)}*(1.15-.75*x)*(1.+.12*A.z);return vec3(cos(a+v*.55)*d,1.+sin(a+v*.55)*d*.95,-.3+A.z*.25);}`, `${f3(0.14 * r)}*sin(3.14159*u)*(1.-smoothstep(.45,1.,uP))`, { a, frag: BRUSH + `put(cl,bo*.95,.9);`, order: 13 });
      { const st = []; for (let v = 0; v < 2; v++) for (let i = 0; i < K.n(8, 5); i++) { const a = (i + R()) / 8 * 6.283, d = r * (0.5 + 0.5 * R()); for (const g of fork(R, [0, 1, 0], [Math.cos(a) * d, 1 + Math.sin(a) * d * 0.8, -0.2], { it: 4, amp: 0.2, w: 0.06, n: 3, lv: 1 })) st.push({ ...g, v, tp: 1, s: R() }); } volt(K, st, `float x=T/.40;if(T<0.||x>1.)w_=0.;else{w_=(u<T*20.&&u>x*1.6-.8)?(1.3-x)*(V<.5?step(x,.4):step(.3,x)):0.;b_=1.3-x*.6;h_=1.-x*.8;}`, { order: 14, a: p.A }); }
      bills(K, [{ k: 'star', p: [0, 1, -0.2], s: [0.3, 1.0 * r], l: 0.14 }, ...many(K.n(18, 9), () => ({ k: 'spark', p: [0, 1, 0], d: pol(R() * 6.283, r * (0.4 + 0.7 * R()), 0.9 * (R() - 0.2)), s: 0.036, l: 0.26 + 0.2 * R(), b: R() < 0.5 }))], { g: 4 }); ring(K, r, { life: 0.36, h: 0.25, w: 0.5, seg: 40 });
    });
    return fin(K);
  },
  // ═════ 금속을 붙잡는 순간 (철제벽, 금속 적, 로켓·총알) y = 높이 ═════
  mgn_grab: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { r: 1.15, y: 0.9, life: 0.75, seed: 13 }, p.A, p.B), { r, y } = K.o, R = K.rnd;
    solo(K, 0.75, () => {
      polarFloor(K, p, r * 1.15, { grow: `ez(uP*3.)`, gone: `smoothstep(.55,1.,uP)` });
      ribbon(K, many(K.n(12, 7), (i) => [i, i / 12, R(), i % 2]).flat(), 16, `vec3 P(float u,vec4 A,float st){float x=clamp(uP*1.5-u*.42,0.,1.),a=A.y*6.283+x*4.6,d=${f3(r * 1.5)}*(1.-x)*(.7+.4*A.z)+${f3(r * 0.42)};return vec3(sin(a)*d,mix(.15+1.3*A.z,${f3(y)},x)+.25*sin(a*2.)*(1.-x),cos(a)*d);}`, `.15*sin(3.14159*u)*(.5+.7*A.z)*(1.-smoothstep(.65,1.,uP))`, { a: p.N, b: p.S, frag: BRUSH + `put(cl,bo*.95,.9);`, order: 11 });
      dipole(K, p, { r: r * 1.5, y, n: 8, w: 0.085, sp: 4, grow: `1.35-.55*ez(uP*2.)`, fade: `sin(3.14159*pw(uP,.6))` });
      ring(K, r * 1.4, { life: 0.45, h: 0.45, w: 0.7, seg: 48 }); bills(K, [{ k: 'star', p: [0, y, -0.2], s: [0.5, 1.7 * r], l: 0.17 }], {});
      scraps(K, 18, `float a=A.x*18.85,e=ez(k*1.5);c=vec3(sin(a+e*2.)*${f3(r)}*(.5+.6*A.z),.05+e*(.5+1.3*A.y),cos(a+e*2.)*${f3(r)}*(.5+.6*A.z));s=.17*(.5+A.w)*(1.-smoothstep(.7,1.,k));R=rotAx(normalize(A.yzw-.4),t*9.+A.x*9.);`, { hot: '.6' });
      smokeRing(K, 10, r, 0.7); sparks(K, 26, r, { y: y * 0.7, L: 0.5 });
    });
    return fin(K, [{ t: 0.1, kind: 'grab' }]);
  },
  // [반복] 둥둥 떠 있는 금속. kind: 'wall' | 'scrap' | 'rocket' | 'bullet' | 'none'(적을 띄웠을 때, 모형 없음)
  mgn_hold: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { kind: 'wall', size: 1, y: 1.7, seed: 17 }, p.A, p.B), { kind, size: z, y } = K.o, R = K.rnd, sm = kind === 'bullet' || kind === 'rocket', zz = z * (sm ? 0.75 : 1);
    solo(K, 1, () => {
      held(K, kind, `float g=1.-pw(1.-min(t*3.,1.),3.);s=${f3(z * (sm ? 1.35 : 1.18))};c=vec3(.04*sin(t*2.1),mix(${f3(y * 0.5)},${f3(y)},g)+.09*sin(t*2.7),0.);R=rotAx(vec3(0.,1.,0.),t*1.1)*rotAx(normalize(vec3(1.,.2,.4)),.35*sin(t*1.7)+.25);`, { hot: `.45+.25*sin(uT*7.)` });
      dipole(K, p, { r: 1.45 * zz, y, n: 8, w: 0.07, sp: 1.6, ax: [0.25, 1, 0.1], fade: `min(1.,uT*4.)` });
      bodyArcs(K, 6, { r: 0.75 * zz, y0: y - 0.5 * zz, y1: y + 0.5 * zz, w: 0.045, rate: 9 });
      scraps(K, 14, `float a=A.x*18.85+t*(1.1+A.y*1.2)*(A.z>.5?1.:-1.),d=${f3(zz)}*(.95+.45*A.w);c=vec3(sin(a)*d,${f3(y)}+(A.y-.5)*1.1*${f3(zz)}+.08*sin(t*3.+A.x*20.),cos(a)*d*.9);s=.17*(.5+A.w)*min(1.,t*4.);R=rotAx(normalize(A.yzw-.4),t*(1.5+3.*A.y)+A.x*9.);`, { hot: '.4' });
      polarFloor(K, p, 0.95 * zz, { grow: `min(1.,uT*4.)`, bg: 0.5 });
      ribbon(K, many(K.n(4, 3), (i) => [i, i / 4, R(), i % 2]).flat(), 16, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+uT*2.4+u*2.2,h=u;return vec3(sin(a)*${f3(0.55 * zz)}*(1.-.35*h),.08+h*${f3(Math.max(0.3, y - 0.55 * zz))},cos(a)*${f3(0.55 * zz)}*(1.-.35*h));}`, `.075*sin(3.14159*u)`, { a: p.N, b: p.S, frag: BRUSH + `put(cl,bo*.85,.75);`, order: 8 });
    });
    return fin(K, [], true);
  },
  // [반복] 손과 떠 있는 금속을 잇는 자기력 줄. 손 위치(원점)에서 +Z로 len, 끝 높이 y1
  mgn_tether: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { len: 3, y0: 1.1, y1: 1.7, seed: 19 }, p.A, p.B), { len, y0, y1 } = K.o, R = K.rnd;
    solo(K, 1, () => {
      ribbon(K, many(K.n(4, 3), (i) => [i, i / 4, R(), i % 2]).flat(), K.n(34, 20), `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+u*9.-uT*7.,w=(.10+.22*sin(3.14159*u))*min(1.,uT*6.);return vec3(cos(a)*w,mix(${f3(y0)},${f3(y1)},u)+sin(a)*w+.25*sin(3.14159*u),mix(.45,${f3(len - 0.45)},u*min(1.,uT*9.)));}`, `.062*(.5+.5*sin(3.14159*u))`, { a: p.N, b: p.S, frag: BRUSH.replace('float fade=smoothstep(1.,.55,q.x+(n-.5)*.6);', '') + `float f=fract(q.x*3.+uT*2.6+vI*.3);put(cl+a2*smoothstep(.8,1.,f)*.6,bo*(.6+.4*smoothstep(.2,1.,f)),.8);`, order: 10 });
      { const st = [], NV = K.n(7, 4); for (let v = 0; v < NV; v++) for (const g of fork(R, many(5, (j) => { const f = j / 4; return [0, y0 + (y1 - y0) * f + 0.25 * Math.sin(3.14 * f), 0.45 + (len - 0.9) * f]; }), null, { it: 3, amp: 0.16, w: 0.045, n: 4, lv: 1, len: 0.2 })) st.push({ ...g, v, ends: g.l === 0, s: 0.2 }); volt(K, st, LOOPV(NV, 13), { order: 11, a: p.A }); }
      bills(K, [{ k: 'glow', p: [0, y0, 0.45], s: [0.35, 0.5], t: 0, l: 0.5 }, { k: 'glow', p: [0, y0, 0.45], s: [0.35, 0.5], t: 0.25, l: 0.5 }], { loop: 1 });
    });
    return fin(K, [], true);
  },
  // ═════ 평타 2단계: 투척 ═════
  mgn_throw: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { y: 1.5, life: 0.5, seed: 23 }, p.A, p.B), R = K.rnd, y = K.o.y;
    solo(K, 0.5, () => {
      waveBand(K, { r: 1.25, z: 0.6, y, h: 0.7, span: 1.35, a: p.N, b: p.A, k: `.35+.9*ez(uP*2.)`, al: `pw(1.-uP,1.5)` }); waveBand(K, { r: 0.95, z: 0.1, y, h: 0.55, span: 1.3, a: p.S, b: p.A, k: `.35+.9*ez(uP*1.7)`, al: `pw(1.-uP,1.3)`, order: 9 });
      bills(K, [{ k: 'star', p: [0, y, 0.2], s: [0.6, 1.8], l: 0.17 }], {}); ring(K, 1.1, { life: 0.28, h: 0.35, w: 0.45, seg: 48 }); sparks(K, 22, 1.2, { y, L: 0.45 }); smokeRing(K, 8, 0.9, 0.5);
    });
    return fin(K);
  },
  // [반복] 던져져 날아가는 금속
  mgn_fly: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { kind: 'wall', size: 1, y: 1.1, seed: 29 }, p.A, p.B), { kind, size: z, y } = K.o, R = K.rnd, sm = kind === 'bullet' || kind === 'rocket', zz = z * (sm ? 0.7 : 1);
    solo(K, 1, () => {
      held(K, kind, sm ? `s=${f3(z * 1.35)};c=vec3(0.,${f3(y)},0.);R=rotAx(vec3(0.,0.,1.),t*16.);` : `s=${f3(z * 1.2)};c=vec3(0.,${f3(y)},0.);R=rotAx(normalize(vec3(1.,.25,.15)),t*15.);`, { hot: '.9' });
      ribbon(K, many(K.n(8, 5), (i) => [i, i / 8, R(), i % 2]).flat(), K.n(22, 13), `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+u*3.2-uT*10.,w=${f3(0.52 * zz)}*(1.-u*.55)*(.75+.4*A.z);return vec3(cos(a)*w,${f3(y)}+sin(a)*w,.25-u*(1.9+1.1*A.z)*${f3(zz)}*min(1.,uT*6.+.2));}`, `${f3(0.17 * zz)}*(1.-u)*(.5+.7*A.z)`, { a: p.N, b: p.S, frag: BRUSH + `put(cl,bo*fade,.9);`, order: 9 });
      waveBand(K, { r: 0.85 * zz, z: 0.75 * zz, y, h: 0.6 * zz, span: 1.2, a: p.A, b: p.N, al: '.65', order: 11 });
      scraps(K, 12, `float f=fract(t*(1.6+A.y)+A.x*3.);c=vec3((A.z-.5)*1.1*${f3(zz)}*(1.+f*.5),${f3(y)}+(A.w-.5)*.9*${f3(zz)}-f*f*.5,-.2-f*2.*${f3(zz)});s=.15*(.5+A.w)*(1.-f)*step(.02,f);R=rotAx(normalize(A.yzw-.4),t*14.+A.x*9.);`, { hot: '.7' });
      bills(K, [...many(K.n(18, 9), () => ({ k: 'smoke', p: [(R() - 0.5) * 0.5 * zz, y, -0.5 * zz], d: [(R() - 0.5) * 0.6, 0.2 * R(), -1.8 - R()], s: [0.2 * zz, 0.55 * zz], t: R(), l: 0.45 }))], { loop: 1, g: 0, smoke: [0.20, 0.17, 0.26] }); bills(K, many(K.n(14, 7), () => ({ k: 'spark', p: [(R() - 0.5) * 0.5, y, 0], d: [(R() - 0.5) * 0.9, 0.5 * R(), -1.6 * R() - 0.5], s: 0.034, t: R(), l: 0.32, b: R() < 0.4 })), { loop: 1, g: 4, a: SPK, b: SPK });
      floor(K, 0.75 * zz, 0.95 * zz, `col=mix(vec3(.01,.008,.02),c1*.5,exp(-r*3.));al=(1.-smoothstep(.2,1.,r))*.6;oc=.8;`);
    });
    return fin(K, [], true);
  },
  // 던진 금속이 부딪치는 순간. r = 피해 범위
  mgn_crash: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { r: 1.7, life: 1.3, seed: 31 }, p.A, p.B), { r, life: L } = K.o;
    crash(K, p, r, L, 1); return fin(K, [{ t: 0, kind: 'damage', r }]);
  },
  // ═════ 1스타파워 [반복]: 느려진 적. 발에 쇳조각이 들러붙는다 ═════
  mgn_slow: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { seed: 67 }, p.A, p.B), R = K.rnd;
    solo(K, 1, () => {
      polarFloor(K, p, 0.95, { grow: `min(1.,uT*5.)`, bg: 0.62 });
      scraps(K, 22, `float a=A.x*18.85+A.y,g=1.-pw(1.-clamp(t*3.5-A.w,0.,1.),3.);float d=mix(1.4,.44+.24*A.z,g);c=vec3(sin(a)*d,.10+.38*A.w*A.w+.015*sin(t*23.+A.x*50.),cos(a)*d);s=.38*(.6+.6*A.y)*min(1.,t*6.);R=rotAx(normalize(A.yzw-.45),A.x*31.+(1.-g)*8.+.06*sin(t*19.+A.x*30.));`, { hot: `.45+.35*sin(uT*6.+vA.x*20.)` });
      // 아래로 끌어당기는 힘
      ribbon(K, many(K.n(7, 4), (i) => [i, i / 7, R(), i % 2]).flat(), 10, `vec3 P(float u,vec4 A,float st){float f=fract(uT*(.9+.4*A.z)+A.x*.37),a=A.y*6.283,h=1.55*(1.-f)-u*.45;return vec3(sin(a+f)*(.52+.12*f),max(h,.05),cos(a+f)*(.52+.12*f));}`, `.10*sin(3.14159*u)*sin(3.14159*fract(uT*(.9+.4*A.z)+A.x*.37))`, { a: p.N, b: p.S, frag: BRUSH + `put(cl,bo*.95,.85);`, order: 10 });
      dipole(K, p, { r: 0.95, y: 0.25, n: 7, w: 0.05, sp: 1.2, fade: `min(1.,uT*4.)` });
    });
    return fin(K, [], true);
  },
  // ═════ 2스타파워: 압착. 자기력이 적의 갑옷과 몸을 사방에서 짓눌러 우그러뜨린다 (쇠를 새로 불러오지 않음) ═════
  // 적 모델은 crumpleModel(THREE, 모델)로 실제로 찌그러뜨린다. 매 프레임 crumple.set(fx.crush(t))
  mgn_squash: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { r: 1.5, life: 1.35, seed: 71 }, p.A, p.B), R = K.rnd, r = K.o.r, HT = [0.28, 0.54, 0.80], L = K.o.life;
    solo(K, L, () => {
      polarFloor(K, p, r * 1.1, { grow: `ez(uP*5.)`, gone: `smoothstep(.75,1.,uP)`, bg: 0.66 });
      // 몸을 옥죄는 자기력 고리: 세 번에 걸쳐 조여든다
      const SQ = `(uT<${HT[0]}?mix(1.,.62,pw(uT/${HT[0]},3.)):uT<${HT[1]}?mix(.74,.46,pw((uT-${HT[0]})/.26,3.)):uT<${HT[2]}?mix(.56,.34,pw((uT-${HT[1]})/.26,3.)):.34+.9*pw((uT-${HT[2]})/.55,1.5))`;
      HT.forEach((h, w) => { const t0 = w ? HT[w - 1] + 0.06 : 0, d = h - t0; stage(K, { t0, L: d + 0.05 }, () => ribbon(K, many(4, (i) => [i, i / 3, R(), (i + w) % 2]).flat(), K.n(46, 26), `vec3 P(float u,vec4 A,float st){float x=clamp(uT/${f3(d)},0.,1.);float a=u*6.28318+uT*(A.w>.5?8.:-8.)+A.x,g=mix(1.25,.30,pw(x,2.6));float d=${f3(r * [0.98, 0.8, 0.7][w])}*g*(1.+.05*sin(a*4.+uT*30.));return vec3(sin(a)*d,mix(.25+A.y*1.5,.55+A.y*.9,x*x)+.14*sin(a*2.+A.x)*g,cos(a)*d);}`, `.075*(.7+.5*A.z)*min(1.,uT*14.)`, { a: p.N, b: p.S, frag: `float c=1.-smoothstep(.12,.42,y),e=1.-smoothstep(.55,.95,y);put(mix(mix(c0,d0,step(.5,vB))*1.2+a1*.8,a2+vec3(.4),c*(.4+.6*smoothstep(.2,.8,fract(q.x*5.-uT*4.)))),e*.95,.85);`, order: 11 })); });
      // 사방에서 안으로 꽂히는 압력
      ribbon(K, many(K.n(26, 14), (i) => [i, R(), R(), i % 2]).flat(), 9, `vec3 P(float u,vec4 A,float st){float f=fract(uT/.26+A.x*.031),x=pw(f,2.2),h=acos(1.-1.75*fract(A.x*.618)),a=A.x*2.39996;float d=mix(${f3(r * 1.75)},.42,clamp(x*1.15-u*.22,0.,1.));return vec3(sin(h)*cos(a)*d,1.+cos(h)*d*.9,sin(h)*sin(a)*d);}`, `.085*(.5+.8*A.z)*u*(1.-u)*4.*step(uT,${f3(HT[2] + 0.02)})*smoothstep(.15,.5,fract(uT/.26+A.x*.031))`, { a: p.N, b: p.S, frag: `float c=1.-smoothstep(.12,.42,y),e=1.-smoothstep(.55,.95,y);put(mix(a1*1.1,a2+vec3(.4),c),e*.9,.8);`, order: 12 });
      dipole(K, p, { r: r * 1.25, y: 1.0, n: 6, w: 0.05, sp: 5, grow: SQ + '+.25', fade: `min(1.,uT*8.)*(1.-smoothstep(${f3(HT[2])},1.15,uT))` });
      bodyArcs(K, 5, { r: 0.55, y0: 0.2, y1: 1.8, w: 0.045, rate: 15 });
    });
    HT.forEach((t0, i) => stage(K, { t0, L: 0.55 }, () => { const z = [1, 0.8, 1.15][i];
      // 압력 껍질: 바깥에서 안으로 오그라든다
      K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;float g=mix(1.,.36,ez(uP*3.2));vec3 q=position*vec3(1.,1.12,1.)*${f3(r * 0.85 * z)}*g;vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(q+vec3(0.,1.,0.),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){float f=pw(1.-abs(dot(normalize(vN),normalize(vV))),1.8),m=texture2D(tN,vO.xy*.8+vO.z*.5+${f3(i * 0.31)}).a,n=texture2D(tN,vO.zx*.6).r;float ck=1.-smoothstep(0.,.07,abs(m-.5+(n-.5)*.4));put(c1*(f+.12)+(c2+vec3(.4))*ck,(f*.5+ck*.45)*pw(1.-clamp(uP*3.4,0.,1.),1.3),.4);}`, { side: THREE.FrontSide }), null, 13);
      bills(K, [{ k: 'star', p: [0, 1.05, -0.5], s: [0.4 * z, 1.3 * z], l: 0.09, b: 0 }], {}); ring(K, r * 1.15 * z, { life: 0.36, h: 0.35, w: 0.55, seg: 52 });
      // 갑옷에서 튕겨 나오는 나사와 불꽃 (적의 것)
      metal(K, nutGeo(THREE), many(K.n(6, 4), (j) => [j / 6, R(), R(), R()]).flat(), `float a=A.x*6.283+A.y*3.,v=1.2+1.7*A.z;c=vec3(sin(a)*v*t*1.5,max(1.1+(2.2+2.*A.w)*t-9.*t*t,.05),cos(a)*v*t*1.5);s=.085*(.7+.6*A.y)*(1.-smoothstep(.8,1.,k));R=rotAx(normalize(A.yzw-.4),t*22.);`, { hot: `1.-uP` });
      sparks(K, 26, 1.35 * z, { y: 1.1, L: 0.5 });
      { const st = []; for (let v = 0; v < 2; v++) for (let j = 0; j < K.n(6, 4); j++) { const a = (j + R()) / 6 * 6.283, d = 0.55 + 0.35 * R(); for (const g of fork(R, [Math.cos(a) * d, 1.05 + Math.sin(a) * d, -0.35], [Math.cos(a) * 0.12, 1.05 + Math.sin(a) * 0.12, -0.45], { it: 4, amp: 0.2, w: 0.05, n: 3, lv: 1 })) st.push({ ...g, v, tp: 1, s: R() }); } volt(K, st, `float x=T/.34;if(T<0.||x>1.)w_=0.;else{w_=(1.25-x)*(V<.5?step(x,.45):step(.35,x));b_=1.3-x*.6;h_=1.-x*.8;}`, { order: 14, a: p.A }); }
    }));
    stage(K, { t0: HT[0], L: L - HT[0] }, () => crater(K, p, r * 0.95, L - HT[0])); stage(K, { t0: HT[2], L: 0.5 }, () => smokeRing(K, 10, 1.1, 0.5));
    const e = fin(K, HT.map((t, i) => ({ t, kind: 'damage', part: [0.4, 0.25, 0.35][i] }))), snap = (t, a) => { const x = Math.min(1, Math.max(0, (t - a) / 0.07)); return x * x * (3 - 2 * x); }; e.crush = (t) => 0.5 * snap(t, HT[0] - 0.05) + 0.24 * snap(t, HT[1] - 0.05) + 0.26 * snap(t, HT[2] - 0.05) + (t > HT[0] && t < 1.1 ? 0.02 * Math.sin(t * 90) : 0); return e;
  },
  // [반복] 찌그러진 채 공격할 수 없는 적. 자기력 고리가 팔을 죄고, 우그러진 틈에서 불꽃이 샌다
  mgn_bound: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { seed: 73 }, p.A, p.B), R = K.rnd;
    solo(K, 1, () => {
      polarFloor(K, p, 0.9, { grow: `min(1.,uT*5.)`, bg: 0.6 });
      ribbon(K, [0, 0.62, 0.4, 0, 1, 1.12, 0.8, 1, 2, 0.88, 0.6, 0], K.n(46, 26), `vec3 P(float u,vec4 A,float st){float a=u*6.28318+uT*(A.w>.5?3.4:-3.4),g=1.+1.2*exp(-uT*9.);float d=(.47+.05*A.x)*g*(1.+.05*sin(a*6.+uT*16.)+.05*sin(uT*7.+A.x));float tl=(A.x-1.)*.30;return vec3(sin(a)*d,A.y+cos(a)*d*tl,cos(a)*d);}`, `.062*(.8+.4*sin(u*6.28318*2.+uT*8.))`, { a: p.N, b: p.S, frag: `float f=fract(q.x*6.-uT*2.);float c=1.-smoothstep(.12,.45,y),e=1.-smoothstep(.55,.95,y);put(mix(a0*1.2+a1*.75,a2+vec3(.35),c*smoothstep(.2,.7,f)),e*.95,.85);`.replace('a0', 'mix(c0,d0,step(.5,vB))'), order: 11 });
      bodyArcs(K, 7, { r: 0.46, y0: 0.3, y1: 1.6, w: 0.05, rate: 9 }); dipole(K, p, { r: 0.95, y: 0.95, n: 6, w: 0.045, sp: 1.6, fade: `.8*min(1.,uT*4.)` });
      bills(K, many(K.n(18, 9), (i) => ({ k: 'spark', p: [(R() - 0.5) * 0.6, 0.6 + 0.8 * R(), -0.35], d: [(R() - 0.5) * 1.3, 0.7 * R(), -0.3 - 0.3 * R()], s: 0.032, t: 0.9 * R(), l: 0.32, b: 0 })), { loop: 1, g: 7, a: SPK, b: SPK });
      bills(K, many(K.n(6, 3), () => ({ k: 'smoke', p: [(R() - 0.5) * 0.4, 1.3, 0], d: [(R() - 0.5) * 0.3, 0.9, 0], s: [0.12, 0.42], t: R(), l: 0.9 })), { loop: 1, g: 0, smoke: [0.15, 0.14, 0.18] });
    });
    return fin(K, [], true);
  },
  // ═════ 궁극기: 고철 거성 ═════
  // 1) 사방의 고철이 머리 위로 모인다 (1.0초에 발사)
  mgn_ult_charge: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { size: 1.35, from: 3.6, life: 1.15, seed: 37 }, p.A, p.B), { size: z, from } = K.o, R = K.rnd, Y = 2.15 + z, L = K.o.life;
    solo(K, L, () => {
      ball(K, p, { R: z, n: 66, y: f3(Y), roll: `uT*3.`, from, hot: `.3+.8*smoothstep(.6,1.,uT)` });
      polarFloor(K, p, from * 0.92, { grow: `ez(uP*3.)`, gone: `smoothstep(.85,1.,uP)`, bg: 0.55 });
      dipole(K, p, { r: z * 2.3, y: Y, n: 10, w: 0.11, sp: 3.5, grow: `smoothstep(.1,.8,uP)*(1.12-.12*uP)`, fade: `smoothstep(.1,.4,uP)`, order: 10 });
      ribbon(K, many(K.n(16, 9), (i) => [i, i / 16, R(), i % 2]).flat(), K.n(22, 13), `vec3 P(float u,vec4 A,float st){float f=fract(uT*(1.1+.5*A.z)+A.x*.37),x=clamp(f*1.4-u*.4,0.,1.);float d=${f3(from)}*(1.-x)*(.6+.4*A.z)+.25,a=A.y*6.28318+x*3.6;return vec3(sin(a)*d,.15+x*x*${f3(Y)}+.4*sin(3.14159*x),cos(a)*d);}`, `.16*(.45+.8*A.z)*sin(3.14159*pw(u,.6))*sin(3.14159*fract(uT*(1.1+.5*A.z)+A.x*.37))*min(1.,uT*4.)`, { a: p.N, b: p.S, frag: BRUSH + `put(cl,bo*.95,.9);`, order: 9 });
      { const st = [], NV = K.n(6, 4); for (let v = 0; v < NV; v++) for (let i = 0; i < 3; i++) { const a = R() * 6.283, d = from * (0.4 + 0.5 * R()); for (const g of fork(R, [Math.sin(a) * d, 0.06, Math.cos(a) * d], [0, Y - z * 0.6, 0], { it: 5, amp: 0.18, w: 0.06, n: 4, lv: 1 })) st.push({ ...g, v, s: i * 0.3 }); } volt(K, st, LOOPV(NV, 13), { order: 12, a: p.A }); }
    });
    stage(K, { t0: 0.92, L: L - 0.92 }, () => bills(K, [{ k: 'star', p: [0, Y, -z], s: [1, 3.4], l: 0.2 }], {})); 
    return fin(K, [{ t: 1.0, kind: 'fire' }]);
  },
  // 2) [반복] 굴러가는 고철 공. 처음 0.2초 동안 머리 위에서 땅으로 내려온다 (drop:false면 바로 땅)
  mgn_ult_ball: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { size: 1.35, speed: 7, drop: true, seed: 37 }, p.A, p.B), { size: z, speed: v, drop } = K.o, R = K.rnd, Y = drop ? `mix(${f3(2.15 + z)},${f3(z * 0.94)},smoothstep(0.,.20,uT))` : f3(z * 0.94);
    solo(K, 1, () => {
      ball(K, p, { R: z, n: 66, y: `(${Y}+.05*abs(sin(uT*17.)))`, roll: `uT*${f3(v / z)}+3.45`, hot: '.55' });
      // 앞을 가르는 자기장 막
      waveBand(K, { r: z * 1.35, z: z * 1.25, y: z * 0.75, h: z * 0.55, span: 1.35, a: p.A, b: p.N, al: `.55*smoothstep(.1,.3,uT)`, order: 12 });
      ribbon(K, many(K.n(10, 6), (i) => [i, i / 10, R(), i % 2]).flat(), K.n(24, 14), `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+u*2.6-uT*6.,w=${f3(z * 1.10)}*(1.-u*.45)*(.9+.2*A.z);return vec3(cos(a)*w,max(${Y}*(1.-u*.35)+sin(a)*w*.8,.10),-${f3(z * 0.75)}-u*(2.2+1.6*A.z)*${f3(z)}*min(1.,uT*4.));}`, `${f3(0.15 * z)}*sin(3.14159*pw(u,.5))*(.45+.7*A.z)`, { a: p.N, b: p.S, frag: BRUSH + `put(cl,bo*fade,.9);`, order: 9 });
      bodyArcs(K, 9, { r: z * 1.08, y0: 0.2, y1: z * 1.9, w: 0.075, rate: 12 });
      // 땅을 긁는 흔적과 먼지, 불꽃
      floor(K, z * 1.15, z * 2.2, `float y=q.y*.5+.5;float n=texture2D(tN,vec2(q.x*.8,q.y*.9+uT*${f3(v * 0.22)})).r,m=texture2D(tN,vec2(q.x*2.6,q.y*.6+uT*${f3(v * 0.15)})).a;float x=abs(q.x);float bd=1.-smoothstep(.55,.95,x+(n-.5)*.5);float gr=1.-smoothstep(.0,.10,abs(m-.5));col=mix(vec3(.014,.012,.022),c1*.8,gr*y*.8)+c2*gr*pw(y,3.)*.7;al=bd*(.75+gr*.2)*smoothstep(0.,.75,y)*smoothstep(1.,.85,y);oc=.93;`, { square: true, y: 0.03 }).position.z = -z * 1.0;
      bills(K, many(K.n(34, 16), () => ({ k: 'smoke', p: [(R() - 0.5) * 2 * z, 0.15, -0.3 * z], d: [(R() - 0.5) * 1.6 * z, 0.8 * R(), -1.4 - 1.6 * R()], s: [0.3 * z, 0.85 * z], t: R(), l: 0.6 })), { loop: 1, g: 0, smoke: [0.36, 0.30, 0.30] });
      bills(K, many(K.n(36, 16), () => ({ k: 'spark', p: [(R() - 0.5) * 1.6 * z, 0.1, 0.2 * z], d: [(R() - 0.5) * 2.2 * z, 1.6 * R(), -1.2 - 1.4 * R()], s: 0.045, t: R(), l: 0.42, b: R() < 0.4 })), { loop: 1, g: 6, a: SPK, b: SPK });
      metal(K, rockGeo(THREE), many(K.n(14, 7), (i) => [i / 14, R(), R(), R()]).flat(), `float f=fract(t*(1.4+A.y*.7)+A.x*3.);c=vec3((A.z-.5)*2.3*${f3(z)}*(1.+f*.6),.1+f*(1.-f)*4.*(.4+.7*A.w),.3-f*2.6);s=.13*(.5+A.w)*step(.02,f)*(1.-f*.5);R=rotAx(normalize(A.yzw-.4),t*10.+A.x*9.);`, {});
    });
    return fin(K, [], true);
  },
  // 3) 부서지며 폭발
  mgn_ult_end: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { r: 2.6, life: 1.6, seed: 41 }, p.A, p.B); crash(K, p, K.o.r, K.o.life, 2); return fin(K, [{ t: 0, kind: 'damage', r: K.o.r }]);
  },
  // 상대 보호막이 즉시 깨지는 순간
  mgn_shield_break: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { r: 1.15, life: 0.8, seed: 43 }, p.A, p.B), r = K.o.r, R = K.rnd;
    solo(K, 0.8, () => {
      glass(K, 30, { r: r * 1.7, L: 0.8, s: 0.30 * r, y: 1.0, up: 1.2, a: p.A, b: p.S });
      K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;vec4 m=modelViewMatrix*vec4(position*${f3(r)}*(.92+.25*ez(uP*3.))+vec3(0.,1.,0.),1.);vN=normalMatrix*position;vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){float f=pw(1.-abs(dot(normalize(vN),normalize(vV))),2.),m=texture2D(tN,vO.xy*.8+vO.z*.5).a,n=texture2D(tN,vO.zx*.5).r;float ck=1.-smoothstep(0.,.06,abs(m-.5+(n-.5)*.4));put(c1*(f+.15)+(c2+vec3(.5))*ck,(f*.7+ck)*pw(1.-clamp(uP*2.6,0.,1.),1.2),.6);}`, { side: THREE.FrontSide }), null, 12);
      ring(K, r * 1.7, { life: 0.45, h: 0.6, w: 0.9, seg: 56 }); bills(K, [{ k: 'star', p: [0, 1, -0.3], s: [0.8, 2.6 * r], l: 0.2 }, ...many(K.n(26, 12), () => ({ k: 'spark', p: [0, 1, 0], d: pol(R() * 6.283, r * (0.7 + 0.9 * R()), 1.2 * (R() - 0.2)), s: 0.04, l: 0.4 + 0.25 * R(), b: R() < 0.5 }))], { g: 4 });
    });
    return fin(K);
  },
  // ═════ 1가젯: 자력 분쇄기. 끌어당겨 멈추고(0~0.3초) → 자기장 톱니바퀴로 갈고(0.3~1.25초) → 가루가 흩날린다 ═════
  mgn_crush: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { r: 4.2, life: 1.75, seed: 47 }, p.A, p.B), r = K.o.r, R = K.rnd, T0 = 0.30, T1 = 1.25, L = K.o.life;
    const ON = `ez(clamp((uT-${f3(T0 - 0.03)})*4.5,0.,1.))`, OFF = `smoothstep(${f3(T1)},${f3(T1 + 0.35)},uT)`;
    solo(K, L, () => polarFloor(K, p, r, { grow: `ez(uT*5.)`, gone: `smoothstep(${f3(T1 + 0.05)},${f3(L)},uT)`, bg: 0.68 }));
    // 1) 모든 힘이 손으로 빨려든다
    solo(K, T0 + 0.05, () => {
      ribbon(K, many(K.n(22, 12), (i) => [i, i / 22, R(), i % 2]).flat(), 14, `vec3 P(float u,vec4 A,float st){float x=clamp(uP*1.35-u*.35,0.,1.);x*=x;float a=A.y*6.28318+x*2.6,d=${f3(r)}*(1.-x)*(.65+.35*A.z)+.12;return vec3(sin(a)*d,mix(.12+.6*A.z,2.1,x),cos(a)*d);}`, `.17*(.5+.7*A.z)*sin(3.14159*u)`, { a: p.N, b: p.S, frag: BRUSH + `put(cl,bo*.95,.9);`, order: 11 }); ring(K, 0.4, { life: T0, h: 0.5, w: 0.8, from: r * 2.2, seg: 64 });
      bills(K, [{ k: 'glow', p: [0, 2.1, 0], s: [0.2, 1.1], l: T0 }], {});
    });
    // 2) 맞물려 도는 자기장 톱니바퀴: 바깥(빨강)과 안쪽(파랑)이 반대로 돈다. 세 겹을 쌓아 두께를 만든다
    const gear = (y, lv, order) => floor(K, r * 1.06, r * 1.06, `float on=${ON},of=${OFF};float rr=r/max(on,.05)*1.06;if(rr>1.05||on<.02)discard;float n=texture2D(tN,q*1.1+uT*.2).a,m=texture2D(tN,vec2(a*2.9,r*2.-uT*1.2)).r;float ra=a+uT*3.4,rb=a-uT*4.4;
 float ta=abs(fract(ra*20./6.28318)-.5)*2.,tb=abs(fract(rb*15./6.28318)-.5)*2.;float oi=.735-.075*smoothstep(.38,.58,ta),oo=.97-.05*smoothstep(.40,.60,1.-ta);float bo=.60+.085*smoothstep(.38,.58,tb),bi=.40;
 float A_=smoothstep(oi-.012,oi+.004,rr)*smoothstep(oo+.012,oo-.004,rr),B_=smoothstep(bi-.012,bi+.004,rr)*smoothstep(bo+.012,bo-.004,rr);
 float ea=max(exp(-abs(rr-oi)*42.),exp(-abs(rr-oo)*42.))*A_,eb=max(exp(-abs(rr-bi)*42.),exp(-abs(rr-bo)*42.))*B_;
 float ha=1.-smoothstep(.010,.020,abs(length(vec2((fract(ra*10./6.28318)-.5)*.62*rr,rr-.85))-.045)),hb=1.-smoothstep(.010,.020,abs(length(vec2((fract(rb*8./6.28318)-.5)*.78*rr,rr-.505))-.038));
 float st=smoothstep(.45,.75,m);vec3 cl=(mix(c0*.8,c1*.75,st)+c2*(ea*1.15+ha*.7))*A_+(mix(d0*.8,d1*.75,st)+d2*(eb*1.15+hb*.7))*B_;
 al=max(A_*(.50+.30*st+ea*.5+ha*.3),B_*(.50+.30*st+eb*.5+hb*.3));float ds=smoothstep(of*1.2-.15,of*1.2+.02,n+.02);col=cl*${lv};al*=ds*(1.-of)*${lv};oc=.85;`, { a: p.N, b: p.S, order, y });
    solo(K, L, () => { gear(0.12, '.55', 3); if (!K.low) { gear(0.20, '.6', 4); gear(0.28, '.7', 5); } gear(0.38, '1.', 6);
      // 톱니 사이에서 튀는 불꽃
      stage(K, { t0: T0, L: T1 - T0 }, () => { bills(K, many(K.n(90, 36), () => { const a = R() * 6.283, d = r * 0.71, s = R() < 0.5 ? 1 : -1; return { k: 'spark', p: [Math.sin(a) * d, 0.42, Math.cos(a) * d], d: [Math.cos(a) * 1.3 * s + Math.sin(a) * 0.5 * (R() - 0.3), 0.7 + 1.5 * R(), -Math.sin(a) * 1.3 * s + Math.cos(a) * 0.5 * (R() - 0.3)], s: 0.045, t: R(), l: 0.34 + 0.2 * R(), b: R() < 0.4 }; }), { loop: 1, g: 6, a: SPK, b: SPK }); });
    });
    // 갈린 쇳가루 폭풍
    solo(K, L - T0, () => {
      scraps(K, 70, `float g=smoothstep(0.,.35,t),a=A.x*18.85+t*(2.2+1.6*A.y)*(A.w>.35?1.:-1.),d=${f3(r)}*(.42+.56*A.z)*g;float h=.35+(.4+2.0*A.y*A.y)*g+.14*sin(t*6.+A.x*40.)-smoothstep(.62,1.,k)*(1.+A.y*1.6);c=vec3(sin(a)*d,max(h,.06),cos(a)*d);s=.135*(.35+A.w*A.w*1.3)*g*(1.-smoothstep(.85,1.,k));R=rotAx(normalize(A.yzw-.4),t*(6.+9.*A.y)+A.x*9.);`, { hot: `.8*(1.-uP)` });
      ribbon(K, many(K.n(16, 9), (i) => [i, i / 16, R(), i % 2]).flat(), K.n(24, 14), `vec3 P(float u,vec4 A,float st){float s=A.w>.5?-1.:1.;float a=A.y*6.28318+s*(uT*4.6-u*(1.1+.7*A.z)),g=ez(uT*3.5);float d=${f3(r)}*(.50+.48*A.z)*g;return vec3(sin(a)*d,.45+1.1*A.z*A.z+.18*sin(a*3.+uT*4.),cos(a)*d);}`, `.19*(.45+.75*A.z)*sin(3.14159*pw(u,.5))*min(1.,uT*8.)*(1.-smoothstep(.60,.85,uP))`, { a: p.N, b: p.S, frag: BRUSH + `put(cl,bo*fade*.95,.9);`, order: 9 });
    }, T0);
    // 터져 나가는 순간: 충격파 세 겹 + 자기력선 분수
    stage(K, { t0: T0, L: 0.75 }, () => {
      ring(K, r * 1.08, { life: 0.42, h: 1.1, w: 1.3, seg: 80 }); ring(K, r * 1.0, { t0: 0.10, life: 0.42, h: 0.7, w: 0.8, seg: 72, a: p.N }); ring(K, r * 0.95, { t0: 0.20, life: 0.42, h: 0.5, w: 0.7, seg: 72, a: p.S });
      dipole(K, p, { r: r * 1.0, y: 1.2, n: 12, w: 0.15, sp: 6, grow: `ez(uP*2.2)`, fade: `pw(1.-uP,1.1)`, order: 12 });
      volt(K, [...roots(K, r * 0.98, { arms: 11, n: 6, lv: 2, w: 0.09, it: 5, y: 0.45 })], CREEP(0.7, 7), { order: 8, a: p.A, glow: 5 });
      bills(K, [{ k: 'star', p: [0, 1.3, -0.2], s: [1.2, 4.2], l: 0.2 }, { k: 'glow', p: [0, 1.2, 0], s: [1, 2.6], l: 0.4 }], {});
    });
    // 매그네스에게서 솟는 자기력 기둥
    solo(K, T1 - T0 + 0.2, () => ribbon(K, many(K.n(6, 4), (i) => [i, i / 6, R(), i % 2]).flat(), K.n(26, 14), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+u*5.-uT*9.,w=(.75-.35*u)*ez(uT*6.);return vec3(sin(a)*w,.1+u*3.0*ez(uT*5.),cos(a)*w);}`, `.12*sin(3.14159*pw(u,.7))*(1.-smoothstep(.75,1.,uP))`, { a: p.N, b: p.S, frag: BRUSH.replace('float fade=smoothstep(1.,.55,q.x+(n-.5)*.6);', '') + `put(cl,bo*.95,.9);`, order: 10 }), T0);
    return fin(K, [{ t: 0, kind: 'freeze', r }, { t: T0, kind: 'crush', r, until: T1 }]);
  },
  // [반복] 붙잡혀 공중에 멈춘 적 공격. kind = 'bullet' | 'rocket' | 'none'(게임 모델을 그대로 멈출 때)
  mgn_freeze: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { kind: 'none', size: 1, y: 1, seed: 79 }, p.A, p.B), { kind, size: z, y } = K.o, R = K.rnd;
    solo(K, 1, () => {
      held(K, kind, `s=${f3(1.35 * z)};c=vec3(.035*sin(t*83.),${f3(y)}+.035*sin(t*97.),0.);R=rotAx(vec3(1.,0.,0.),.18*sin(t*61.))*rotAx(vec3(0.,1.,0.),.15*sin(t*73.));`, { hot: '1.2' });
      for (const [ax, i] of [[[1, 0, 0], 0], [[0, 1, 0], 1], [[0.6, 0.6, 0.6], 2]]) { const q = ax.map(f3).join(','); ribbon(K, [i, 0, 0, i % 2], 26, `vec3 P(float u,vec4 A,float st){float a=u*6.28318;mat3 M=rotAx(normalize(vec3(${q})),uT*7.+A.x*2.);return vec3(0.,${f3(y)},0.)+M*vec3(cos(a),sin(a),0.)*${f3(0.62 * z)}*(1.+1.2*exp(-uT*12.));}`, `.045`, { a: p.N, b: p.S, frag: `float c=1.-smoothstep(.12,.45,y),e=1.-smoothstep(.55,.95,y);put(mix(a1*.9,a2+vec3(.3),c*smoothstep(.3,.8,fract(q.x*3.-uT*3.))),e*.95,.8);`, order: 12 }); }
      bodyArcs(K, 5, { r: 0.36 * z, y0: y - 0.3 * z, y1: y + 0.3 * z, w: 0.045, rate: 18 });
    });
    return fin(K, [], true);
  },
  // 갈려서 가루가 되는 순간. kind를 주면 그 모형이 우그러지는 것까지 보인다
  mgn_shred: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { y: 1, kind: 'none', size: 1, life: 0.95, seed: 53 }, p.A, p.B), { y, kind, size: z } = K.o, R = K.rnd, T0 = 0.16;
    solo(K, T0 + 0.03, () => held(K, kind, `float g=clamp(t/${f3(T0)},0.,1.),h=hh(floor(P.x*7.)+floor(P.y*7.)*3.1+floor(P.z*7.)*7.7);s=${f3(1.35 * z)};P*=mix(vec3(1.),vec3(.42,.50,.26)*(.65+.7*h),g*g);c=vec3(.05*sin(t*110.)*g,${f3(y)},0.);R=rotAx(vec3(.5,.7,.2),g*2.5);`, { hot: '.4+2.*uP' }));
    solo(K, 0.4, () => { for (const [i, ax] of [[0, '1.,0.,0.'], [1, '0.,1.,0.'], [2, '.6,.6,.5']]) ribbon(K, [i, 0, 0, i % 2], 28, `vec3 P(float u,vec4 A,float st){float a=u*6.28318,x=pw(clamp(uT/${f3(T0)},0.,1.),2.4);mat3 M=rotAx(normalize(vec3(${ax})),uT*16.+A.x*2.);return vec3(0.,${f3(y)},0.)+M*vec3(cos(a),sin(a),0.)*mix(.70,.10,x);}`, `.07*step(uT,${f3(T0 + 0.01)})`, { a: p.N, b: p.S, frag: `float c=1.-smoothstep(.14,.45,y),e=1.-smoothstep(.55,.95,y);put(mix(a1*1.1,a2+vec3(.4),c),e,.85);`, order: 13 }); });
    stage(K, { t0: T0, L: 0.78 }, () => {
      metal(K, shardGeo(THREE), many(K.n(30, 14), (i) => [i / 30, R(), R(), R()]).flat(), `float e=1.-pw(1.-k,2.6),a=A.x*31.4+e*2.6;c=vec3(sin(a)*e*(.45+.85*A.y),${f3(y)}+e*(A.z-.25)*1.1-k*k*1.2*A.w,cos(a)*e*(.45+.85*A.y));c.y=max(c.y,.05);s=.17*(.3+A.w)*(1.-smoothstep(.55,1.,k));R=rotAx(normalize(A.yzw-.4),t*18.+A.x*9.);`, { hot: `1.6*pw(1.-uP,2.)` });
      ribbon(K, many(K.n(8, 5), (i) => [i, i / 8, R(), i % 2]).flat(), 10, `vec3 P(float u,vec4 A,float st){float x=ez(uP*1.9),a=A.y*6.283+x*2.2-u*1.1,d=(.35+.65*A.z)*x;return vec3(sin(a)*d,${f3(y)}+(A.z-.5)*.7*x,cos(a)*d);}`, `.105*sin(3.14159*pw(u,.6))*(1.-smoothstep(.4,.85,uP))`, { a: p.N, b: p.S, frag: BRUSH + `put(cl,bo*fade,.9);`, order: 12 });
      bills(K, [{ k: 'star', p: [0, y, -0.1], s: [0.35, 1.5], l: 0.15 }, { k: 'glow', p: [0, y, 0], s: [0.4, 0.8], l: 0.25 }, ...many(K.n(8, 4), (i) => ({ k: 'smoke', p: [0, y, 0], d: pol(i * 0.8, 0.7, 0.3), s: [0.16, 0.5], l: 0.6 }))], { smoke: [0.16, 0.14, 0.22] }); sparks(K, 30, 1.1, { y, L: 0.6 }); ring(K, 0.95, { life: 0.34, h: 0.22, w: 0.4, seg: 36 });
    });
    return fin(K, [{ t: T0, kind: 'gone' }]);
  },
  // ═════ 2가젯: 극성 반전. 금속 무기를 든 적을 조종한다 ═════
  mgn_control: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { r: 4.2, life: 0.9, seed: 59 }, p.A, p.B), r = K.o.r, R = K.rnd;
    solo(K, 0.9, () => {
      polarFloor(K, p, r, { grow: `ez(uP*2.2)`, gone: `smoothstep(.45,1.,uP)`, bg: 0.5 });
      metal(K, shoe(THREE, K.o.enemy), null, `float g=ez(t*4.);s=1.15*g*(1.-smoothstep(.75,1.,k));c=vec3(0.,2.75+.2*g,0.);R=rotAx(vec3(0.,1.,0.),t*9.);`, { hot: '.6' });
      dipole(K, p, { r: 2.0, y: 2.6, n: 9, w: 0.09, sp: 5, grow: `ez(uP*2.)`, fade: `pw(1.-uP,1.1)` }); ring(K, r * 0.9, { life: 0.55, h: 0.4, w: 0.8, seg: 64 });
      bills(K, [{ k: 'star', p: [0, 2.6, 0], s: [0.8, 2.4], l: 0.22 }], {});
    });
    return fin(K, [{ t: 0.15, kind: 'control', r }]);
  },
  // [반복] 조종당하는 적: 머리 위 자석 + 두 손에 매달린 자기력 줄
  mgn_puppet: (THREE, opt) => {
    const p = pal(opt), K = make(THREE, opt, { h: 2.0, seed: 61 }, p.A, p.B), h = K.o.h, R = K.rnd;
    solo(K, 1, () => {
      metal(K, shoe(THREE, K.o.enemy), null, `float g=ez(t*5.);s=.62*g;c=vec3(.08*sin(t*3.1),${f3(h + 0.75)}+.08*sin(t*4.3),0.);R=rotAx(vec3(0.,0.,1.),.22*sin(t*3.1))*rotAx(vec3(0.,1.,0.),.5*sin(t*1.7))*rotAx(vec3(0.,0.,1.),3.14159);`, { hot: `.35+.3*sin(uT*8.)` });
      ribbon(K, many(4, (i) => [i, i % 2 ? 1 : -1, i < 2 ? 0 : 1, i % 2]).flat(), K.n(22, 12), `vec3 P(float u,vec4 A,float st){vec3 a=vec3(A.y*.17,${f3(h + 0.55)},0.),b=A.z<.5?vec3(A.y*.52,${f3(h * 0.48)},.12):vec3(A.y*.20,.12,0.);float x=min(1.,uT*5.);return mix(a,b,u*x)+vec3(A.y*.24*sin(3.14159*u)+.03*sin(u*20.-uT*22.),0.,.10*sin(3.14159*u));}`, `.05*(.7+.3*sin(3.14159*u))`, { a: p.N, b: p.S, frag: `float f=fract(q.x*3.-uT*2.4+vI*.4);float ds=smoothstep(.5,1.,f);float c=1.-smoothstep(.1,.45,y),e=1.-smoothstep(.5,1.,y);put(a1*(.8+ds)+a2*c*(.4+ds),e*(.55+.45*ds),.8);`, order: 11 });
      polarFloor(K, p, 0.85, { grow: `min(1.,uT*5.)`, bg: 0.55 }); bodyArcs(K, 5, { r: 0.55, y0: 0.3, y1: 1.7, w: 0.045, rate: 9 });
      // 어지러운 눈: 머리를 도는 두 극
      ribbon(K, many(2, (i) => [i, i * 0.5, 0, i]).flat(), 16, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+uT*5.-u*2.4;return vec3(sin(a)*.50,${f3(h - 0.22)}+.06*sin(a*2.),cos(a)*.50);}`, `.085*(1.-u)`, { a: p.N, b: p.S, frag: BRUSH + `put(cl,bo*fade,.9);`, order: 12 });
    });
    return fin(K, [], true);
  },
};
// 말굽자석: 빨강·파랑 다리와 쇠 끝
function shoe(T, foe) { const L = [], N = foe ? 0xd8404a : 0xe0323f, S = foe ? 0x8a2c3a : 0x2f6bff, arc = (a0, c) => { const s = new T.Shape(); s.absarc(0, 0, 0.5, a0, a0 + 1.5708, false); s.absarc(0, 0, 0.27, a0 + 1.5708, a0, true); L.push([ext(T, s, 0.20, 0.03), c]); }; arc(0, S); arc(1.5708, N); for (const [x, c] of [[0.385, S], [-0.385, N]]) L.push([rbox(T, 0.27, 0.30, 0.25, 0.03).translate(x, -0.14, 0), c], [rbox(T, 0.29, 0.20, 0.27, 0.03).translate(x, -0.38, 0), 0xdfe4ee]); return parts(T, L); }
// 쇳덩이 충돌 한 벌. big 1 = 투척, 2 = 궁극기
function crash(K, p, r, L, big) {
  const R = K.rnd, T = K.THREE, B = big > 1;
  crater(K, p, r, L);
  solo(K, L, () => flingScrap(K, B ? 54 : 24, r * 1.05, { s: B ? 0.62 : 0.40, y: B ? 1.1 : 0.7, up: B ? 7.5 : 5.2 }));
  // 땅에 박힌 쇠기둥
  solo(K, L, () => metal(K, beamGeo(T), many(K.n(B ? 8 : 4, 3), (i) => [(i + 0.6 * R()) / (B ? 8 : 4), R(), R(), R()]).flat(), `float a=A.x*6.28318+.5,x=clamp((t-.03-A.y*.06)/.12,0.,1.),dn=smoothstep(.70,1.,k);float d=${f3(r)}*(.42+.30*A.z);s=${f3(B ? 0.95 : 0.62)}*(.7+.5*A.w);c=vec3(sin(a)*d,s*.30*x-(1.-x)*.8-dn*1.2,cos(a)*d);R=rotAx(vec3(0.,1.,0.),a)*rotAx(vec3(1.,0.,0.),-1.5708+.45+.4*A.y+.06*sin(t*50.)*exp(-t*7.));`, { hot: `pw(1.-uP,2.)` }));
  solo(K, 0.7, () => {
    ribbon(K, many(K.n(B ? 24 : 15, 9), (i) => [i, (i + 0.5 * R()) / (B ? 24 : 15), R(), i % 2]).flat(), 9, `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+u*.45,x=ez(uP*2.3),b=smoothstep(.25,.95,uP),v=mix(b,1.,u),l=(.55+.5*A.z)*x;return vec3(sin(a),0.,cos(a))*${f3(r)}*(.12+v*.9*l)+vec3(0.,.06+${f3(r * 0.6)}*l*v*(1.7-v)*(.5+A.z),0.);}`, `${f3(0.18 * Math.sqrt(r))}*(.5+.7*A.z)*pw(1.-u,.8)*(1.-smoothstep(.55,1.,uP))`, { a: p.N, b: p.S, frag: BRUSH.replace('float fade=smoothstep(1.,.55,q.x+(n-.5)*.6);', '') + `put(cl,bo,.92);`, order: 11 });
    dipole(K, p, { r: r * 1.25, y: 0.5, n: B ? 12 : 8, w: 0.12, sp: 5, grow: `ez(uP*2.4)`, fade: `pw(1.-uP,1.4)`, order: 10 });
    ring(K, r * 1.12, { life: 0.5, h: B ? 1.0 : 0.6, w: B ? 1.3 : 0.9, seg: 68 }); ring(K, r * 0.8, { t0: 0.07, life: 0.42, h: 0.35, w: 0.5, a: p.N });
    bills(K, [{ k: 'star', p: [0, 0.6, 0], s: [r * 0.6, r * 1.45], l: 0.17 }, { k: 'glow', p: [0, 0.5, 0], s: [r * 0.5, r * 0.9], l: 0.35 }], {});
    { const st = []; for (let v = 0; v < 2; v++) for (const g of roots(K, r * 1.05, { arms: B ? 9 : 6, n: 5, w: 0.07 * Math.sqrt(r) })) st.push(g); volt(K, st, CREEP(0.65, 9), { order: 4, a: p.A, glow: 5 }); }
  });
  solo(K, L, () => { sparks(K, B ? 80 : 42, r * 1.1, { y: 0.4, L: 0.95 }); smokeRing(K, B ? 26 : 15, r, B ? 1.1 : 0.8, { s: B ? 1.7 : 1.1 }); });
  if (B) solo(K, 0.55, () => { for (const [k, hot, o] of [[1, 0, 12], [0.5, 1, 13]]) K.add(grid(T, K.n(36, 20), 10), K.mat(`varying vec2 q;varying float vF;void main(){q=position.xy;float a=q.x*6.28318;float w=${f3(r * 0.40 * k)}*(1.-smoothstep(.15,.9,uP))*ez(uP*7.)*(1.+.9*exp(-q.y*6.));vec3 n=vec3(sin(a),0.,cos(a));vec4 m=modelViewMatrix*vec4(n.x*w,q.y*4.6*ez(uP*5.),n.z*w,1.);vec3 v=normalize(m.xyz),ax=normalize((modelViewMatrix*vec4(0.,1.,0.,0.)).xyz);vF=abs(dot(normalize(normalMatrix*n),normalize(v-ax*dot(v,ax))));gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying float vF;void main(){float n=texture2D(tN,vec2(q.x*4.,q.y*.8-uT*3.)).a,m=texture2D(tN,vec2(q.x*7.,q.y*.5-uT*4.6)).r;${hot ? `vec3 c=mix(c1*1.2,c2+vec3(.8),smoothstep(.2,.75,vF));float al=smoothstep(.05,.5,vF);` : `vec3 c=mix(c0*1.2,c1*1.1,smoothstep(.42,.55,n*.6+m*.45));float al=smoothstep(0.,.35,vF)*(.4+.5*n);`}put(c,al*smoothstep(1.,.3,q.y+(m-.5)*.35)*(1.-smoothstep(.6,1.,uP)),.75);}`, { side: T.FrontSide, a: p.A }), null, o); });
}
// 미리보기·게임에서 쓸 모형: gearGeometry 등 (정점 색)
export const magnetGeometry = (THREE) => { const g = shoe(THREE); g.setAttribute('color', g.getAttribute('gC')); return g; };
export const kindGeometry = (THREE, kind) => { const g = (PIECE[kind] || PIECE.wall)(THREE); g.setAttribute('color', g.getAttribute('gC')); return g; };

/* 적 모델을 실제로 우그러뜨린다 (2스타파워). Mesh·SkinnedMesh 모두 가능, 모델 재질을 복사해 쓰므로 다른 캐릭터에 영향 없음
   const cr = crumpleModel(THREE, 적모델, { height: 2 });  cr.set(0~1);  끝나면 cr.restore() */
export function crumpleModel(THREE, root, { height = 2, amount = 1 } = {}) {
  const U = { cK: { value: 0 }, cO: { value: new THREE.Vector3() }, cH: { value: height } }, saved = [];
  root.traverse((m) => { if (!m.isMesh) return; const old = m.material, list = (Array.isArray(old) ? old : [old]).map((mt) => { const c = mt.clone(), prev = mt.onBeforeCompile; if ('flatShading' in c) c.flatShading = true; c.onBeforeCompile = (s, r) => { prev && prev.call(c, s, r); Object.assign(s.uniforms, U); s.vertexShader = 'uniform float cK,cH;uniform vec3 cO;varying float vCr;\nfloat cN(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}\nfloat cV(vec3 p){vec3 i=floor(p),f=fract(p);float a=9.,b=9.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(float(x),float(y),float(z));vec3 o=g+vec3(cN(i+g),cN(i+g+7.),cN(i+g+13.))-f;float d=dot(o,o);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(b)-sqrt(a);}\n' + s.vertexShader.replace('#include <project_vertex>', `{vec4 w=modelMatrix*vec4(transformed,1.);vec3 d=w.xyz-cO;float h=clamp(d.y/cH,0.,1.);float cr=cV(d*3.4+2.7),big=cV(d*1.5+9.1);float dent=(1.-smoothstep(0.,.45,big))*.36+(1.-smoothstep(0.,.35,cr))*.17;vCr=dent*cK*${amount.toFixed(2)};float md=sin(3.14159*clamp(h*1.05,0.,1.));float a=cK*${(0.55 * amount).toFixed(3)}*md*(h-.3);d.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*d.xz;d.xz*=1.-cK*${amount.toFixed(2)}*(.20+.26*md+dent);d.x+=cK*.10*md*sin(h*9.);d.y*=1.-cK*.17*${amount.toFixed(2)};w.xyz=cO+d;transformed=(inverse(modelMatrix)*w).xyz;}\n#include <project_vertex>`); s.fragmentShader = 'varying float vCr;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=1.-min(vCr*1.9,.72);'); }; c.customProgramCacheKey = () => (mt.customProgramCacheKey ? mt.customProgramCacheKey() : '') + 'crumple' + amount; return c; }); saved.push([m, old, list]); m.material = Array.isArray(old) ? list : list[0]; });
  return { set(k) { U.cK.value = k; root.getWorldPosition(U.cO.value); }, restore() { for (const [m, old, l] of saved) { m.material = old; l.forEach((x) => x.dispose()); } saved.length = 0; } };
}
