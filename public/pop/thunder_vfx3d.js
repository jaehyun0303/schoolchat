// 천둥 망치 브롤러 스킬 이펙트 (three.js 0.170). 다른 *_vfx3d.js와 쓰는 방법이 같습니다. 이 파일 하나만 있으면 됩니다.
// const fx = EFFECTS.이름(THREE, { ... }); scene.add(fx.object);  매 프레임 if (!fx.update(t, dt)) fx.dispose();
// 1 = 바닥 한 칸, 앞 = +Z, 원점 = 발밑. [반복]은 끝낼 때 dispose(). 공통 옵션: enemy(상대 팀 색), low(가벼운 버전)
//
//   thn_throw                        망치 던지는 순간
//   thn_hammer  { r:1, power:0, shock:false }  [반복] 날아가는 망치 (모형 포함). 위치와 방향은 게임이 움직임
//               fx.setPower(0~1)     1스타파워: 가속도. 날아가는 동안 매 프레임 넣으면 꼬리와 충격파가 점점 커짐
//               bare:true            망치 모형 없이 이펙트만 (팡팡은 스톰브링어의 도끼 모형을 따로 띄움)
//               shock:true           2스타파워: 망치에서 전기가 튐
//   thn_hit     { power:0~1 }        망치에 맞은 상대 (갈 때, 올 때 모두)
//   thn_catch   { power:0~1 }        망치가 손에 돌아온 순간
//   thn_shock   { slow:false }       [반복] 감전된 상대. slow:true = 가젯으로 느려진 상대 (발밑 전기 고리)
//   thn_tick                         감전 피해가 한 번 들어갈 때
//   thn_ult     { r:3.0, n:9 }       궁극기. 0.38초에 망치로 큰 번개, 그 뒤 fx.hits = [{t, x, z, r}] 자리마다 피해
//   thn_charged                      [반복] 궁극기 지속 상태
//   thn_call                         궁극기 동안 평타를 쏘는 손동작
//   thn_bolt    { r:1.25, delay:0.45 }  궁극기 동안의 평타. 겨눈 자리에 두기. delay초 뒤 피해
//   thn_fan     { r:4.2, deg:70 }    1가젯. 부채꼴 번개, 0.06초에 피해와 느려짐
//   thn_cloud   { r:2.6, life:5, every:0.55 }  2가젯. fx.hits = 번개가 꽂히는 시간과 자리
//   hammerGeometry(THREE)            손에 들 망치 모형 (정점 색)
//  성능: thn_ult가 가장 무거움. 태블릿에서는 모든 이펙트에 low:true 권장. 첫 사용 때 끊기면 로딩 중에 각 이펙트를 한 번 만들어 그려 두기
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

// 천둥 망치 브롤러: 파란 번개 + 금빛 망치 + 남색 폭풍. [짙은, 중간, 뜨거운]
const EL = [[0.07, 0.05, 0.85], [0.12, 0.52, 2.7], [0.9, 1.8, 3.0]], GD = [[0.42, 0.13, 0], [2.3, 1.0, 0.12], [2.8, 2.1, 0.8]];
const solo = (K, L, fn, t0 = 0, g = 0) => stage(K, { g, t0, L }, fn), FACE = `transpose(mat3(modelViewMatrix)/length(modelViewMatrix[0].xyz))`;
// 번개 단면: 흰 심 → 파란 몸통 → 남색 테두리
const BF = `float c=1.-smoothstep(.10,.34,y),m=1.-smoothstep(.30,.72,y),e=1.-smoothstep(.55,1.,y);float n=texture2D(tN,vec2(q.x*2.-uT*4.,vI*.13)).a;put(c0*1.5*e+c1*m*(.8+n*.6)+(c2*.9+vec3(.5))*c,max(max(c,m*.9),e*.45),.72);`;
// ── 망치: 양 끝이 휘어 내려온 초승달 머리 (부메랑처럼 도는 모양). 손잡이 끝이 원점 쪽, 머리는 +Y ──
function hammerGeo(T, foe) {
  const IR = foe ? 0x4a2229 : 0x2b3350, DK = foe ? 0x241317 : 0x171c30, G = foe ? 0xb04a3a : 0xd9a032, W = 0xffffff, sh = (p, d, b) => { const s = new T.Shape(); p.forEach((v, i) => s[i ? 'lineTo' : 'moveTo'](...v)); s.closePath(); return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2 }).translate(0, 0, -d / 2); };
  const half = [[0, 0.30], [0.26, 0.27], [0.52, 0.14], [0.74, -0.10], [0.80, -0.36], [0.60, -0.30], [0.42, -0.14], [0.22, -0.10], [0, -0.12]], full = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  const L = [[sh(full, 0.26, 0.05), IR], [sh(full.map(([x, y]) => [x * 0.99, y > 0 ? y + 0.045 : y + 0.10 * Math.abs(x)]), 0.10, 0.05), G], [rod(T, [0, -1.02, 0], [0, -0.1, 0], 0.055, 0.065, 8), DK], [new T.OctahedronGeometry(0.11, 0).translate(0, -1.08, 0), G]];
  for (let i = 0; i < 4; i++) L.push([new T.TorusGeometry(0.068, 0.018, 6, 12).rotateX(Math.PI / 2).translate(0, -0.88 + i * 0.16, 0), G]);
  for (const s of [-1, 1]) { L.push([new T.CylinderGeometry(0.13, 0.13, 0.06, 6).rotateX(Math.PI / 2).translate(0, 0.08, s * 0.19), G], [new T.CylinderGeometry(0.085, 0.085, 0.08, 6).rotateX(Math.PI / 2).translate(0, 0.08, s * 0.195), W]);
    for (const x of [-1, 1]) L.push([rbox(T, 0.05, 0.20, 0.04, 0.012).rotateZ(x * -0.9).translate(x * 0.32, 0.075, s * 0.185), W], [rbox(T, 0.05, 0.18, 0.04, 0.012).rotateZ(x * -0.35).translate(x * 0.52, -0.045, s * 0.185), W]); }
  return parts(T, L);
}
const LITF = (pw_ = '1.') => `bool lit_=vC.r>.95&&vC.g>.95&&vC.b>.95;if(lit_)b=(c1*1.1+c2*.7)*(${pw_});`;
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
// 하늘에서 내리꽂히는 번개들. H = [{x, z, t}]
function sky(K, H, { h = 8, w = 0.2, n = 7, Z = 1, amp = 0.17, lv = 2, lean = 1.5, order = 14, a } = {}) {
  const R = K.rnd, st = []; H.forEach((q, i) => { const tx = q.x + (R() - 0.5) * 2 * lean, tz = q.z + (R() - 0.5) * lean; for (let v = 0; v < 3; v++) for (const g of fork(R, [tx + (R() - 0.5) * 0.7, h, tz], [q.x, 0.04, q.z], { it: K.low ? 5 : 6, amp, w: w * (v ? 0.85 : 1), n: K.n(n, 4), lv: K.low ? 1 : lv, spread: 0.85, len: 0.36 })) { g.p = g.p.map((p) => [p[0], Math.max(p[1], 0.04), p[2]]); st.push({ ...g, v, t: q.t, s: (i * 0.37 + g.l * 0.13) % 1 }); } });
  volt(K, st, STRIKE(Z), { order, a });
  // 번개를 감싸는 빛기둥
  K.add(grid(K.THREE, K.n(20, 12), 5), K.mat(`attribute vec4 iA;varying vec2 q;varying float vK,vG;void main(){q=position.xy;vK=(uT-iA.z)/.30;float a=q.x*6.28318,r=${f3(w * 3.4)}*(1.+q.y*.5);vec4 m=modelViewMatrix*vec4(iA.x+cos(a)*r,.02+q.y*${f3(h)},iA.y+sin(a)*r,1.);vec3 nn=normalize(normalMatrix*vec3(cos(a),0.,sin(a)));vG=abs(dot(nn,normalize(cross(cross(normalize(m.xyz),normalMatrix*vec3(0.,1.,0.)),normalMatrix*vec3(0.,1.,0.)))));gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying float vK,vG;void main(){if(vK<0.||vK>1.)discard;float n=texture2D(tN,vec2(q.x*3.,q.y*.5+uT*3.)).a,m=texture2D(tN,vec2(q.x*7.,q.y*.25+uT*5.)).r;float fl=vK<.27?1.:vK<.36?.35:vK<.62?.8:.45;put(c0*.8+c1*(.4+n*.6)+c2*smoothstep(.62,.8,m)*.5,(.10+smoothstep(.45,.85,n*.6+m*.45)*.32)*fl*vG*vG*smoothstep(0.,.05,q.y)*(1.-vK*vK)*(1.-q.y*.75),.2);}`, { a }), { iA: H.flatMap((q) => [q.x, q.z, q.t, 0]) }, 11);
}
// 땅에 번지는 나뭇가지 모양 번개 줄기
const roots = (K, r, { arms = 7, w = 0.075, n = 5, lv = 2, a0 = 0, a1 = 6.283, y = 0.05, x = 0, z = 0, it = 5, r0 = 0.03, lim } = {}) => { const R = K.rnd, o = [], cl = (p) => { let dx = p[0] - x, dz = p[2] - z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz); if (lim) a = Math.max(-lim, Math.min(lim, a)); d = Math.min(d, r * 0.985); return [x + Math.sin(a) * d, y, z + Math.cos(a) * d]; }; arms = K.n(arms, Math.ceil(arms * 0.6)); for (let i = 0; i < arms; i++) { const full = a1 - a0 > 6, a = a0 + (a1 - a0) * (full ? (i + 0.55 * R()) / arms : arms === 1 ? 0.5 : (i + 0.15 + 0.7 * R()) / arms), d = r * (0.72 + 0.28 * R()), s = Math.sin(a), c = Math.cos(a); for (const g of fork(R, [x + s * r * r0, y, z + c * r * r0], [x + s * d, y, z + c * d], { it: K.low ? it - 1 : it, amp: 0.21, w, n: K.n(n, 3), lv: K.low ? 1 : lv, spread: 0.75, len: 0.55, flat: 0, from: 0.1, fix: lim ? cl : undefined })) o.push({ ...g, tp: 1, s: (i * 0.37 + R() * 0.2) % 1 }); } return o; };
// 꽂힌 자리에서 튀어 올라 휘어 떨어지는 전기
const crown = (K, r, n, { w = 0.06, x = 0, z = 0, hi = 0.75 } = {}) => { const R = K.rnd; return many(K.n(n, Math.ceil(n * 0.55)), (i) => { const a = (i + R()) / n * 6.283, d = r * (0.55 + 0.5 * R()), H = r * hi * (0.5 + 0.8 * R()); return { p: jag(R, many(6, (j) => { const f = j / 5; return [x + Math.cos(a) * d * f, 0.06 + H * 4 * f * (1 - f) * 0.8, z + Math.sin(a) * d * f]; }), 2, 0.22), w: w * (0.7 + 0.6 * R()), u0: 0, u1: 1, l: 0, tp: 1, s: R() }; }); };
const CROWN = `float k=T/.34;if(T<0.||k>1.)w_=0.;else{float hd=T*11.;w_=(u<hd&&u>k*1.5-.55)?(1.2-k*.7)*step(.18,hh(floor(uT*24.)+S*19.)):0.;b_=1.3-k*.6;h_=1.-k*.7;}`;
// 땅에 새겨지는 번개 자국 (가지 치는 금)
const SCAR = `vec2 z_=q*.5+vSd;float n=texture2D(tN,z_).r,m=texture2D(tN,q*1.15+vSd).a;float r=length(q),a=atan(q.x,q.y)+(n-.5)*1.9*r+vSd*40.;float s1=6.28318/9.,i1=floor(a/s1+.5),e1=abs(a-i1*s1+(m-.5)*.35)*r;float ln1=.55+.42*hh(i1+vSd*9.);float ck=(1.-smoothstep(.030*(1.-r)+.006,.030*(1.-r)+.022,e1))*step(r,ln1);float s2=6.28318/26.,i2=floor(a/s2+.5),e2=abs(a-i2*s2+(n-.5)*.5*r-(m-.5)*.3)*r;ck=max(ck,(1.-smoothstep(.008,.022,e2))*step(.30,r)*step(r,.45+.45*hh(i2+vSd*5.))*.8);`;
/* 번개가 땅에 꽂히는 순간 (여러 곳을 한 번에). H = [{x, z, t, r}] */
function impacts(K, H, { scar = 1.0, rocks = 8, arms = 7, big = 1 } = {}) {
  const T = K.THREE, R = K.rnd, iA = H.flatMap((h) => [h.x, h.z, h.t, h.r]), flat = () => new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  // 검게 탄 땅 + 주위를 밝히는 빛
  K.add(flat(), K.mat(`attribute vec4 iA;varying vec2 q;varying float vK,vSd;void main(){q=position.xz;vK=(uT-iA.z)/${f3(scar)};vSd=hh(iA.x*.7+iA.y*1.9+.3);gl_Position=projectionMatrix*modelViewMatrix*vec4(iA.x+q.x*iA.w*1.5,.03+vSd*.01,iA.y+q.y*iA.w*1.5,1.);}`,
    `varying vec2 q;varying float vK,vSd;void main(){if(vK<0.||vK>1.)discard;float r=length(q)*1.5,n=texture2D(tN,q*.6+vSd).r,m=texture2D(tN,q*1.7+vSd).a;float dk=1.-smoothstep(.35,.98,r+(n-.5)*.6),lt=exp(-r*r*2.2)*(1.-smoothstep(1.2,1.5,r)),T_=vK*${f3(scar)};float fl=T_<.075?1.:T_<.10?.3:T_<.175?.8:T_<.205?.2:T_<.265?.6:.35*(1.-vK);float gl=exp(-r*5.)*pw(1.-vK,1.3);vec3 c=vec3(.008,.009,.026)*(1.+m)+(c0*.8+c1*.9)*lt*fl+(c1*1.2+c2*.7)*gl*1.2;put(c,max(dk*.86*(1.-smoothstep(.62,1.,vK+(m-.5)*.2)),lt*fl*.55),mix(.55,.95,dk));}`), { iA }, 1);
  volt(K, H.flatMap((h) => [...roots(K, h.r * 1.06, { arms, x: h.x, z: h.z, w: 0.062 * Math.sqrt(h.r) * big })].map((g) => ({ ...g, t: h.t }))), CREEP(scar * 0.85, 8), { order: 4, glow: 5, ga: 0.3 });
  volt(K, H.flatMap((h) => crown(K, h.r, 9, { x: h.x, z: h.z, w: 0.06 * Math.sqrt(h.r) * big }).map((g) => ({ ...g, t: h.t }))), CROWN, { order: 12 });
  // 반구 전기막: 결이 있는 두꺼운 껍질
  K.add(new T.IcosahedronGeometry(1, K.low ? 3 : 4), K.mat(`attribute vec4 iA;varying vec3 vN,vV,vO;varying float vK;void main(){vO=position;vK=(uT-iA.z)/.30;float g=ez(clamp(vK,0.,1.)*1.2);vec3 p=vec3(position.x,max(position.y,0.)*.72,position.z)*iA.w*(.18+.84*g);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p+vec3(iA.x,.02,iA.y),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec3 vN,vV,vO;varying float vK;void main(){if(vK<0.||vK>1.||vO.y<0.)discard;float f=pw(1.-abs(dot(normalize(vN),normalize(vV))),2.);float n=texture2D(tN,vec2(atan(vO.x,vO.z)*.955,vO.y*.8-uT*1.5)).a,m=texture2D(tN,vO.xz*.9+vO.y*.7+uT).r;float v=1.-smoothstep(0.,.075,abs(m-.5+(n-.5)*.35));float lo=exp(-vO.y*6.);put(c0*1.2+c1*(f+n*.5)+c2*(v*1.1+lo*.6)+vec3(1.)*v*lo,(f*.55+v*.75+lo*(.35+.5*n))*pw(1.-vK,1.25),.45);}`, { side: T.FrontSide }), { iA }, 9);
  // 땅을 훑는 충격파
  K.add(grid(T, K.n(52, 30), 5), K.mat(`attribute vec4 iA;varying vec2 q;varying float vK;void main(){q=position.xy;vK=(uT-iA.z)/.42;float a=q.x*6.28318,g=ez(clamp(vK,0.,1.)*1.1),R_=iA.w*(.15+1.12*g)-q.y*iA.w*.55*(1.-g*.4);float n=texture2D(tN,vec2(q.x*5.,vK*.3)).a;gl_Position=projectionMatrix*modelViewMatrix*vec4(iA.x+cos(a)*R_,.05+(.10+n*n*.75)*iA.w*sin(3.14159*min(q.y*1.8,1.))*(1.-vK*.8),iA.y+sin(a)*R_,1.);}`,
    `varying vec2 q;varying float vK;void main(){if(vK<0.||vK>1.)discard;float n=texture2D(tN,vec2(q.x*6.,q.y*.6-uT*1.4)).a,m=texture2D(tN,vec2(q.x*12.,q.y*.4-uT*2.)).g,e=exp(-q.y*8.);float t=smoothstep(.45,.85,n*.55+m*.55);put(c0*1.1+c1*(.5+t)+c2*(e*1.+t*.5),(e*1.1+t*.7*(1.-q.y))*pw(1.-vK,1.1),.6);}`), { iA }, 5);
  bills(K, H.flatMap((h) => { const p = (y) => [h.x, y, h.z], r = h.r; return [{ k: 'star', p: p(0.3), s: [0.7 * r, 1.9 * r], t: h.t, l: 0.13 }, { k: 'star', p: p(0.3), s: [0.6 * r, 1.2 * r], t: h.t + 0.1, l: 0.1 }, { k: 'glow', p: p(0.4), s: [0.7 * r, 1.5 * r], t: h.t, l: 0.34 }, ...many(K.n(20, 9), () => ({ k: 'spark', p: p(0.15), d: pol(R() * 6.283, r * (0.4 + 0.85 * R()), 0.5 + 1.7 * R()), s: 0.034 + 0.016 * R(), t: h.t, l: 0.3 + 0.32 * R(), b: R() < 0.25 })), ...many(K.n(8, 3), (i) => ({ k: 'smoke', p: p(0.15), d: pol(i * 0.8 + R(), r * (0.45 + 0.4 * R()), 0.4 * R()), s: [0.22 * r, 0.6 * r], t: h.t + 0.04, l: 0.62 }))]; }), { g: 7, smoke: [0.07, 0.085, 0.17] });
  if (rocks) for (const h of H) { const n0 = K.group.children.length; debris(K, rockGeo(T), fling(K, K.n(rocks, Math.ceil(rocks / 2)), h.r * 1.1, { v: 6.5, s: 0.085, t0: h.t, life: 0.75, hot: 1 }).map((d) => { d[2] = Math.max(0.1, d[2]); return d; }), { base: [0.10, 0.11, 0.18], y: 0.1, g: 16, gloss: 40, spec: 0.7 }); if (h.x || h.z) K.group.children[n0].material.vertexShader = K.group.children[n0].material.vertexShader.replace('vN=normalMatrix*(R*normal);', `c.xz+=vec2(${f3(h.x)},${f3(h.z)});vN=normalMatrix*(R*normal);`); }
}
// 몸 주위를 튀는 전기 [반복]: 모양 여러 벌을 번갈아 보여 준다
const bodyArcs = (K, n, { r = 0.55, y0 = 0.15, y1 = 1.75, w = 0.055, rate = 11, order = 12, hook, ex } = {}) => { const R = K.rnd, NV = K.n(7, 4), st = []; for (let v = 0; v < NV; v++) for (let i = 0; i < K.n(Math.ceil(n * 0.55), 2); i++) { const a = R() * 6.283, sw = (0.9 + 1.5 * R()) * (R() < 0.5 ? 1 : -1), a_ = y0 + (y1 - y0) * R(), b_ = y0 + (y1 - y0) * R(), rr = r * (0.88 + 0.3 * R()), p = many(5, (j) => { const f = j / 4; return [Math.cos(a + sw * f) * rr, a_ + (b_ - a_) * f, Math.sin(a + sw * f) * rr]; }); for (const g of fork(R, p, null, { it: 2, amp: 0.24, w, n: 2, lv: 1, spread: 1, len: 0.35 })) st.push({ ...g, v, ends: g.l === 0, s: (i * 0.29) % 1 }); } if (ex) ex(st, NV, R); volt(K, st, LOOPV(NV, rate), { order, hook }); };

export const EFFECTS = {
  // ═════ 평타: 던지고 돌아오는 망치 ═════
  thn_throw: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.4, seed: 5 }, EL, GD), R = K.rnd;
    solo(K, 0.4, () => {
      ribbon(K, many(3, (i) => [i, i / 3, R(), i === 1 ? 1 : 0]).flat(), K.n(22, 12), `vec3 P(float u,vec4 A,float st){float a=mix(2.6,-.5,clamp(ez(uP*2.6)-u*.55,0.,1.)),d=.85+.16*A.x;return vec3(sin(a)*d*1.05,1.0+.10*A.x+.25*(1.-ez(uP*2.6)),cos(a)*d);}`, `.17*(1.-u)*(1.-smoothstep(.45,1.,uP))`, { frag: `float n=texture2D(tN,vec2(q.x*1.6-uT*3.,y*.5+vI*.3)).a,e=1.-smoothstep(.25,1.,y);put(a1*(.7+n*.7)+a2*e*(1.-q.x)*.8,e*(1.-q.x*.8)*(.55+.6*n),.55);` });
      bills(K, [{ k: 'star', p: [0, 1, 0.7], s: [0.3, 0.95], l: 0.15 }, ...many(K.n(14, 7), () => ({ k: 'spark', p: [0, 1, 0.6], d: [(R() - 0.5) * 1.2, 0.5 * (R() - 0.3), 0.4 + 0.8 * R()], s: 0.034, l: 0.24, b: R() < 0.4 }))], { g: 3 });
      ring(K, 0.95, { life: 0.32, h: 0.18, w: 0.4, seg: 36 });
    });
    return fin(K);
  },
  // [반복] 날아가는 망치. +Z = 나아가는 방향 (돌아올 때는 게임이 뒤집어 줌). fx.setPower(0~1) = 가속도(1스타), shock = 감전(2스타)
  thn_hammer: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1, power: 0, shock: false, seed: 7 }, EL, GD), { r: S, enemy, shock } = K.o, R = K.rnd, W = { value: K.o.power };
    solo(K, 1, () => {
      if (!K.o.bare) toy(K, hammerGeo(THREE, enemy), null, `s=${f3(0.94 * S)}*(1.+.15*uW);P.y+=.28;P.z*=1.25;c=vec3(0.,.98+.04*sin(t*9.),0.);R=rotAx(vec3(1.,0.,0.),.22)*rotAx(vec3(0.,1.,0.),-t*(17.+9.*uW))*rotAx(vec3(1.,0.,0.),1.5708);`, { gl: 70, sp: 1.3, glow: 0.25, order: 8, fs: LITF('1.+.8*uW') + `b+=c1*.10*uW;` });
      // 도는 궤적: 두꺼운 초승달 두 개
      FNF(floor(K, 1.2 * S, 1.2 * S, `float a_=a+uT*(17.+9.*uW);float f=fract(a_/3.14159),n=texture2D(tN,vec2(f*.9,r*1.6-uT)).a;float bd=smoothstep(.40,.62,r)*(1.-smoothstep(.86,1.,r+(n-.5)*.12)),tl=pw(1.-f,1.4)*smoothstep(0.,.07,f);float rm=gs((r-.86)*14.);col=c0*1.2+c1*(.35+n*.8)+c2*(rm*tl*.8)+d1*rm*tl*.7;al=bd*tl*(.45+.6*n+rm*.4)*(.85+.3*uW);oc=.6;`, { y: 0.98, order: 7 }), '');
      // 번개 꼬리: 나선 + 가운데 불꽃 같은 몸통
      { const st = [], NV = K.n(7, 4); for (let v = 0; v < NV; v++) for (let i = 0; i < 3; i++) { const a = i * 2.1 + R(), w = 0.36 * S; for (const g of fork(R, many(6, (j) => { const f = j / 5, b = a + f * 4.5; return [Math.cos(b) * w * (1 - f * 0.4), 0.98 + Math.sin(b) * w * 0.7 * (1 - f * 0.5), -f * 2.2 * S]; }), null, { it: 2, amp: 0.2, w: 0.085, n: 4, lv: 1, spread: 0.9, len: 0.3 })) st.push({ ...g, tp: 1, v, s: i * 0.31 }); } volt(K, st, LOOPV(NV, 15), { order: 9, hook: `vec3 H(vec3 p){p.z*=1.+.95*uW;return p;}`, glow: 4.6 }); }
      ribbon(K, many(3, (i) => [i, i / 3, R(), 0]).flat(), 14, `vec3 P(float u,vec4 A,float st){return vec3((A.x-1.)*.22,.94+.05*A.x,-u*(1.9+2.0*uW)*(1.-.25*abs(A.x-1.))*${f3(S)});}`, `${f3(0.42 * S)}*(1.-u*.85)*(.8+.4*uW)`, { frag: `float n=texture2D(tN,vec2(q.x*.8+uT*2.6,y*.5+vI*.37)).a,e=1.-smoothstep(.2,1.,y+(n-.5)*.5);put(c0*1.3+c1*(.3+n)+c2*smoothstep(.55,.8,n)*(1.-q.x)*.9+d1*uW*e*(1.-q.x)*.7,e*(1.-q.x*q.x)*(.35+.8*n),.6);`, order: 6 });
      bills(K, [...many(K.n(18, 9), () => ({ k: 'spark', p: [(R() - 0.5) * 0.8, 0.95, (R() - 0.5) * 0.5], d: [(R() - 0.5) * 1.1, 0.6 * (R() - 0.4), -0.9 - R()], s: 0.032, t: R(), l: 0.26 + 0.12 * R(), b: R() < 0.35 }))], { loop: 1, g: 2 });
      floor(K, 0.75 * S, 0.75 * S, `col=mix(vec3(.004,.006,.02),c1*.8,(1.-smoothstep(0.,.9,r))*.55);al=(1.-smoothstep(.25,1.,r))*.6;oc=.7;`);
      if (shock) { bodyArcs(K, 9, { r: 0.8 * S, y0: 0.6, y1: 1.35, w: 0.07, rate: 14 }); { const st = [], NV = 6; for (let v = 0; v < NV; v++) for (let i = 0; i < 2; i++) { const a = R() * 6.283, d = 0.7 + 0.4 * R(); for (const g of fork(R, [0, 0.9, 0], [Math.cos(a) * d, 0.04, Math.sin(a) * d - 0.2], { it: 4, amp: 0.22, w: 0.075, n: 3, lv: 1 })) st.push({ ...g, tp: 1, v, s: i * 0.4 }); } volt(K, st, LOOPV(NV, 13), {}); } }
      // 가속: 앞머리의 바람 가르는 충격 원뿔
      K.add(grid(THREE, K.n(26, 16), 8), K.mat(`varying vec2 q;void main(){q=position.xy;float a=q.x*6.28318,v=q.y,w=${f3(0.98 * S)}*sqrt(v)*(1.+.05*sin(uT*40.+a*3.));gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*w,.98+sin(a)*w*.75,${f3(0.95 * S)}-v*1.5,1.);}`, `varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*4.,q.y*.7-uT*3.5)).a;float e=exp(-q.y*4.);put(mix(c1,d1,.55)*(.6+n)+mix(c2,d2,.5)*(e*.7+smoothstep(.6,.8,n)*.4),(e*.65+smoothstep(.45,.8,n)*.55)*(1.-q.y)*smoothstep(.25,1.,uW),.4);}`, {}), null, 10);
    });
    for (const w of K.W) { const m = w.m.material; m.uniforms.uW = W; m.vertexShader = 'uniform float uW;' + m.vertexShader; m.fragmentShader = 'uniform float uW;' + m.fragmentShader; }
    const e = fin(K, [], true); e.setPower = (v) => { W.value = Math.min(1, Math.max(0, v)); }; return e;
  },
  // 망치에 맞은 상대. power 0~1 = 가속도, 클수록 크고 금빛
  thn_hit: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1, power: 0, life: 0.5, seed: 11 }, EL, GD), p = K.o.power, r = K.o.r * (1 + 0.45 * p), R = K.rnd;
    solo(K, 0.5, () => {
      { const st = [[], []], n = K.n(9, 6), LF = `float x=T/.34;if(T<0.||x>1.)w_=0.;else{w_=(u<T*22.&&u>x*1.7-.8)?(1.35-x)*(V<.5?step(x,.42):step(.30,x)):0.;b_=1.35-x*.6;h_=1.-x*.8;}`; for (let v = 0; v < 2; v++) for (let i = 0; i < n; i++) { const a = (i + 0.9 * R()) / n * 6.283, d = r * (i % 3 === 0 ? 0.95 + 0.4 * R() : 0.45 + 0.35 * R()), gold = i % 4 === 1 || (p > 0.5 && i % 2) ? 1 : 0; for (const g of fork(R, [0, 0.98, 0], [Math.cos(a) * d, 0.98 + Math.sin(a) * d * 0.8 + 0.15, Math.sin(a) * d * 0.55 - 0.2], { it: 4, amp: 0.2, w: 0.075 * r, n: 3, lv: 1, len: 0.4 })) st[gold].push({ ...g, v, tp: 1, s: R() }); } volt(K, st[0], LF, { order: 14 }); if (st[1].length) volt(K, st[1], LF, { order: 13, a: GD }); }
      bills(K, [{ k: 'star', p: [0, 0.98, 0], s: [0.3, 1.0 * r], l: 0.14, b: 1 }, ...many(K.n(18 + Math.round(14 * p), 9), () => ({ k: 'spark', p: [0, 0.98, 0], d: pol(R() * 6.283, r * (0.4 + 0.7 * R()), 0.9 * (R() - 0.2)), s: 0.036, l: 0.24 + 0.2 * R(), b: R() < 0.45 }))], { g: 4 });
      ring(K, r * 0.95, { life: 0.36, h: 0.3 + 0.3 * p, w: 0.5, seg: 40, a: p > 0.5 ? GD : EL });
      if (p > 0.5) volt(K, roots(K, r * 1.05, { arms: 8, n: 4, w: 0.06 }), CREEP(0.5, 12), { order: 4, a: GD });
    });
    return fin(K);
  },
  // 망치가 손으로 돌아온 순간
  thn_catch: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.45, seed: 13, power: 0 }, EL, GD), R = K.rnd, p = K.o.power;
    solo(K, 0.45, () => {
      ring(K, 1.05 + 0.4 * p, { life: 0.38, h: 0.3, w: 0.55, seg: 40 }); bodyArcs(K, 8, { r: 0.6, w: 0.06, rate: 16 });
      bills(K, [{ k: 'star', p: [0, 1, 0.45], s: [0.3, 1.1], l: 0.16, b: 1 }, ...many(K.n(16, 8), () => ({ k: 'spark', p: [0, 1, 0.4], d: pol(R() * 6.283, 0.5 + 0.6 * R(), 0.8 * R()), s: 0.034, l: 0.3, b: R() < 0.5 }))], { g: 3 });
    });
    return fin(K);
  },
  // ═════ 감전 (2스타) / 느려짐 (가젯) [반복]: 상대를 따라다닌다. slow:true = 발밑에 붙잡는 전기 고리 ═════
  thn_shock: (THREE, opt) => {
    const K = make(THREE, opt, { slow: false, seed: 17 }, EL, GD), R = K.rnd;
    solo(K, 1, () => {
      bodyArcs(K, 9, { r: 0.50, w: 0.07, rate: 10 });
      bills(K, many(K.n(12, 6), () => ({ k: 'spark', p: pol(R() * 6.283, 0.4, 0.3 + 1.3 * R()), d: pol(R() * 6.283, 0.5 * R(), 0.3 + 0.4 * R()), s: 0.028, t: R(), l: 0.3, b: R() < 0.3 })), { loop: 1, g: 3 });
      if (K.o.slow) { floor(K, 0.82, 0.82, `float n=texture2D(tN,vec2(a*.955,uT*.8)).a,m=texture2D(tN,q*1.2+uT*.1).r;float w=.80+(n-.5)*.13;float rg=1.-smoothstep(.02,.075,abs(r-w)),r2=1.-smoothstep(.01,.05,abs(r-.52+(m-.5)*.2));col=mix(vec3(.006,.010,.035),c1*1.2+c2*rg*.7,max(rg,r2*.7));al=max(.55*(1.-smoothstep(.75,.88,r)),max(rg,r2*.75));oc=.85;`);
        { const st = [], NV = 5; for (let v = 0; v < NV; v++) { for (let i = 0; i < 3; i++) { const a = i * 2.1 + R() * 2, b = a + 1; for (const g of fork(R, [Math.cos(a) * 0.72, 0.05, Math.sin(a) * 0.72], [Math.cos(b) * 0.28, 0.6 + 0.6 * R(), Math.sin(b) * 0.28], { it: 4, amp: 0.2, w: 0.06, n: 2, lv: 1 })) st.push({ ...g, tp: 1, v, s: i * 0.3 }); } st.push(...roots(K, 0.8, { arms: 4, n: 2, lv: 1, w: 0.04, it: 4 }).map((g) => ({ ...g, v }))); } volt(K, st, LOOPV(NV, 8), {}); } }
    });
    return fin(K, [], true);
  },
  // 감전 피해가 한 번 들어갈 때
  thn_tick: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.3, seed: 19 }, EL, GD), R = K.rnd;
    solo(K, 0.3, () => { bodyArcs(K, 8, { r: 0.55, w: 0.095, rate: 20 }); bills(K, [{ k: 'star', p: [0, 1, 0.3], s: [0.2, 0.75], l: 0.14 }, ...many(K.n(12, 6), () => ({ k: 'spark', p: [0, 1, 0], d: pol(R() * 6.283, 0.8 * R() + 0.2, 0.8 * R()), s: 0.03, l: 0.26, b: R() < 0.4 }))], { g: 4 }); });
    return fin(K);
  },
  // ═════ 궁극기: 망치를 치켜들면 큰 번개가 꽂히고, 주위에 번개가 연달아 내려친다 ═════
  thn_ult: (THREE, opt) => {
    const K = make(THREE, opt, { r: 3.0, n: 9, life: 2.1, seed: 23 }, EL, GD), { r, n: N } = K.o, R = K.rnd, T0 = 0.38, sr = r * 0.36;
    const H = many(N, (i) => { const a = i * 2.39996 + 0.4, d = (r - sr) * (i % 3 === 0 ? 0.62 : 0.93 + 0.07 * R()); return { x: Math.sin(a) * d, z: Math.cos(a) * d, t: T0 + 0.14 + i * 0.075, r: sr }; });
    // 전조: 먹구름 그림자와 모여드는 전기
    solo(K, 2.1, () => floor(K, r * 1.04, r * 1.04, `float n=texture2D(tN,q*.6+vec2(uT*.12,-uT*.07)).r,m=texture2D(tN,q*1.3-vec2(uT*.2,uT*.13)).a;float g=smoothstep(0.,.14,uP),f=1.-smoothstep(.74,1.,uP);float ht=exp(-max(uT-${f3(T0)},0.)*2.6)*step(${f3(T0)},uT);float w=.955-(n-.5)*.03;float rg=1.-smoothstep(.007,.022,abs(r-w)),r2=(1.-smoothstep(.005,.014,abs(r-.86)))*step(.3,fract(a*18./6.28318+uT*.25));float id=floor(a*24./6.28318),tk=step(.875,r)*step(r,.945)*step(.6,hh(id+3.))*step(.2,fract(a*24./6.28318));col=vec3(.008,.009,.030)*(1.+n*1.5)+(c0+c1)*exp(-r*3.4)*ht*.55+(c1*1.1+c2*.5)*(rg+r2*.6)+d1*tk*.9;al=max(.70*(1.-smoothstep(.95,1.,r)),max(rg,max(r2*.8,tk*.9)))*g*f;oc=.94;`));
    // 원 전체로 번지는 거대한 번개 무늬
    solo(K, 1.6, () => volt(K, roots(K, r * 0.97, { arms: 11, n: 7, lv: 2, w: 0.095, it: 6 }), CREEP(1.6, 4.2), { order: 3, glow: 5, ga: 0.36 }), T0);
    solo(K, T0, () => { { const st = []; for (let i = 0; i < K.n(11, 6); i++) { const a = i * 0.571 + R() * 0.3, d = r * (0.55 + 0.45 * R()); for (const g of fork(R, [Math.sin(a) * d, 0.06, Math.cos(a) * d], [0, 2.0, 0], { it: 5, amp: 0.2, w: 0.075, n: 4, lv: 1 })) st.push({ ...g, s: (i * 0.37) % 1 }); } volt(K, st, `float x=uP*1.5-S*.5;w_=(u<x*1.5&&u>x*1.5-.7)?.5+uP*.8:0.;h_=uP;`, {}); } ring(K, 0.3, { life: T0, h: 0.4, w: 0.6, from: r * 3 }); });
    // 망치에 꽂히는 큰 번개
    stage(K, { y: 2.05, t0: T0, L: 1.0 }, () => sky(K, [{ x: 0, z: 0, t: 0 }], { h: 6.5, w: 0.25, n: 13, Z: 1.7, amp: 0.15 }));
    stage(K, { t0: T0, L: 0.7 }, () => {
      ring(K, r, { life: 0.5, h: 0.9, w: 1.3, seg: 72 }); ring(K, r * 0.8, { t0: 0.08, life: 0.42, h: 0.4, w: 0.7, a: GD });
      bills(K, [{ k: 'star', p: [0, 2.1, 0], s: [0.8, 3.0], l: 0.2 }, { k: 'star', p: [0, 2.1, 0.01], s: [0.7, 1.9], t: 0.18, l: 0.16 }, { k: 'glow', p: [0, 1.6, 0], s: [1.2, 2.6], l: 0.5 }, ...many(K.n(34, 16), () => ({ k: 'spark', p: [0, 2.05, 0], d: pol(R() * 6.283, 0.6 + 1.6 * R(), 0.6 * (R() - 0.3)), s: 0.042, l: 0.35 + 0.25 * R(), b: R() < 0.45 }))], { g: 6 });
    });
    solo(K, 1.7, () => bodyArcs(K, 8, { r: 0.65, w: 0.07 }), T0);
    // 주위로 연달아 내려치는 번개
    solo(K, 2.1, () => { sky(K, H, { w: 0.105, n: 7 }); impacts(K, H, { rocks: 0, scar: 0.95, arms: 7 }); });
    return fin(K, [{ t: T0, kind: 'cast', x: 0, z: 0, r: 0 }, ...H.map((h) => ({ ...h, kind: 'damage' }))]);
  },
  // [반복] 궁극기 지속: 몸에 번개가 깃든 상태. 발밑 금빛 문양 + 휘감는 전기
  thn_charged: (THREE, opt) => {
    const K = make(THREE, opt, { seed: 29 }, EL, GD), R = K.rnd;
    solo(K, 1, () => {
      floor(K, 1.12, 1.12, `float a_=a+uT*.7,b_=a-uT*1.1;float n=texture2D(tN,vec2(a*.955,uT*.7)).a;float r1=1.-smoothstep(.015,.04,abs(r-.90)),r2=1.-smoothstep(.02,.07,abs(r-.60+(n-.5)*.12));float s=6.28318/8.,x=mod(a_,s)-s*.5;float ru=0.;{vec2 p=vec2(x*r*1.1,r-.76);float zg=abs(p.x-.5*(abs(fract(p.y*8.)-.5)-.25)*.5);ru=(1.-smoothstep(.015,.035,zg))*step(abs(p.y),.10);}col=mix(vec3(.006,.010,.035),c1*1.1+c2*.6*r2,r2)+(d1+d2*.4)*max(r1,ru);al=max(.5*(1.-smoothstep(.88,.94,r)),max(max(r1,ru),r2*.85));oc=.85;`);
      bodyArcs(K, 11, { r: 0.68, w: 0.075, y1: 2.0 });
      ribbon(K, many(3, (i) => [i, i / 3, R(), i === 1 ? 1 : 0]).flat(), K.n(26, 14), `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+uT*5.5-u*2.3,y=.55+A.x*.5+.18*sin(uT*3.+A.x*2.);return vec3(cos(a)*.78,y+u*.12,sin(a)*.78)+jit(u,A.x,st,8.)*.10*u;}`, `.095*(1.-u)`, { frag: `float n=texture2D(tN,vec2(q.x*1.5+uT*3.,y*.4)).a,c=1.-smoothstep(.1,.4,y),e=1.-smoothstep(.4,1.,y);put(a1*(.8+n*.5)+a2*c*(1.-q.x),e*(1.-q.x*.7),.6);`, rate: 12 });
      bills(K, many(K.n(14, 7), () => ({ k: 'spark', p: pol(R() * 6.283, 0.5 + 0.5 * R(), 0.05), d: [0, 1.1 + 0.8 * R(), 0], s: 0.032, t: R(), l: 0.45 + 0.2 * R(), b: R() < 0.5 })), { loop: 1, g: 0 });
    });
    return fin(K, [], true);
  },
  // 궁극기 동안 평타를 쏘는 손동작
  thn_call: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.4, seed: 31 }, EL, GD), R = K.rnd;
    solo(K, 0.4, () => {
      { const st = []; for (let v = 0; v < 3; v++) for (const g of fork(R, [0, 1.75, 0.2], [(R() - 0.5) * 1.2, 7.5, (R() - 0.5) * 0.8], { it: 5, amp: 0.17, w: 0.15, n: 5, lv: 1 })) st.push({ ...g, v, tp: 1, s: 0.3, t: 0.02 }); volt(K, st, STRIKE(0.8), {}); }
      bills(K, [{ k: 'star', p: [0, 1.7, 0.2], s: [0.35, 1.2], l: 0.18 }, ...many(K.n(14, 7), () => ({ k: 'spark', p: [0, 1.7, 0.2], d: pol(R() * 6.283, 0.8 * R() + 0.2, 0.6 * R()), s: 0.034, l: 0.3, b: R() < 0.5 }))], { g: 4 });
    });
    return fin(K);
  },
  // ═════ 궁극기 동안의 평타: 겨눈 자리에 번개. delay = 표시가 뜬 뒤 떨어지기까지 ═════
  thn_bolt: (THREE, opt) => {
    const D = (opt && opt.delay) ?? 0.45, K = make(THREE, opt, { r: 1.25, delay: 0.45, life: D + 1.05, seed: 37 }, EL, GD), r = K.o.r;
    if (D > 0.05) solo(K, D + 0.03, () => {
      floor(K, r, r, `float n=texture2D(tN,vec2(a*.955,uT*.9)).a;float rg=1.-smoothstep(.02,.05,abs(r-.955)),c_=1.-smoothstep(.015,.05,abs(r-mix(.93,.08,uP*uP)+(n-.5)*.05));float s=6.28318/3.,x=abs(mod(a+uT*2.5,s)-s*.5);float ar=(1.-smoothstep(.0,.03,x*r-(r-.62)*.55))*step(.62,r)*step(r,.84);col=mix(vec3(.006,.010,.035),c1*1.1+c2*.5,max(rg,c_))+(d1+d2*.3)*ar;al=max(.55*step(r,.95),max(max(rg,c_),ar))*smoothstep(0.,.15,uP);oc=.9;`);
      ribbon(K, many(K.n(6, 4), (i) => [i, i / 6, K.rnd(), 0]).flat(), 10, `vec3 P(float u,vec4 A,float st){float a=(A.y+hh(st)*.3)*6.283;return vec3(cos(a)*u*${f3(r * 0.85)},.05+.25*sin(3.14159*u),sin(a)*u*${f3(r * 0.85)})+jit(u,A.x,st,6.)*.3*u;}`, `.045*uP*(1.-u*.5)*step(.45,hh(st*2.3))`, { frag: BF });
    });
    solo(K, 1.05, () => { const H = [{ x: 0, z: 0, t: 0, r }]; sky(K, H, { w: 0.165, n: 10, Z: 1.15 }); impacts(K, H, { rocks: 16, scar: 1.0, arms: 9 }); }, D);
    return fin(K, [{ t: D, kind: 'damage', r }]);
  },
  // ═════ 1가젯: 부채꼴 번개 (+Z가 앞). r = 길이, deg = 벌어진 각도 ═════
  thn_fan: (THREE, opt) => {
    const K = make(THREE, opt, { r: 4.2, deg: 70, life: 1.25, seed: 41 }, EL, GD), { r } = K.o, A2 = (K.o.deg * Math.PI) / 360, R = K.rnd, N = K.n(7, 5);
    solo(K, 1.25, () => floor(K, r, r, `if(abs(a)>${f3(A2)}+.02)discard;float vSd=.21;float n=texture2D(tN,q*.7+vec2(0.,-uT*.3)).r,m=texture2D(tN,vec2(a*2.2,r*1.3-uT*.5)).a;float g=step(r,uP*11.),f=1.-smoothstep(.5,1.,uP),ht=pw(1.-uP,1.5);float ed=1.-smoothstep(.006,.022,(${f3(A2)}+.02-abs(a))*r),rm=1.-smoothstep(.006,.018,abs(r-.975));float ck=0.;float wv=gs((r-ez(uP*3.2))*9.);col=mix(vec3(.007,.010,.034)*(1.+n),c1*(.35+.9*ht)+c2*(ht*.6+wv*.5),ck)+(c1+c2*.3)*(ed+rm)*(.4+ht)+c1*wv*.5;al=max(.66*(1.-smoothstep(.96,1.,r)),max(ck,max(ed,rm)))*g*f*smoothstep(.04,.12,r);oc=.93;`));
    solo(K, 0.62, () => {
      // 굵은 번개 줄기와 갈래
      { const st = [], cl = (p) => { const d = Math.min(Math.hypot(p[0], p[2]), r * 0.99), a = Math.max(-A2 * 0.97, Math.min(A2 * 0.97, Math.atan2(p[0], p[2]))); return [Math.sin(a) * d, Math.max(p[1], 0.06), Math.cos(a) * d]; }; for (let v = 0; v < 3; v++) for (let i = 0; i < K.n(5, 4); i++) { const a = (i / (K.n(5, 4) - 1) - 0.5) * 2 * A2 * 0.84 + (R() - 0.5) * 0.1, d = r * (0.88 + 0.11 * R()); for (const g of fork(R, [0, 0.95, 0.5], [Math.sin(a) * d, 0.3, Math.cos(a) * d], { it: 6, amp: 0.17, w: 0.115 - 0.018 * Math.abs(i - 2), n: K.n(6, 4), lv: K.low ? 1 : 2, spread: 0.7, len: 0.4, flat: 0.5, fix: cl })) st.push({ ...g, v, t: 0.045, s: (i * 0.37) % 1 }); } volt(K, st, STRIKE(1.25), { order: 14 }); }

      // 앞으로 밀고 나가는 전기 벽
      K.add(grid(THREE, K.n(40, 22), 6), K.mat(`varying vec2 q;void main(){q=position.xy;float a=(q.x-.5)*${f3(A2 * 2)},g=ez(uP*2.2),d=${f3(r)}*(.1+.88*g)-q.y*.35;float n=texture2D(tN,vec2(q.x*3.,uT*1.2)).a;gl_Position=projectionMatrix*modelViewMatrix*vec4(sin(a)*d,.05+q.y*(.5+1.1*n)*(1.-uP*.7),cos(a)*d,1.);}`, `varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*5.,q.y*.8-uT*2.)).a,m=texture2D(tN,vec2(q.x*9.,q.y*.5-uT*3.)).r;float e=exp(-q.y*5.),v=1.-smoothstep(0.,.09,abs(m-.5));float en=smoothstep(0.,.05,q.x)*smoothstep(1.,.95,q.x);put(c0*1.3+c1*(n*1.1+v*.6)+c2*(e*.7+v*.7*(1.-q.y)),(e*.8+(n*.55+v*.5)*(1.-q.y))*(1.-smoothstep(.35,1.,uP))*en,.55);}`), null, 9);
      bills(K, [{ k: 'star', p: [0, 0.9, 0.5], s: [0.5, 1.6], l: 0.18 }, ...many(K.n(46, 22), () => { const a = (R() * 2 - 1) * A2 * 0.9, d = r * (0.25 + 0.65 * R()); return { k: 'spark', p: [Math.sin(a) * d * 0.6, 0.5, Math.cos(a) * d * 0.6], d: [Math.sin(a) * d * 0.45, 0.3 + 0.8 * R(), Math.cos(a) * d * 0.45], s: 0.04, t: 0.1 * R(), l: 0.3 + 0.22 * R(), b: R() < 0.35 }; }), ...many(K.n(14, 7), () => { const a = (R() * 2 - 1) * A2 * 0.85, d = r * (0.3 + 0.55 * R()); return { k: 'smoke', p: [Math.sin(a) * d, 0.12, Math.cos(a) * d], d: [Math.sin(a) * 0.5, 0.25, Math.cos(a) * 0.5], s: [0.25, 0.65], t: 0.08, l: 0.5 }; })], { g: 5, smoke: [0.09, 0.11, 0.20] });
    });
    solo(K, 1.15, () => volt(K, roots(K, r * 0.985, { arms: 7, n: 7, lv: 2, w: 0.075, it: 6, a0: -A2 * 0.95, a1: A2 * 0.95, lim: A2 * 0.99, r0: 0.1 }), CREEP(1.15, 9), { order: 4, glow: 5 }));
    // 남아서 튀는 전기
    solo(K, 0.75, () => { const st = [], NV = 6; for (let v = 0; v < NV; v++) for (let i = 0; i < K.n(6, 3); i++) { const a = (R() * 2 - 1) * A2 * 0.8, d = r * (0.3 + 0.6 * R()), b = R() * 6.283, c = [Math.sin(a) * d, Math.cos(a) * d], e = 0.3 + 0.35 * R(); st.push({ p: jag(R, many(5, (j) => [c[0] + Math.cos(b) * e * (j / 2 - 1), 0.05 + 0.5 * e * Math.sin(3.14159 * j / 4) * 1.6, c[1] + Math.sin(b) * e * (j / 2 - 1)]), 2, 0.22), w: 0.06, u0: 0, u1: 1, l: 0, ends: 1, v, s: R() }); } volt(K, st, LOOPV(NV, 11) + 'w_*=1.-uP;', {}); }, 0.45);
    return fin(K, [{ t: 0.06, kind: 'damage', r, deg: K.o.deg }]);
  },
  // ═════ 2가젯: 먹구름. life초 동안 떠서 비와 번개를 뿌린다. fx.hits = 번개가 꽂히는 시간·자리 ═════
  thn_cloud: (THREE, opt) => {
    const K = make(THREE, opt, { r: 2.6, life: 5, every: 0.55, h: 3.7, seed: 43 }, EL, GD), { r, life: L, every, h } = K.o, R = K.rnd, sr = r * 0.40, n = Math.max(1, Math.floor((L - 1.15) / every));
    const H = many(n, (i) => { const a = i * 2.39996 + R(), d = (r - sr) * Math.sqrt((((i * 0.618) % 1) + 0.08)); return { x: Math.sin(a) * d, z: Math.cos(a) * d, t: 0.6 + i * every, r: sr }; });
    const FL = `(${H.slice(0, 12).map((q) => `gs((uT-${f3(q.t)})*7.)`).join('+')})`;
    solo(K, L, () => {
      // 바닥: 젖은 그림자와 경계
      floor(K, r, r, `float n=texture2D(tN,q*.55+vec2(uT*.05,uT*.03)).r,m=texture2D(tN,vec2(a*.955*2.,uT*.35)).a;float g=smoothstep(0.,.45,uT),f=1.-smoothstep(uL-.45,uL,uT);float fl=${FL};float w=.955-(m-.5)*.045;float rg=1.-smoothstep(.012,.032,abs(r-w)),r2=1.-smoothstep(.006,.02,abs(r-.88+(m-.5)*.05));float dp=0.;for(int i=0;i<4;i++){float fi=float(i);vec2 c=q*3.2+fi*vec2(1.7,2.3),id=floor(c),o=fract(c)-.5;float h_=hh(id.x*7.1+id.y*13.7+fi),k=fract(uT*1.7+h_);o-=(vec2(hh(h_*9.),hh(h_*5.))-.5)*.5;dp+=(1.-smoothstep(.015,.05,abs(length(o)-k*.24)))*(1.-k)*step(.35,h_);}col=vec3(.007,.011,.036)*(1.+n*1.4)+c1*fl*.05+(c1*1.1+c2*.45)*rg+c1*r2*.6+(c1*.35+c2*.15)*dp*step(r,.85);al=max(.60*(1.-smoothstep(.93,1.,r))+.12*n*step(r,.95),max(rg,r2*.6))*g*f;oc=.94;`);
      // 구름 덩어리
      const g = new THREE.IcosahedronGeometry(1, K.low ? 3 : 5), N = K.n(26, 17), c = K.add(g, K.mat(`attribute vec4 iA;varying vec3 vN,vV,vW;varying float vS;void main(){float g=ez(clamp(uT*2.2-iA.w*.35,0.,1.)),f=1.-smoothstep(uL-.5,uL-.05-.2*iA.w,uT);float a=iA.x*6.28318+uT*.16*(iA.y>.55?1.:-1.),d=iA.y*${f3(r * 0.60)}*mix(1.7,1.,g);vec3 n=normalize(position);float w=texture2D(tN,n.xy*.42+n.z*.31+iA.z+uT*.035).r,w2=texture2D(tN,n.zy*.9+n.x*.4+iA.w-uT*.05).a;float s=${f3(r * 0.245)}*(1.18-iA.y*.62)*(.8+.4*iA.z)*g*f;vec3 o=vec3(cos(a)*d,${f3(h)}+(iA.w-.5)*.42-iA.y*.18+.06*sin(uT*1.4+iA.z*6.),sin(a)*d);vec3 p=o+n*s*(.74+.42*w+.18*w2)*vec3(1.15,.78,1.15);vW=p;vS=w*.65+w2*.35;vN=normalMatrix*n;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
        `varying vec3 vN,vV,vW;varying float vS;void main(){float n=texture2D(tN,vW.xz*.38+vW.y*.3+uT*.03).r,m=texture2D(tN,vW.xz*.8-vW.y*.5).a;float fl=min(${FL},1.3);float am=.25*pw(texture2D(tN,vec2(uT*.9,vW.x*.05)).a,3.);float lo=1.-smoothstep(-.55,.35,(vW.y-${f3(h)}));vec3 b=mix(vec3(.018,.022,.058),vec3(.105,.125,.245),smoothstep(.30,.75,vS*.7+n*.35));vec3 N=normalize(vN);vec3 c=shade(N,vV,b*(.8+.4*m),8.,.03);float v=1.-smoothstep(0.,.06,abs(m-.5+(n-.5)*.4));float pt=smoothstep(.35,.7,n);c+=(c1*.38+c2*.10)*(fl*pt*(.35+lo)+am*pt)+(c1+c2*.9)*v*fl*.9*(.3+lo);gl_FragColor=vec4(tm(c)*.86,.86);}`, { side: THREE.FrontSide }), { iA: many(N, (i) => [i * 0.618 % 1, Math.sqrt((i + 0.4) / N), R(), R()]).flat() }, 16);
      c.material.depthWrite = true;
      // 비
      ribbon(K, many(K.n(70, 32), (i) => { const a = R() * 6.283, d = r * 0.9 * Math.sqrt(R()); return [i, Math.cos(a) * d, Math.sin(a) * d, R()]; }).flat(), 1, `vec3 P(float u,vec4 A,float st){float f=fract(uT*2.1+A.w),y=mix(${f3(h - 0.3)},0.,f);return vec3(A.y,max(y-u*.55,.02),A.z-.10*u);}`, `.017*smoothstep(.25,.6,uT)*(1.-smoothstep(uL-.6,uL-.2,uT))`, { frag: `float e=1.-smoothstep(.3,1.,y);put(c1*.55+vec3(.25,.32,.5),e*.55*sin(3.14159*q.x),.4);`, order: 8 });
    });
    solo(K, L, () => { sky(K, H, { h, w: 0.10, n: 5, lean: 0.9, amp: 0.2 }); impacts(K, H, { rocks: 0, scar: 0.9, arms: 6 }); });
    solo(K, 0.5, () => { ring(K, r, { life: 0.45, h: 0.35, w: 0.8, seg: 60 }); });
    return fin(K, H.map((q) => ({ ...q, kind: 'damage' })));
  },
};
// 망치 모형만 (손에 들릴 때 씀)
export const hammerGeometry = (THREE, enemy) => { const g = hammerGeo(THREE, enemy), c = g.getAttribute('gC'); for (let i = 0; i < c.count; i++) if (c.getX(i) > 0.95 && c.getZ(i) > 0.95) c.setXYZ(i, ...(enemy ? [1, 0.35, 0.25] : [0.35, 0.72, 1])); g.setAttribute('color', c); return g; };
