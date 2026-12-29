// 사이보그맨 스킬 이펙트 (three.js 0.170). 쓰는 방법은 다른 *_vfx3d.js와 같아요. 그리는 도구는 jaguar_vfx3d.js의 것을 같이 써요
// 1 = 바닥 한 칸, 앞 = +Z, 원점 = 발밑. [반복]은 끝낼 때 dispose(). 공통 옵션: enemy(상대 팀 색), low(가벼운 버전)
//   cy_tap   {}                    가슴 코어를 두드리는 순간
//   cy_suit  { mode, life }        수트가 코어에서 퍼지며 입혀지는 동안. 몸을 따라다님
//   cy_shot  { mode }              포구 불꽃 (0 레이저, 1 로켓)
//   cy_laser { s }        [반복]   짧은 레이저. 원점 = 레이저 한가운데
//   cy_rocket {}          [반복]   날아가는 로켓
//   cy_hit   { mode }              맞은 상대
//   cy_boom  { r, big }            폭발. 바깥 끝 = r
//   cy_fall  { r, fly }            하늘에서 떨어지는 로켓. fly초 뒤에 터짐
//   cy_fuse  { r, wait }           벗어 둔 수트가 터지기 전 바닥 표시
//   cy_blade { len, w, wait }      에너지 블레이드 내려베기. wait초에 피해
//   cy_burst { r, wait }           에너지 방출. wait초에 피해
//   cy_smash { at, r, wait }       해머 내려찍기. 앞으로 at칸, wait초에 피해
import { TOOLS } from './jaguar_vfx3d.js';
const { C, make, stage, fin, bills, boom, ring, floor, debris, fling, rockGeo, ribbon, plasma, toy, parts, rod, rbox, many, f3, pol, pop, addF, SCORCH } = TOOLS;
const VIO = [[0.075, 0.008, 0.28], [0.6, 0.09, 1.8], [1.5, 0.75, 2.7]], MO = [C.cyan, C.ember, VIO, C.gold], WHITE = [[0.3, 0.3, 0.4], [1.4, 1.5, 1.8], [2.6, 2.7, 2.9]], SMOKE = [0.1, 0.1, 0.13];
const HEXF = `float HX(vec2 p){p.x*=1.1547;vec2 i=floor(p);p.y+=.5*mod(i.x,2.);p=abs(fract(p)-.5);return abs(max(p.x*1.5+p.y,p.y*2.)-1.);}`; // 벌집 무늬
const plate = (T) => parts(T, [[new T.CylinderGeometry(1, 0.86, 0.3, 6), 0xd9ecff]]);
const rocketGeo = (T, k = 1) => { // 앞 = +Z
  const L = [[rod(T, [0, 0, -0.42], [0, 0, 0.2], 0.13, 0.15, 14), 0xf4f1e6], [rod(T, [0, 0, 0.2], [0, 0, 0.55], 0.15, 0.015, 14), 0xe8402c], [rod(T, [0, 0, 0.02], [0, 0, 0.09], 0.158, 0.158, 14), 0xff9a1e], [rod(T, [0, 0, -0.5], [0, 0, -0.4], 0.1, 0.125, 12), 0x2a3040]];
  for (let i = 0; i < 4; i++) { const g = rbox(T, 0.03, 0.22, 0.24, 0.008); g.translate(0, 0.2, -0.38); g.rotateZ(i * Math.PI / 2 + Math.PI / 4); L.push([g, 0x2f7d55]); } const g = parts(T, L); g.scale(k, k, k); return g;
};
// 폭발 한 벌: 불덩이 + 그을음 + 충격파 + 파편
function blow(K, r, L, { a, b, big = 0 } = {}) {
  floor(K, r * 1.1, r * 1.1, SCORCH, { a }); ring(K, r * 1.05, { life: L * 0.6, h: 0.55 + big * 0.4, w: 0.9, a }); if (big) ring(K, r * 0.8, { t0: 0.09, life: L * 0.55, h: 0.9, w: 0.6, a: b, y: 0.3 });
  bills(K, boom(K, r, L, { n: big ? 18 : 12, core: big ? 9 : 6, sparks: big ? 38 : 22, b: b ? 0.35 : 0, hi: 1 + big * 0.3 }), { a, b, smoke: SMOKE, g: 4 });
  debris(K, rockGeo(K.THREE), fling(K, K.n(big ? 16 : 9), r, { v: 5 + big * 2, s: 0.1 + big * 0.03, life: L * 0.95 }), { a, base: [0.1, 0.12, 0.18], b2: [0.22, 0.24, 0.3] });
}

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
  cy_shot: (THREE, opt) => {
    const m = (opt && opt.mode) || 0, K = make(THREE, opt, { life: m ? 0.55 : 0.24, seed: 23 }, m ? C.ember : C.cyan, WHITE), R = K.rnd, y = 1.12, z = 0.85, x = -0.2;
    stage(K, { L: K.o.life }, () => {
      const X = [{ k: 'star', p: [x, y, z], s: [0.25, m ? 0.95 : 0.7], l: 0.16 }, { k: 'glow', p: [x, y, z], s: [0.3, 0.75], l: 0.2 }, ...many(K.n(m ? 14 : 8, 5), () => ({ k: 'spark', p: [x, y, z], d: [(R() - 0.5) * 0.7, (R() - 0.4) * 0.6, 0.5 + 0.7 * R()], s: 0.026, l: 0.14 + 0.1 * R(), b: R() < 0.4 }))];
      if (m) for (let i = 0; i < K.n(9, 5); i++) { const g = i * 2.4; X.push({ k: i % 3 ? 'smoke' : 'fire', p: [x, y, i % 2 ? z : -0.35], d: [Math.cos(g) * 0.35, 0.2 * Math.sin(g) + 0.15, i % 2 ? 0.35 : -0.8], s: [0.12, 0.42], t: 0.02 * R(), l: 0.3 + 0.22 * R() }); }
      bills(K, X, { smoke: [0.3, 0.3, 0.34], g: 1.5 }); ring(K, m ? 0.9 : 0.55, { life: 0.22, h: 0.05, w: 0.25, seg: 28 });
    }); return fin(K);
  },
  cy_laser: (THREE, opt) => {
    const K = make(THREE, opt, { s: 1, seed: 29 }, C.cyan, WHITE), s = K.o.s, R = K.rnd;
    stage(K, { L: 1 }, () => {
      ribbon(K, [0, 0, 0, 0, 1, 1, 0, 1], 8, `vec3 P(float u,vec4 A,float st){return vec3(0.,0.,(-.95+u*1.6)*${f3(s)});}`, `(A.y>.5?.10:.25)*${f3(s)}*(1.+.08*sin(uT*70.))`, { frag: `float e=smoothstep(0.,.45,q.x)*smoothstep(1.,.93,q.x),c=exp(-y*y*(vB>.5?3.:30.)),g=exp(-y*y*5.)*(1.-y);if(vB>.5)put(c2*1.2,c*e*(1.-y*y),.8);else put(c1*1.3+c2*c*.5,(c*.8+g*.8)*e,.35);` });
      bills(K, [{ k: 'glow', p: [0, 0.05, 0.55 * s], s: 0.3 * s, l: 0.3 }, ...many(K.n(6, 3), () => ({ k: 'spark', p: [(R() - 0.5) * 0.1, 0.06, -0.3], d: [(R() - 0.5) * 0.3, (R() - 0.3) * 0.2, -0.8], s: 0.022, t: R(), l: 0.2 }))], { loop: 1, g: 0 });
    }); return fin(K, [], true);
  },
  cy_rocket: (THREE, opt) => {
    const K = make(THREE, opt, { seed: 31 }, C.ember, WHITE), R = K.rnd;
    stage(K, { L: 1 }, () => {
      toy(K, rocketGeo(THREE, 0.95), null, `R=rotAx(vec3(0.,0.,1.),t*7.);c=vec3(0.,.95+.02*sin(t*30.),0.);`, { gl: 60, sp: 0.9 });
      bills(K, [...many(K.n(8, 5), () => ({ k: 'flame', p: [0, 0.95, -0.5], d: [(R() - 0.5) * 0.08, (R() - 0.5) * 0.08, -0.75], s: [0.2, 0.05], t: R(), l: 0.16 })), { k: 'glow', p: [0, 0.95, -0.55], s: 0.42, l: 0.3 }, ...many(K.n(12, 6), () => ({ k: 'smoke', p: [0, 0.95, -0.75], d: [(R() - 0.5) * 0.25, 0.15 + 0.15 * R(), -2.2], s: [0.1, 0.34], t: R(), l: 0.5 })), ...many(K.n(8, 4), () => ({ k: 'spark', p: [0, 0.95, -0.55], d: [(R() - 0.5) * 0.4, (R() - 0.5) * 0.3, -1.3], s: 0.025, t: R(), l: 0.26 }))], { loop: 1, g: 1, smoke: [0.42, 0.42, 0.46] });
      floor(K, 0.55, 0.8, `col=c1;al=exp(-r*r*4.)*(1.-r)*.4;oc=.1;`);
    }); return fin(K, [], true);
  },
  cy_hit: (THREE, opt) => {
    const m = (opt && opt.mode) || 0, K = make(THREE, opt, { life: 0.36, seed: 37 }, MO[m], WHITE); pop(K, 0, 0, 0, { r: m > 1 ? 0.95 : 0.7, L: 0.36, b: WHITE, glow: 0, y: 0.95, n: m > 1 ? 18 : 11 });
    if (m > 1) stage(K, { L: 0.36 }, () => debris(K, rockGeo(THREE), fling(K, K.n(6, 3), 0.9, { v: 4, s: 0.06, life: 0.34 }), { y: 0.9 })); return fin(K);
  },
  cy_boom: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.6, big: 0, seed: 41 }, C.ember, C.cyan), { r, big } = K.o; K.o.life = big ? 1.05 : 0.75; stage(K, { L: K.o.life }, () => blow(K, r, K.o.life, { a: C.ember, b: big ? C.cyan : undefined, big: big ? 1 : 0 }));
    if (big) stage(K, { L: 0.9 }, () => debris(K, plate(THREE), fling(K, K.n(18, 9), r * 0.95, { v: 7, s: 0.13, life: 0.88, hot: 0.7 }), { base: [0.03, 0.1, 0.42], b2: [0.35, 0.4, 0.5], gloss: 60, spec: 1.1, y: 1 })); return fin(K);
  },
  cy_fall: (THREE, opt) => {
    const K = make(THREE, opt, { r: 1.5, fly: 0.6, seed: 43 }, C.ember, C.gold), { r, fly } = K.o; K.o.life = fly + 0.7;
    stage(K, { L: fly }, () => {
      floor(K, r, r, `float g=1.-uP*.55;float rm=exp(-pw(abs(r-.96)*34.,2.)),in_=exp(-pw(abs(r-g)*22.,2.)),x=min(abs(q.x),abs(q.y));float cr=(1.-smoothstep(.02,.035,x))*step(.3,r)*step(r,.75);col=c1*(1.+.4*sin(uT*30.))+c2*in_*.5;al=max(max(rm,in_*.8),max(cr*.7,.16+uP*.16))*smoothstep(0.,.1,uP)*step(r,1.);oc=.5;`);
      toy(K, rocketGeo(THREE, 1.35), null, `float q=k*k*.45+k*.55;c=vec3(-.9,9.5,-1.4)*(1.-q)+vec3(0.,.35,0.);R=rotAx(normalize(vec3(9.,-0.4,0.)),1.42);`, { gl: 60, sp: 0.9 });
      ribbon(K, [0, 0, 0, 0, 1, 0, 0, 1], 12, `vec3 P(float u,vec4 A,float st){float k=clamp(uP-u*.32,0.,1.),q=k*k*.45+k*.55;return vec3(-.9,9.5,-1.4)*(1.-q)+vec3(0.,1.05,0.);}`, `(A.w>.5?.09:.26)*(1.-u)`, { frag: `float c=exp(-y*y*9.),n=texture2D(tN,vec2(q.x*1.5-uT*3.,y*.3)).a;put(a1*(.8+n)+a2*c*.8,c*(1.-q.x)*(.5+n)*smoothstep(0.,.06,uP),.4);` });
    });
    stage(K, { t0: fly, L: 0.7 }, () => blow(K, r, 0.7, { a: C.ember, b: C.gold })); return fin(K, [{ t: fly, r }]);
  },
  cy_fuse: (THREE, opt) => {
    const K = make(THREE, opt, { r: 3, wait: 0.7, seed: 47 }, C.ember, C.cyan), { r, wait } = K.o; K.o.life = wait;
    stage(K, { L: wait }, () => {
      addF(floor(K, r, r, `float bl=.5+.5*sin(uT*(16.+uP*46.));float rm=exp(-pw(abs(r-.975)*48.,2.)),f=exp(-pw(abs(r-uP)*16.,2.));float l=1.-smoothstep(0.,.12,HX(q*7.));col=c1*(1.+bl*.5)+c2*(rm*bl+f*.4);al=max(rm,max(f*.7,(.12+.16*bl*uP)+l*.22*uP))*step(r,1.)*smoothstep(0.,.12,uP);oc=.5;`), HEXF);
      bills(K, [{ k: 'glow', p: [0, 1.1, 0.1], s: [0.4, 1.5], l: wait * 1.6 }, ...many(K.n(16, 8), () => { const g = K.rnd() * 6.283; return { k: 'spark', p: pol(g, 1.4, 0.4 + 1.4 * K.rnd()), d: pol(g, -1.1, 0.2), s: 0.028, t: wait * 0.6 * K.rnd(), l: wait * 0.4 }; })], { g: 0 });
    }); return fin(K, [{ t: wait, r }]);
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
  cy_burst: (THREE, opt) => {
    const K = make(THREE, opt, { r: 4, wait: 0.3, seed: 59 }, VIO, C.cyan), { r, wait } = K.o, R = K.rnd; K.o.life = wait + 0.75;
    stage(K, { L: wait }, () => { plasma(K, 0.55, { y: 1.0, sp: 3 }); addF(floor(K, r, r, `float rm=exp(-pw(abs(r-.975)*50.,2.)),f=exp(-pw(abs(r-(1.-uP))*14.,2.));col=c1+c2*rm*.4;al=max(rm*.8,f*.5)*step(r,1.)*smoothstep(0.,.2,uP);oc=.4;`), HEXF); bills(K, many(K.n(24, 12), () => { const g = R() * 6.283; return { k: 'spark', p: pol(g, 2.2, 0.2 + 1.8 * R()), d: pol(g, -2.0, 0.3), s: 0.034, t: wait * 0.3 * R(), l: wait * 0.7, b: R() < 0.4 }; }), { g: 0 }); });
    stage(K, { t0: wait, L: 0.75 }, () => {
      for (const [k, s] of [[1, 0], [0.8, 0.06]]) addF(K.add(new THREE.SphereGeometry(1, K.n(40, 24), K.n(18, 12), 0, Math.PI * 2, 0, Math.PI / 2), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;float g=ez((uP-${f3(s)})*2.4);vec3 p=position*vec3(1.,.62,1.)*${f3(r * k)}*(.12+.88*g);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){float a=atan(vO.x,vO.z),h=asin(clamp(vO.y,0.,1.));float f=1.-abs(dot(normalize(vN),normalize(vV)));float hx=1.-smoothstep(0.,.14,HX(vec2(a*3.82,h*4.6)));float n=texture2D(tN,vec2(a*.4775,h*.6-uT*.5)).a;float o=pw(1.-uP,1.5);put(c0+c1*(.6+n)+c2*(pw(f,4.)*.8+hx*.5)+d1*hx*.25,(pw(f,2.4)*.9+hx*(.18+n*.35)+exp(-h*7.)*.7)*o,.45);}`), null, 8), HEXF);
      ring(K, r, { life: 0.6, h: 0.8, w: 1.4 }); ring(K, r * 0.72, { t0: 0.1, life: 0.55, h: 0.5, w: 0.9, a: C.cyan });
      ribbon(K, many(K.n(16, 9), (i) => [i, i / K.n(16, 9), R(), i % 4 === 0 ? 1 : 0]).flat(), 14, `vec3 P(float u,vec4 A,float st){float g=ez(uP*2.6),a=A.y*6.283+(A.z-.5)*.3;float d=u*${f3(r * 0.95)}*g;return vec3(cos(a)*d,.35+.55*sin(u*3.14159)*(.4+A.z),sin(a)*d)+jit(u,A.x,st,9.)*.45*smoothstep(0.,.2,u);}`, `(.07+.05*A.z)*(1.-uP)*(1.-smoothstep(.55,1.,uP))`);
      floor(K, r, r, SCORCH, {}); bills(K, [{ k: 'star', p: [0, 0.9, 0], s: [r * 0.4, r * 0.8], l: 0.26 }, { k: 'glow', p: [0, 0.8, 0], s: [r * 0.5, r], l: 0.5 }, ...many(K.n(44, 20), () => { const g = R() * 6.283; return { k: 'spark', p: [0, 0.6, 0], d: pol(g, r * (0.5 + 0.48 * R()), 0.9 * R()), s: 0.045, l: 0.4 + 0.3 * R(), b: R() < 0.35 }; })], { g: 3 });
    }); return fin(K, [{ t: wait, r }]);
  },
  cy_smash: (THREE, opt) => {
    const K = make(THREE, opt, { at: 1.9, r: 1.4, wait: 0.42, seed: 61 }, C.gold, C.ember), { at, r, wait } = K.o, R = K.rnd; K.o.life = wait + 0.75;
    stage(K, { t0: wait * 0.55, L: wait * 0.45 + 0.12 }, () => { const w = f3(wait * 0.45); ribbon(K, [0, 0, 0, 0, 1, 1, 0.5, 1, 2, 0.5, 1, 0], K.n(22, 14), `vec3 P(float u,vec4 A,float st){float h=clamp(uT/${w},0.,1.);h=h*h;float a=mix(2.3,-.12,clamp(h-u*.55*h,0.,1.)),L=${f3(at + 0.1)}-A.y*.5;return vec3((A.z-.5)*.34,.75+sin(a)*L*.95,.1+cos(a)*L);}`, `(.34-.12*A.y)*(1.-u)`, { frag: `float n=texture2D(tN,vec2(q.x*1.2-uT*2.,y*.4+vI*.3)).a,g=1.-smoothstep(.2,1.,y);put(a0(vB)+a1*(.5+n)+a2*exp(-y*y*14.)*.4,g*(1.-q.x)*(.35+n*.6)*(1.-smoothstep(${w},${f3(wait * 0.45 + 0.12)},uT)),.45);`.replace('a0(vB)', 'c0') }); });
    stage(K, { z: at, t0: wait, L: 0.75 }, () => {
      addF(floor(K, r * 1.12, r * 1.12, `float n=texture2D(tN,q*.6+.3).a,in_=smoothstep(0.,.05,uP),f=1.-smoothstep(.5,1.,uP);float cr=0.;for(int i=0;i<8;i++){float g=float(i)*.785+hh(float(i))*.5;vec2 d=vec2(cos(g),sin(g));float u=dot(q,d),v=abs(dot(q,vec2(-d.y,d.x))+(texture2D(tN,vec2(u*.9,float(i)*.13)).r-.5)*.34*u);cr=max(cr,(1.-smoothstep(.0,.055*(1.1-u),v))*step(0.,u)*(1.-smoothstep(.75,1.,u)));}float pit=1.-smoothstep(.25,.62,r+(n-.5)*.3);float ht=pw(1.-uP,1.6);col=vec3(.03,.026,.03)+(c1*1.3+c2*.7)*cr*ht+c0*pit*ht;al=max(cr,pit*.8+(1.-smoothstep(.4,1.,r))*.35)*in_*f;oc=.9;`), '');
      ring(K, r * 1.15, { life: 0.42, h: 0.75, w: 0.8 }); ring(K, r * 0.8, { t0: 0.06, life: 0.4, h: 1.0, w: 0.5, a: C.ember });
      debris(K, rockGeo(THREE), fling(K, K.n(18, 9), r * 1.05, { v: 7.5, s: 0.15, life: 0.72 }), { base: [0.13, 0.11, 0.1], b2: [0.24, 0.2, 0.17] });
      bills(K, [{ k: 'star', p: [0, 0.5, 0], s: [0.7, 2.0], l: 0.24 }, { k: 'glow', p: [0, 0.4, 0], s: [r * 0.6, r * 1.2], l: 0.4 }, ...many(K.n(13, 7), (i) => { const g = i / 13 * 6.283 + R() * 0.4; return { k: 'smoke', p: pol(g, 0.35, 0.18), d: pol(g, r * 0.8, 0.18), s: [0.2, 0.55], l: 0.5 + 0.2 * R() }; }), ...many(K.n(26, 13), () => { const g = R() * 6.283; return { k: 'spark', p: [0, 0.2, 0], d: pol(g, r * (0.5 + 0.55 * R()), 0.5 + 1.0 * R()), s: 0.036, l: 0.35 + 0.25 * R(), b: R() < 0.4 }; })], { g: 6, smoke: [0.34, 0.3, 0.28] });
    }); return fin(K, [{ t: wait, r }]);
  },
};
