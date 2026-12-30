// 매그네스 스킬 이펙트 (three.js 0.170). 쓰는 방법은 다른 *_vfx3d.js와 같아요. 그리는 도구는 jaguar_vfx3d.js의 것을 같이 써요
// 1 = 바닥 한 칸, 앞 = +Z, 원점 = 발밑. [반복]은 끝낼 때 dispose(). 공통 옵션: enemy(상대 팀 색), low(가벼운 버전)
//   mag_hand   { r } .flare(0~1)     [반복] 손바닥 위 자석 소용돌이. 원점 = 소용돌이 가운데
//   mag_shot   {}                    전자기파를 쏘는 순간
//   mag_pulse  { r }                 [반복] 날아가는 전자기파
//   mag_hit    { big }               맞은 상대
//   mag_grab   { r }                 [반복] 붙잡혀 떠 있는 것을 감싼 자기장. 원점 = 붙잡힌 것 가운데
//   mag_burst  { r }                 던진 것이 떨어지는 순간 (반경 r)
//   mag_crush  { life }              찌그러뜨리기. 상대를 따라다님
//   mag_gather { r, life }           고철이 모여드는 동안. 원점 = 뭉치는 자리 아래 바닥
//   mag_ball   { r }                 [반복] 굴러가는 고철 덩어리
//   mag_boom   { r }                 고철 덩어리가 흩어지는 순간
//   mag_grind  { r, life }           분쇄 자기장. 몸을 따라다님
//   mag_zap    {}                    공격 하나가 부서지는 순간 (높이 0.8)
//   mag_puppet { life }              조종당하는 상대. 몸을 따라다님
//   mag_break  {}                    보호막이 바로 깨지는 순간
import { TOOLS } from './jaguar_vfx3d.js';
const { C, make, stage, fin, bills, ring, floor, debris, fling, rockGeo, ribbon, toy, parts, rod, rbox, many, f3, pol, pop } = TOOLS;
const BLU = [[0.01, 0.07, 0.42], [0.1, 0.62, 2.1], [0.85, 1.8, 2.8]], RED = [[0.4, 0.01, 0.04], [2.2, 0.16, 0.26], [2.8, 0.95, 0.9]], VIO = [[0.12, 0.02, 0.36], [0.85, 0.26, 1.9], [1.8, 1.1, 2.7]], IRON = [0.17, 0.18, 0.23], IRON2 = [0.34, 0.36, 0.44];
// 자기력선 색: 밝은 땅 위에서도 파랑과 빨강이 또렷하게 가려 줘요
const O1 = { a: BLU, b: RED, frag: `float c=exp(-y*y*26.),g=exp(-y*y*3.5)*(1.-y);float e=.8+.2*sin(uT*50.+vI*40.);put(a1*(1.+c*.5)+a2*c*c*.28,(c+g*.75)*e,.88);` };
// 말굽자석 하나 (위로 벌어짐). 몸은 붉은색과 파란색, 끝은 은색
const horse = (T) => { const L = [], N = 14; for (let i = 0; i < N; i++) { const a = Math.PI + i / N * Math.PI, b = Math.PI + (i + 1) / N * Math.PI, p = (q) => [Math.cos(q) * 0.62, Math.sin(q) * 0.62, 0]; L.push([rod(T, p(a), p(b), 0.24, 0.24, 8), i < N / 2 ? 0xe8263a : 0x2d6bff]); } for (const s of [-1, 1]) { L.push([rod(T, [s * 0.62, 0, 0], [s * 0.62, 0.5, 0], 0.24, 0.24, 8), s < 0 ? 0xe8263a : 0x2d6bff], [rod(T, [s * 0.62, 0.5, 0], [s * 0.62, 0.8, 0], 0.245, 0.245, 8), 0xe6ebf5]); } return parts(T, L); };
// 고철 조각들: H빔, 톱니바퀴, 볼트, 찌그러진 판
const beam = (T) => parts(T, [[new T.BoxGeometry(0.7, 0.14, 2.6).translate(0, 0.33, 0), 0x9aa0b2], [new T.BoxGeometry(0.7, 0.14, 2.6).translate(0, -0.33, 0), 0x868c9e], [new T.BoxGeometry(0.16, 0.56, 2.6), 0x6b7082]]);
const gear = (T) => { const L = [[new T.TorusGeometry(0.62, 0.24, 6, 18), 0xa8acba]]; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; L.push([new T.BoxGeometry(0.34, 0.3, 0.42).translate(0.92, 0, 0).rotateZ(a), i % 2 ? 0x8d92a4 : 0x9da2b3]); } return parts(T, L); };
const bolt = (T) => parts(T, [[new T.CylinderGeometry(0.5, 0.5, 0.42, 6).translate(0, 0.6, 0), 0xc3c7d4], [new T.CylinderGeometry(0.24, 0.24, 1.3, 8).translate(0, -0.2, 0), 0x8b8fa0]]);
const plate = (T) => { const g = new T.BoxGeometry(1.7, 1.2, 0.14, 4, 3, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.sin(p.getX(i) * 3.1 + 1) * 0.14 + Math.cos(p.getY(i) * 4) * 0.1); g.computeVertexNormals(); return parts(T, [[g, 0x7e6f8e]]); };
const JUNK = [beam, gear, bolt, plate];
// 자기력선: 가운데를 감싸는 고리들
const field = (K, n, r, y, sp, w, o = {}) => ribbon(K, many(n, (i) => [i, i / n, K.rnd(), i % 2]).flat(), K.n(30, 18), `vec3 P(float u,vec4 A,float st){float g=u*4.6+uT*${f3(sp)}*(A.w>.5?-1.:1.)+A.z*6.283,b=A.y*3.1416+uT*.5;vec3 p=vec3(cos(g),sin(g),0.)*${f3(r)}*(.86+.22*A.z);p=vec3(p.x*cos(b)-p.z*sin(b),p.y,p.x*sin(b)+p.z*cos(b));float c=cos(.7*A.z),s=sin(.7*A.z);return vec3(p.x*c-p.y*s,p.x*s+p.y*c+${f3(y)},p.z)+jit(u,A.x,st,6.)*${f3(r * 0.07)};}`, `${f3(w * 1.9)}*sin(3.14159*u)${o.fade ? '*(1.-smoothstep(.7,1.,uP))*smoothstep(0.,.1,uP)' : ''}`, O1);
export const EFFECTS = {
  mag_hand: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.3, seed: 5 }, BLU, RED), { r } = K.o, gl = { value: 0 };
    toy(K, horse(THREE), null, `s=${f3(r * 0.36)};float a=t*2.2;R=rotAx(vec3(0.,1.,0.),a)*rotAx(vec3(1.,0.,0.),.5);c=vec3(0.,sin(t*2.)*${f3(r * 0.08)},0.);`, { gl: 60, sp: 1.2, glow: 0.35 });
    const disc = (rr, tilt, dir, k) => { const m = K.mat(`varying vec2 q;void main(){q=position.xz;float c=${f3(Math.cos(tilt))},s=${f3(Math.sin(tilt))};vec3 p=position*${f3(rr)};gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x*c,p.x*s,p.z,1.);}`, `uniform float uK;varying vec2 q;void main(){float r=length(q),a=atan(q.y,q.x);if(r>1.)discard;float w=a*${dir > 0 ? '1.' : '-1.'}+log(r+.08)*3.4-uT*${f3(5 * dir * dir)};float n=texture2D(tN,vec2(a*.318+r*.4,r*.5-uT*.3)).a;float s1=pw(.5+.5*sin(w*2.),3.),s2=pw(.5+.5*sin(w*2.+3.1416),3.);float m=smoothstep(.22,.42,r)*(1.-smoothstep(.72,1.,r+(n-.5)*.35));put(c1*s1*1.2+d1*s2*1.2+c2*pw(s1,5.)*.3+d2*pw(s2,5.)*.3,(s1+s2)*m*(.75+uK*.5)*(.6+n*.7),.75);}`, { u: { uK: gl } }), g = new THREE.CircleGeometry(1, K.n(36, 20)).rotateX(-Math.PI / 2); K.add(g, m, null, k); };
    disc(r * 1.15, 0.3, 1, 8); if (!K.low) disc(r * 0.95, -0.5, -1, 9);
    const n = K.n(8, 5); toy(K, parts(THREE, [[new THREE.OctahedronGeometry(1, 0).scale(0.5, 1.5, 0.25), 0x7c8296]]), { iA: many(n, (i) => [i / n, K.rnd(), K.rnd(), K.rnd()]).flat() }, `float g=A.x*6.283-t*(1.2+A.y);float d=${f3(r)}*(1.05+.3*A.z);c=vec3(cos(g)*d,(A.w-.5)*${f3(r * 1.1)}+sin(t*2.+A.y*6.)*.02,sin(g)*d);s=${f3(r * 0.13)}*(.6+.7*A.w);R=rotAx(normalize(A.yzw-.4),t*2.+A.x*9.);`, { gl: 50, sp: 1.3, glow: 0.15 });
    const e = fin(K, [], true); e.flare = (k) => { gl.value = k; e.object.scale.setScalar(1 + k * 0.55); }; return e;
  },
  mag_shot: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.32, seed: 9 }, BLU, RED), R = K.rnd;
    stage(K, { L: 0.32 }, () => {
      bills(K, [{ k: 'star', p: [0, 0.95, 0.6], s: [0.5, 1.3], l: 0.2 }, { k: 'glow', p: [0, 0.95, 0.5], s: [0.35, 0.9], l: 0.3, b: true }, ...many(K.n(16, 8), (i) => { const a = R() * 6.283; return { k: 'spark', p: [0, 0.95, 0.5], d: [Math.cos(a) * 0.5, Math.sin(a) * 0.45, 0.5 + R() * 0.6], s: 0.028, l: 0.2 + 0.1 * R(), b: i % 2 === 0 }; })], { g: 1, order: 14 });
      ribbon(K, many(4, (i) => [i, i / 4, R(), i % 2]).flat(), K.n(24, 14), `vec3 P(float u,vec4 A,float st){float g=u*6.283,e=ez(uP);return vec3(cos(g)*(.2+.5*e)*(.6+A.y*.6),.95+sin(g)*(.2+.5*e)*(.6+A.y*.6),.5+A.y*.7+e*.4);}`, `.1*(1.-uP)`, O1);
    }); return fin(K);
  },
  mag_pulse: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.42, seed: 13 }, BLU, RED), { r } = K.o, R = K.rnd;
    ribbon(K, many(K.n(6, 4), (i) => [i, i / K.n(6, 4), R(), i % 2]).flat(), K.n(30, 18), `vec3 P(float u,vec4 A,float st){float g=u*6.283,z=fract(A.y-uT*2.6),k=sin(z*3.1416);float d=${f3(r * 1.25)}*(.35+.75*z);return vec3(cos(g)*d,sin(g)*d,${f3(r * 1.3)}-z*${f3(r * 4.2)})+jit(u,A.x,st,7.)*.06*k;}`, `.115*sin(3.1416*fract(A.y-uT*2.6))`, O1);
    ribbon(K, [0, 0, 0.2, 0, 1, 0.5, 0.7, 1], K.n(24, 14), `vec3 P(float u,vec4 A,float st){float g=u*9.+uT*16.+A.y*6.283,d=${f3(r * 0.45)}*(1.-u*.4);return vec3(cos(g)*d,sin(g)*d,${f3(r * 1.4)}-u*${f3(r * 3.6)});}`, `.13*(1.-u)*smoothstep(0.,.08,u)`, O1);
    bills(K, [{ k: 'glow', p: [0, 0, r * 0.8], s: [r * 1.1, r * 1.4], l: 0.3, t: 0 }, { k: 'glow', p: [0, 0, 0], s: [r * 1.0, r * 1.3], l: 0.3, t: 0.15, b: true }, ...many(K.n(8, 4), (i) => ({ k: 'spark', p: [0, 0.06, 0], d: [(R() - 0.5) * r * 2, (R() - 0.5) * r * 2 + 0.06, -r * (2 + 2 * R())], s: 0.024, t: i * 0.04, l: 0.3, b: i % 2 === 0 }))], { loop: 0.3, g: 0, order: 13 });
    toy(K, horse(THREE), null, `s=${f3(r * 0.42)};R=mat3(1.,0.,0., 0.,0.,-1., 0.,1.,0.)*rotAx(vec3(0.,1.,0.),t*14.);c=vec3(0.,0.,${f3(r * 0.5)});`, { gl: 60, sp: 1.2, glow: 0.5 }); return fin(K, [], true);
  },
  mag_hit: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.42, big: false, seed: 21 }, BLU, RED), r = K.o.big ? 1.3 : 0.85; pop(K, 0, 0, 0, { r, L: 0.42, a: BLU, b: RED, y: 0.9, n: 16 });
    stage(K, { L: 0.4 }, () => { field(K, K.n(5, 3), r * 0.75, 0.9, 9, 0.05, { fade: 1 }); debris(K, new THREE.TetrahedronGeometry(1), fling(K, K.n(9, 5), r * 1.2, { v: 4, s: 0.07, life: 0.38, hot: 0.4 }), { base: IRON, b2: IRON2, y: 0.8, gloss: 50, spec: 1.2 }); }); return fin(K);
  },
  mag_grab: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.9, seed: 27 }, BLU, RED), { r } = K.o, R = K.rnd;
    field(K, K.n(7, 4), r, 0, 5, 0.045); const n = K.n(12, 6);
    toy(K, parts(THREE, [[new THREE.TetrahedronGeometry(1), 0x868ca0]]), { iA: many(n, (i) => [i / n, R(), R(), R()]).flat() }, `float g=A.x*6.283+t*(1.4+A.y),d=${f3(r)}*(.95+.35*A.z);c=vec3(cos(g)*d,(A.w-.5)*${f3(r * 1.5)}+sin(t*3.+A.y*6.)*.05,sin(g)*d);s=.05+.05*A.w;R=rotAx(normalize(A.yzw-.4),t*3.+A.x*9.);`, { gl: 50, sp: 1.3 });
    bills(K, many(K.n(12, 6), (i) => ({ k: i % 3 ? 'spark' : 'glow', p: pol(R() * 6.283, r * 0.7, -r * 0.7), d: [0, r * 1.4, 0], s: i % 3 ? 0.03 : r * 0.4, t: R() * 0.8, l: 0.8, b: i % 2 === 0 })), { loop: 0.8, g: 0, order: 13 }); return fin(K, [], true);
  },
  mag_burst: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.6, life: 0.95, seed: 33 }, BLU, RED), { r } = K.o, R = K.rnd;
    stage(K, { L: 0.95 }, () => {
      floor(K, r, r, `float n=texture2D(tN,q*.7).a,m=texture2D(tN,q*1.5+.3).r;float cr=1.-smoothstep(.0,.045,abs(m-.5+(n-.5)*.5));float f=pw(1.-uP,1.3),b=1.-smoothstep(.4,1.,r+(n-.5)*.4);float w=exp(-pw((r-ez(uP*2.4))*9.,2.));col=mix(vec3(.03,.03,.06),mix(c1,d1,smoothstep(-.4,.4,sin(a*2.+r*6.-uT*5.))),clamp(cr*f+w*.8,0.,1.));al=b*.7*(1.-smoothstep(.5,1.,uP))+cr*b*f+w*f+exp(-pw(abs(r-.982)*60.,2.))*f;oc=.75;`);
      bills(K, [{ k: 'star', p: [0, 0.4, 0], s: [r * 0.7, r * 1.4], l: 0.24 }, { k: 'glow', p: [0, 0.4, 0], s: [r * 0.5, r * 0.95], l: 0.4 }, ...many(K.n(14, 7), (i) => { const a = i / 14 * 6.283 * (14 / K.n(14, 7)); return { k: 'smoke', p: pol(a, r * 0.2, 0.2), d: pol(a, r * 0.55, 0.35 * R()), s: [r * 0.12, r * 0.3], t: 0.02, l: 0.6 + 0.3 * R() }; }), ...many(K.n(30, 14), (i) => ({ k: 'spark', p: [0, 0.3, 0], d: pol(R() * 6.283, r * (0.4 + 0.6 * R()), 0.3 + 1.1 * R()), s: 0.034, l: 0.35 + 0.3 * R(), b: i % 2 === 0 }))], { g: 5, smoke: [0.3, 0.28, 0.32] });
      ring(K, r, { life: 0.42, h: 0.5, w: 0.7, a: BLU }); ring(K, r * 0.72, { life: 0.36, h: 0.3, w: 0.4, a: RED, t0: 0.05 });
      debris(K, rockGeo(THREE), fling(K, K.n(18, 9), r * 0.95, { v: 6, s: 0.15, life: 0.8, hot: 0.5 }), { base: [0.2, 0.17, 0.2], b2: IRON2, y: 0.3, spec: 0.8 });
    }); return fin(K, [{ t: 0, r }]);
  },
  mag_crush: (THREE, opt) => {
    const K = make(THREE, opt, { life: 2.5, seed: 41 }, BLU, RED), L = K.o.life, R = K.rnd;
    stage(K, { L: 0.5 }, () => { // 사방에서 조여 드는 자기장과 우그러진 철판
      const n = K.n(10, 6); toy(K, plate(THREE), { iA: many(n, (i) => [i / n, R(), R(), R()]).flat() }, `float q=clamp(t/.16,0.,1.),e=q*q,o=clamp((t-.22)/.28,0.,1.);float g=A.x*6.283,d=mix(1.9,.42,e)+o*(.7+A.y);c=vec3(cos(g)*d,.35+A.z*1.1+o*(1.-o)*1.6-o*o*.6,sin(g)*d);s=(.2+.1*A.w)*(1.-smoothstep(.7,1.,o));R=rotAx(vec3(0.,1.,0.),-g+1.57)*rotAx(normalize(A.yzw-.4),o*8.);`, { gl: 45, sp: 1.2, glow: 0.12 });
      ribbon(K, many(6, (i) => [i, i / 6, R(), i % 2]).flat(), K.n(28, 16), `vec3 P(float u,vec4 A,float st){float g=u*6.283,e=clamp(uT/.18,0.,1.);float d=mix(1.7,.4,e*e)+smoothstep(.2,.5,uT)*1.1;return vec3(cos(g)*d,.15+A.y*1.6,sin(g)*d)+jit(u,A.x,st,8.)*.1;}`, `.11*(1.-smoothstep(.55,1.,uP))`, O1);
    });
    pop(K, 0, 0, 0.16, { r: 1.35, L: 0.4, a: RED, b: BLU, y: 0.85, n: 22 }); stage(K, { t0: 0.16, L: 0.6 }, () => debris(K, new THREE.TetrahedronGeometry(1), fling(K, K.n(14, 7), 1.5, { v: 5, s: 0.1, life: 0.58, hot: 0.7 }), { base: IRON, b2: IRON2, y: 0.8, gloss: 50, spec: 1.2 }));
    stage(K, { t0: 0.3, L: L - 0.3 }, () => { // 공격하지 못하는 동안 몸을 조이는 고리와 튀는 불꽃
      ribbon(K, many(3, (i) => [i, i / 3, R(), i % 2]).flat(), K.n(26, 16), `vec3 P(float u,vec4 A,float st){float g=u*6.283,b=.25*sin(uT*3.+A.y*9.);return vec3(cos(g)*.5,.4+A.y*1.05+sin(g+uT*4.*(A.w>.5?-1.:1.))*b*.5,sin(g)*.5)+jit(u,A.x,st,8.)*.07;}`, `.08*smoothstep(0.,.06,uP)*(1.-smoothstep(.9,1.,uP))`, O1);
      bills(K, many(K.n(10, 5), (i) => ({ k: 'spark', p: pol(R() * 6.283, 0.35, 0.5 + R() * 0.7), d: pol(R() * 6.283, 0.5, 0.3), s: 0.03, t: R() * 0.7, l: 0.35, b: i % 2 === 0 })), { loop: 0.7, g: 3, order: 13 });
    }); return fin(K);
  },
  mag_gather: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.5, life: 0.55, seed: 47 }, BLU, RED), { r, life: L } = K.o, R = K.rnd, Y = r + 0.1;
    stage(K, { L }, () => {
      JUNK.forEach((f, j) => { const n = K.n([5, 6, 9, 7][j], 4); toy(K, f(THREE), { iA: many(n, (i) => [(i + j * 0.27) / n, R(), R(), R()]).flat() }, `float d=A.y*.35,q=clamp((k-d)/(.98-d),0.,1.),e=q*q;float g=A.x*6.283+(1.-e)*2.6;float D=mix(${f3(r * 3)}+A.z*1.6,${f3(r * 0.5)}*A.w,e);c=vec3(cos(g)*D,mix(.15+A.w*.5,${f3(Y)}+(A.z-.5)*${f3(r * 0.9)},smoothstep(0.,.8,q)),sin(g)*D);s=${f3(r * [0.26, 0.3, 0.17, 0.3][j])}*(.75+.5*A.w)*smoothstep(0.,.12,k);R=rotAx(normalize(A.yzw-.45),q*9.+A.x*7.);`, { gl: 45, sp: 1.1, glow: 0.12 }); });
      floor(K, r * 2, r * 2, `float w=a*3.+log(r+.06)*4.+uT*14.;float s=pw(.5+.5*sin(w),4.),n=texture2D(tN,vec2(a*.318,r*.6+uT)).a;col=mix(c1,d1,step(.5,fract((w+1.57)/12.566)))*(1.+s);al=s*(1.-smoothstep(.5,1.,r))*smoothstep(.05,.25,r)*(.5+n)*smoothstep(0.,.2,uP);oc=.8;`);
      ribbon(K, many(K.n(8, 5), (i) => [i, i / 8, R(), i % 2]).flat(), K.n(26, 14), `vec3 P(float u,vec4 A,float st){float g=A.y*6.283+u*2.6+uT*7.,d=mix(${f3(r * 2.4)},.15,u);return vec3(cos(g)*d,mix(.2+A.z*.6,${f3(Y)},u*u*(3.-2.*u)),sin(g)*d)+jit(u,A.x,st,5.)*.14*(1.-u);}`, `.15*sin(3.1416*u)*smoothstep(0.,.25,uP)`, O1);
      bills(K, [{ k: 'glow', p: [0, Y, 0], s: [0.2, r * 1.2], l: L }, { k: 'star', p: [0, Y, 0], s: [r * 0.6, r * 1.9], t: L * 0.72, l: L * 0.28 }, ...many(K.n(22, 10), (i) => { const a = R() * 6.283; return { k: 'spark', p: pol(a, r * 1.9, 0.3), d: [-Math.cos(a) * r * 1.7, Y - 0.4, -Math.sin(a) * r * 1.7], s: 0.03, t: L * 0.6 * R(), l: L * 0.4, b: i % 2 === 0 }; })], { g: 0, order: 13 });
    }); return fin(K, [{ t: L }]);
  },
  mag_ball: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.5, seed: 59 }, BLU, RED), { r } = K.o, R = K.rnd, Y = r * 0.92, roll = `mat3 W=rotAx(vec3(1.,0.,0.),t*${f3(9.5 / r)});`;
    toy(K, (() => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.86 + 0.09 * Math.sin(x * 7 + y * 5) + 0.07 * Math.cos(z * 8 - x * 4); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return parts(THREE, [[g, 0x565b6c]]); })(), null, `${roll}s=${f3(r * 0.8)};c=vec3(0.,${f3(Y)},0.);R=W;`, { gl: 30, sp: 0.9, glow: 0.06, fs: `float n=texture2D(tN,vO.xy*.7+vO.z*.3).a;b*=.6+n*.9;float cr=1.-smoothstep(0.,.05,abs(n-.5));b+=mix(c1,d1,step(0.,vO.x))*cr*.7;` });
    JUNK.forEach((f, j) => { const n = K.n([9, 9, 14, 11][j], [5, 5, 7, 6][j]); toy(K, f(THREE), { iA: many(n, (i) => { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.4 + j; return [Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y), R()]; }).flat() }, `${roll}vec3 d=normalize(A.xyz);c=vec3(0.,${f3(Y)},0.)+W*(d*${f3(r * 0.8)});s=${f3(r * [0.24, 0.27, 0.17, 0.3][j])}*(.8+.45*A.w);R=W*rotAx(normalize(vec3(A.y,A.z,A.x)+.1),A.w*6.283);`, { gl: 45, sp: 1.2, glow: 0.1 }); });
    field(K, K.n(6, 4), r * 1.06, Y, 7, 0.07); floor(K, r * 1.1, r * 1.1, `al=(1.-smoothstep(.2,1.,r))*.5;col=vec3(.02,.02,.05);`);
    bills(K, [...many(K.n(12, 6), (i) => ({ k: 'smoke', p: [(R() - 0.5) * r * 1.4, 0.15, -r * 0.3], d: [(R() - 0.5) * r, 0.5 * R(), -r * (1 + R())], s: [r * 0.16, r * 0.42], t: R() * 0.5, l: 0.5 })), ...many(K.n(16, 8), (i) => ({ k: 'spark', p: [(R() - 0.5) * r, 0.1, 0], d: [(R() - 0.5) * r * 1.6, 0.3 + 0.8 * R(), -r * (1 + 1.3 * R())], s: 0.036, t: R() * 0.5, l: 0.45, b: i % 2 === 0 }))], { loop: 0.5, g: 3, smoke: [0.36, 0.32, 0.32] }); return fin(K, [], true);
  },
  mag_boom: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.5, life: 1.0, seed: 61 }, BLU, RED), { r } = K.o, R = K.rnd, RR = r * 1.5;
    stage(K, { L: 1 }, () => {
      JUNK.forEach((f, j) => { const n = K.n([5, 5, 8, 6][j], 3); toy(K, f(THREE), { iA: many(n, (i) => [(i + j * 0.3) / n, R(), R(), R()]).flat() }, `float e=1.-pw(1.-k,2.2),g=A.x*6.283,d=${f3(r * 0.5)}+e*${f3(RR)}*(.5+.6*A.y);float v=3.+4.*A.z;c=vec3(cos(g)*d,max(.12,${f3(r)}+v*t-9.*t*t),sin(g)*d);s=${f3(r * [0.24, 0.27, 0.16, 0.3][j])}*(.75+.5*A.w)*(1.-smoothstep(.72,1.,k));R=rotAx(normalize(A.yzw-.45),e*11.+A.x*7.);`, { gl: 45, sp: 1.1, glow: 0.1 }); });
      bills(K, [{ k: 'star', p: [0, r * 0.7, 0], s: [r, r * 2.1], l: 0.26 }, { k: 'glow', p: [0, r * 0.6, 0], s: [r * 0.7, r * 1.5], l: 0.45, b: true }, ...many(K.n(14, 7), () => { const a = R() * 6.283; return { k: 'smoke', p: pol(a, r * 0.3, 0.3), d: pol(a, r * 0.8, 0.5 * R()), s: [r * 0.2, r * 0.42], l: 0.7 + 0.25 * R() }; }), ...many(K.n(34, 16), (i) => ({ k: 'spark', p: [0, r * 0.6, 0], d: pol(R() * 6.283, RR * (0.5 + 0.6 * R()), 0.4 + 1.2 * R()), s: 0.04, l: 0.4 + 0.35 * R(), b: i % 2 === 0 }))], { g: 5, smoke: [0.32, 0.3, 0.34] });
      ring(K, RR, { life: 0.5, h: 0.6, w: 0.8, a: BLU }); ring(K, RR * 0.7, { life: 0.42, h: 0.4, w: 0.5, a: RED, t0: 0.06 });
    }); return fin(K);
  },
  mag_grind: (THREE, opt) => {
    const K = make(THREE, opt, { r: 7, life: 1.2, seed: 67 }, BLU, RED), { r, life: L } = K.o, R = K.rnd;
    stage(K, { L }, () => {
      floor(K, r, r, `float o=smoothstep(0.,.08,uP)*(1.-smoothstep(.82,1.,uP));float w=a*6.+r*9.-uT*9.;float s=pw(.5+.5*sin(w),6.),n=texture2D(tN,vec2(a*.955,r*.8-uT*.6)).a;float p=fract(r*2.2-uT*1.7);float wv=pw(p,8.)*(1.-smoothstep(.9,1.,p));float t2=step(0.,sin(a*3.-uT*5.));float ln=exp(-pw(abs(r-.985)*90.,2.));float te=exp(-pw(abs(r-.955)*50.,2.))*step(.5,fract(a*7.64+uT*1.6));col=mix(c1,d1,t2)*(1.+wv)+mix(c2,d2,t2)*(ln+te)*.4;al=((s*.3*n+wv*.5)*smoothstep(.08,.3,r)+ln*.9+te*.8)*step(r,1.)*o;oc=.8;`);
      const n = K.n(18, 9); toy(K, gear(THREE), { iA: many(n, (i) => [i / n, R(), R(), R()]).flat() }, `float e=ez(k*4.),o=smoothstep(0.,.1,k)*(1.-smoothstep(.85,1.,k));float lane=mod(floor(A.x*${n}.+.5),2.);float g=A.x*6.283+t*(lane>.5?-1.7:1.7),d=${f3(r)}*(lane>.5?.55:.93)*e;c=vec3(cos(g)*d,.55+.35*sin(t*4.+A.y*6.),sin(g)*d);s=(.24+.14*A.z)*o;R=rotAx(vec3(1.,0.,0.),1.57)*rotAx(vec3(0.,0.,1.),t*(lane>.5?9.:-9.));`, { gl: 50, sp: 1.3, glow: 0.18 });
      ribbon(K, many(K.n(8, 4), (i) => [i, i / 8, R(), i % 2]).flat(), K.n(34, 18), `vec3 P(float u,vec4 A,float st){float g=A.y*6.283+u*2.1+uT*(A.w>.5?-3.:3.),d=${f3(r * 0.97)}*ez(uP*4.);return vec3(cos(g)*d,.25+1.2*sin(u*3.1416)*A.z,sin(g)*d)+jit(u,A.x,st,9.)*.2;}`, `.17*sin(3.1416*u)*(1.-smoothstep(.85,1.,uP))`, O1);
      field(K, K.n(5, 3), 0.85, 0.95, 8, 0.05, { fade: 1 });
      bills(K, [{ k: 'star', p: [0, 1, 0], s: [0.8, 2.4], l: 0.3 }, ...many(K.n(26, 12), (i) => { const a = R() * 6.283, d = r * (0.3 + 0.65 * R()); return { k: 'spark', p: pol(a, d, 0.2), d: pol(a + 1.6, 1.2, 0.8 * R()), s: 0.036, t: R() * L * 0.7, l: 0.4, b: i % 2 === 0 }; })], { g: 2, order: 13 });
    }); return fin(K);
  },
  mag_zap: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.4, seed: 71 }, BLU, RED); pop(K, 0, 0, 0, { r: 0.75, L: 0.34, a: BLU, b: RED, y: 0.8, n: 12, glow: 0, rg: 0 });
    stage(K, { L: 0.4 }, () => debris(K, new THREE.TetrahedronGeometry(1), fling(K, K.n(9, 5), 0.9, { v: 3.4, s: 0.065, life: 0.38, hot: 0.8 }), { base: IRON2, y: 0.8, gloss: 50, spec: 1.2 })); return fin(K);
  },
  mag_puppet: (THREE, opt) => {
    const K = make(THREE, opt, { life: 2.8, seed: 73 }, BLU, RED), L = K.o.life, R = K.rnd;
    stage(K, { L }, () => { // 하늘에서 내려온 자력 실, 머리 위에서 도는 자석
      ribbon(K, many(K.n(5, 4), (i) => [i, i / 5, R(), i % 2]).flat(), K.n(22, 14), `vec3 P(float u,vec4 A,float st){float g=A.y*6.283+uT*1.2;vec3 b=vec3(cos(g)*.42,.55+.7*A.z,sin(g)*.42),h=vec3(cos(g)*.12,2.45,sin(g)*.12);return mix(b,h,u)+jit(u,A.x,st,6.)*.1*sin(u*3.1416);}`, `.07*smoothstep(0.,.06,uP)*(1.-smoothstep(.92,1.,uP))`, O1);
      toy(K, horse(THREE), null, `s=.3*smoothstep(0.,.05,k)*(1.-smoothstep(.95,1.,k));c=vec3(0.,2.72+.06*sin(t*4.),0.);R=rotAx(vec3(0.,1.,0.),t*3.)*rotAx(vec3(1.,0.,0.),3.1416);`, { gl: 60, sp: 1.3, glow: 0.4 });
      floor(K, 0.85, 0.85, `float o=smoothstep(0.,.05,uP)*(1.-smoothstep(.93,1.,uP));float s=step(0.,sin(a*2.+uT*4.));col=mix(c1,d1,s)*1.3;al=(exp(-pw(abs(r-.86)*16.,2.))*step(.35,fract(a*1.91+uT*.8))+exp(-pw(abs(r-.62)*20.,2.))*.6)*o;oc=.85;`);
      bills(K, many(K.n(8, 4), (i) => ({ k: 'spark', p: pol(R() * 6.283, 0.45, 0.4), d: [0, 1.3, 0], s: 0.026, t: R() * 0.8, l: 0.6, b: i % 2 === 0 })), { loop: 0.8, g: 0, order: 13 });
    }); return fin(K);
  },
  mag_break: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.7, seed: 79 }, BLU, VIO), R = K.rnd; pop(K, 0, 0, 0, { r: 1.5, L: 0.5, a: BLU, b: VIO, y: 0.9, n: 20 });
    stage(K, { L: 0.7 }, () => debris(K, new THREE.CylinderGeometry(1, 1, 0.12, 6), fling(K, K.n(18, 10), 1.7, { v: 5, s: 0.17, life: 0.68, hot: 1.4, min: 0.5 }), { base: [0.35, 0.6, 1.0], y: 0.9, gloss: 60, spec: 1.6 })); return fin(K);
  },
};
