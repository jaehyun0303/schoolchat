// 사이보그맨 이펙트 가운데 수트 입기와 블레이드 (나머지는 striker_vfx3d.js, three.js 0.170). 쓰는 방법은 다른 *_vfx3d.js와 같아요. 그리는 도구는 jaguar_vfx3d.js의 것을 같이 써요
// 1 = 바닥 한 칸, 앞 = +Z, 원점 = 발밑. [반복]은 끝낼 때 dispose(). 공통 옵션: enemy(상대 팀 색), low(가벼운 버전)
//   cy_tap   {}                    가슴 코어를 두드리는 순간
//   cy_suit  { mode, life }        수트가 코어에서 퍼지며 입혀지는 동안. 몸을 따라다님
//   cy_hit   { mode }              맞은 상대
//   cy_blade { len, w, wait }      에너지 블레이드 내려베기. wait초에 피해
import { TOOLS } from './jaguar_vfx3d.js';
const { C, make, stage, fin, bills, ring, floor, debris, fling, rockGeo, ribbon, toy, parts, many, f3, pol, pop, addF } = TOOLS;
const VIO = [[0.075, 0.008, 0.28], [0.6, 0.09, 1.8], [1.5, 0.75, 2.7]], MO = [C.cyan, C.ember, VIO, C.gold], WHITE = [[0.3, 0.3, 0.4], [1.4, 1.5, 1.8], [2.6, 2.7, 2.9]];
const HEXF = `float HX(vec2 p){p.x*=1.1547;vec2 i=floor(p);p.y+=.5*mod(i.x,2.);p=abs(fract(p)-.5);return abs(max(p.x*1.5+p.y,p.y*2.)-1.);}`; // 벌집 무늬
const plate = (T) => parts(T, [[new T.CylinderGeometry(1, 0.86, 0.3, 6), 0xd9ecff]]);
export const EFFECTS = {
  cy_tap: (THREE, opt) => {
    const K = make(THREE, opt, { life: 0.5, seed: 11 }, C.cyan, WHITE), R = K.rnd;
    stage(K, { L: 0.5 }, () => {
      bills(K, [{ k: 'star', p: [0, 1.16, 0.3], s: [0.35, 1.15], l: 0.32 }, { k: 'glow', p: [0, 1.16, 0.25], s: [0.3, 0.9], l: 0.45 }, ...many(K.n(20, 10), () => { const g = R() * 6.283, d = 0.5 + 0.5 * R(); return { k: 'spark', p: [0, 1.16, 0.3], d: [Math.cos(g) * d, Math.sin(g) * d * 0.8, 0.25 * R()], s: 0.026, l: 0.25 + 0.2 * R(), b: R() < 0.4 }; })], { g: 2, order: 14 });
      ring(K, 1.0, { life: 0.42, h: 0.12, w: 0.35, seg: 40, a: C.cyan });
    }); return fin(K);
  },
  cy_suit: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.9, mode: 0, seed: 17 }, MO[(opt && opt.mode) || 0], WHITE), { life: L } = K.o, R = K.rnd, fast = L < 1;
    stage(K, { L }, () => { // 사방에서 날아와 몸에 붙는 육각 갑옷 조각. 가슴 → 팔다리 → 머리 차례로 붙어요
      const n = K.n(fast ? 26 : 46, fast ? 14 : 24);
      toy(K, plate(THREE), { iA: many(n, (i) => [i / n, R(), R(), R()]).flat() }, `float d=A.x*.62,q=clamp((k-d)/.34,0.,1.),e=q*q*(3.-2.*q);float g=A.y*6.283+(1.-e)*(3.2+A.z*2.);float lim=step(.35,A.x);vec3 to=A.x<.3?vec3(cos(A.y*6.283)*.26,1.0+A.z*.35,sin(A.y*6.283)*.2):A.x<.72?vec3((A.y<.5?-1.:1.)*(.16+.3*step(.5,A.z)),.25+A.w*.8,.08):vec3(cos(A.y*6.283)*.24,1.5+A.z*.3,sin(A.y*6.283)*.24);vec3 fr=vec3(cos(g)*(1.2+A.z*.7),.3+A.w*1.9,sin(g)*(1.2+A.z*.7));c=mix(fr,to,e);s=(.045+.05*A.w)*smoothstep(0.,.18,q)*(1.-smoothstep(.93,1.,q));R=rotAx(normalize(A.yzw+.1),(1.-e)*9.);`, { gl: 60, sp: 1.4, glow: 0.25, fs: `b=mix(vec3(.25,.4,.75),c1*.8,.55);gw=.55;` });
      ribbon(K, many(K.n(6, 4), (i) => [i, i / 6, R(), i % 3 === 2 ? 1 : 0]).flat(), K.n(30, 18), `vec3 P(float u,vec4 A,float st){float t=clamp(uP*1.35-A.z*.2,0.,1.),h=clamp(t*1.25-u*.45,0.,1.),g=A.y*6.283+h*7.5*(A.w>.5?-1.:1.);float up=mod(A.x,2.)<.5?1.:-1.;float y=1.15+up*h*(up>0.?.72:1.05);return vec3(cos(g)*(.3+.3*sin(h*3.14)),y,sin(g)*(.3+.3*sin(h*3.14)));}`, `.035*sin(3.14159*u)*(1.-smoothstep(.75,1.,uP))`);
      addF(floor(K, 1.35, 1.35, `float g=ez(uP*2.2);float hx=HX(q*5.);float l=1.-smoothstep(.0,.13,hx);float w=exp(-pw((r-g*.95)*7.,2.));float o=1.-smoothstep(.7,1.,uP);col=c1*(.8+w)+c2*w*l*.5;al=(l*(.10+w*.8)+exp(-pw((r-.96)*40.,2.))*.7)*(1.-smoothstep(.85,1.,r))*step(r,g+.1)*o;oc=.35;`), HEXF);
      bills(K, [{ k: 'glow', p: [0, 1.15, 0.1], s: [0.5, 1.2], l: L * 0.7 }, ...many(K.n(fast ? 16 : 34, 12), (i) => { const g = R() * 6.283; return { k: 'spark', p: pol(g, 0.35, 0.2 + 1.5 * R()), d: pol(g + 1.2, 0.35, 0.5 * R()), s: 0.024, t: L * 0.75 * R(), l: L * 0.2 + 0.15, b: i % 3 === 0 }; })], { g: 1 });
    });
    stage(K, { t0: L * 0.86, L: L * 0.14 }, () => { bills(K, [{ k: 'star', p: [0, 1.62, 0.3], s: [0.4, 1.2], l: L * 0.14 }, { k: 'star', p: [0, 1.15, 0.3], s: [0.3, 0.9], l: L * 0.12 }], { order: 14 }); }); return fin(K);
  },
  cy_hit: (THREE, opt) => {
    const m = (opt && opt.mode) || 0, K = make(THREE, opt, { life: 0.36, seed: 37 }, MO[m], WHITE); pop(K, 0, 0, 0, { r: m > 1 ? 0.95 : 0.7, L: 0.36, b: WHITE, glow: 0, y: 0.95, n: m > 1 ? 18 : 11 });
    if (m > 1) stage(K, { L: 0.36 }, () => debris(K, rockGeo(THREE), fling(K, K.n(6, 3), 0.9, { v: 4, s: 0.06, life: 0.34 }), { y: 0.9 })); return fin(K);
  },
  cy_blade: (THREE, opt) => {
    const K = make(THREE, opt, { len: 5.2, w: 1.5, wait: 0.22, seed: 53 }, VIO, WHITE), { len: D, w, wait } = K.o, R = K.rnd; K.o.life = wait + 0.5;
    // 머리 위에서 앞으로 떨어지는 거대한 빛의 칼
    stage(K, { L: wait + 0.16 }, () => {
      const f = f3(wait), ang = `(1.-pw(clamp(uT/${f},0.,1.),2.6))*1.9`;
      for (const [k, o] of [[1, 11], [0.42, 12]]) K.add(new THREE.PlaneGeometry(1, 1, 1, 24), K.mat(`varying vec2 q;void main(){float u=position.y+.5;q=vec2(position.x*2.,u);float a=${ang};vec3 d=vec3(0.,sin(a),cos(a));float g=smoothstep(.12,.55,uT/${f});vec4 p=modelViewMatrix*vec4(vec3(0.,.55*(1.-uP*.6)+.1,0.)+d*(.45+u*${f3(D - 0.45)}*g),1.),n=modelViewMatrix*vec4(d,0.);vec3 s=normalize(cross(n.xyz,normalize(p.xyz)));p.xyz+=s*position.x*${f3(w * 0.8 * k)}*(1.-smoothstep(.78,1.,u))*smoothstep(0.,.05,u);gl_Position=projectionMatrix*p;}`, k === 1 ? `varying vec2 q;void main(){float y=abs(q.x),n=texture2D(tN,vec2(q.x*.3,q.y*1.4-uT*4.)).a;float g=1.-smoothstep(.35,1.,y+(n-.5)*.4),e=exp(-pw((y-.62)*9.,2.));float o=1.-smoothstep(${f},${f3(wait + 0.16)},uT);put(c0+c1*(.7+n*.6)+c2*e*.25,(g*.7+e*.5)*o*(.55+.45*smoothstep(0.,.5,q.y)),.75);}` : `varying vec2 q;void main(){float y=abs(q.x);float o=1.-smoothstep(${f},${f3(wait + 0.14)},uT);put(c1*.8+d1*exp(-y*y*3.)+d2*exp(-y*y*14.)*.5,(1.-smoothstep(.45,1.,y))*o,.7);}`), null, o);
    });
    stage(K, { t0: wait, L: 0.5 }, () => { // 땅에 남는 한 줄 균열과 솟는 빛
      const box = (fs, h) => { const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); return K.add(g, K.mat(`varying vec2 q;void main(){q=vec2(position.x*2.,position.z+.5);gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x*${f3(w * 1.05)},${f3(h)},(position.z+.5)*${f3(D)},1.);}`, `varying vec2 q;void main(){${fs}}`), null, 2); };
      box(`float n=texture2D(tN,vec2(q.x*.3,q.y*1.3)).a,m=texture2D(tN,vec2(q.x*.8,q.y*2.6)).r;float x=abs(q.x),z=q.y,tp=1.-smoothstep(.86,1.,z);float cr=1.-smoothstep(.04,.2,abs(q.x+(n-.5)*.5)/(tp+.05));float ed=exp(-pw((x-.95)*14.,2.)),f=pw(1.-uP,1.4),g=(1.-smoothstep(.3,1.,x))*(.4+m);put(mix(vec3(.03,.02,.06),c1*(1.+n),.35+f*.6)+c2*cr*f*1.4+d1*ed*f*.4,(g*.6+cr+ed*.65)*tp*smoothstep(0.,.04,z)*f,.8);`, 0.05);
      ribbon(K, many(K.n(15, 8), (i) => [i, (i + 0.5) / K.n(15, 8), R(), i % 4 === 0 ? 1 : 0]).flat(), 7, `vec3 P(float u,vec4 A,float st){float g=ez(uP*2.2);return vec3((A.z-.5)*${f3(w * 0.7)},u*(.6+1.3*A.z)*g,A.y*${f3(D)})+jit(u,A.x,st,4.)*.12;}`, `(.05+.07*A.z)*(1.-u)*(1.-uP)`);
      bills(K, [...many(K.n(9, 5), (i) => ({ k: 'flame', p: [(R() - 0.5) * w * 0.5, 0.15, (i + 0.5) / K.n(9, 5) * D], d: [(R() - 0.5) * 0.5, 0.5, 0], s: [0.3, 0.55], t: 0.03 * R(), l: 0.32 })), { k: 'star', p: [0, 0.3, D * 0.9], s: [0.5, 1.5], l: 0.22 }, ...many(K.n(30, 14), () => ({ k: 'spark', p: [0, 0.15, R() * D], d: [(R() - 0.5) * 2.2, 0.4 + 0.9 * R(), 0.3 * R()], s: 0.032, l: 0.28 + 0.2 * R(), b: R() < 0.35 }))], { g: 5 });
      debris(K, rockGeo(THREE), many(K.n(12, 6), () => { const s = R() < 0.5 ? -1 : 1; return [s, 0, 0.5 + 0.7 * R(), 3 + 2 * R(), 0.05 + 0.06 * R(), 0, 0.46, R()]; }), { base: [0.1, 0.09, 0.15], y: 0.1 }).position.z = 0;
    }); return fin(K, [{ t: wait }]);
  },
};
