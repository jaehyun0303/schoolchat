// 매그네스 왼손 위에 뜬 자석 소용돌이. 모델(pop/magnes.js)이 늘 달고 다녀요. 스킬 이펙트는 pop/magnes_vfx3d.js
// mag_hand { r } .flare(0~1) [반복]. 원점 = 소용돌이 가운데
import { TOOLS } from './jaguar_vfx3d.js';
const { make, fin, toy, parts, rod, many, f3 } = TOOLS;
const BLU = [[0.01, 0.07, 0.42], [0.1, 0.62, 2.1], [0.85, 1.8, 2.8]], RED = [[0.4, 0.01, 0.04], [2.2, 0.16, 0.26], [2.8, 0.95, 0.9]];
const horse = (T) => { const L = [], N = 14; for (let i = 0; i < N; i++) { const a = Math.PI + i / N * Math.PI, b = Math.PI + (i + 1) / N * Math.PI, p = (q) => [Math.cos(q) * 0.62, Math.sin(q) * 0.62, 0]; L.push([rod(T, p(a), p(b), 0.24, 0.24, 8), i < N / 2 ? 0xe8263a : 0x2d6bff]); } for (const s of [-1, 1]) { L.push([rod(T, [s * 0.62, 0, 0], [s * 0.62, 0.5, 0], 0.24, 0.24, 8), s < 0 ? 0xe8263a : 0x2d6bff], [rod(T, [s * 0.62, 0.5, 0], [s * 0.62, 0.8, 0], 0.245, 0.245, 8), 0xe6ebf5]); } return parts(T, L); };
export const EFFECTS = {
  mag_hand: (THREE, opt) => {
    const K = make(THREE, opt, { r: 0.3, seed: 5 }, BLU, RED), { r } = K.o, gl = { value: 0 };
    toy(K, horse(THREE), null, `s=${f3(r * 0.36)};float a=t*2.2;R=rotAx(vec3(0.,1.,0.),a)*rotAx(vec3(1.,0.,0.),.5);c=vec3(0.,sin(t*2.)*${f3(r * 0.08)},0.);`, { gl: 60, sp: 1.2, glow: 0.35 });
    const disc = (rr, tilt, dir, k) => { const m = K.mat(`varying vec2 q;void main(){q=position.xz;float c=${f3(Math.cos(tilt))},s=${f3(Math.sin(tilt))};vec3 p=position*${f3(rr)};gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x*c,p.x*s,p.z,1.);}`, `uniform float uK;varying vec2 q;void main(){float r=length(q),a=atan(q.y,q.x);if(r>1.)discard;float w=a*${dir > 0 ? '1.' : '-1.'}+log(r+.08)*3.4-uT*${f3(5 * dir * dir)};float n=texture2D(tN,vec2(a*.318+r*.4,r*.5-uT*.3)).a;float s1=pw(.5+.5*sin(w*2.),3.),s2=pw(.5+.5*sin(w*2.+3.1416),3.);float m=smoothstep(.22,.42,r)*(1.-smoothstep(.72,1.,r+(n-.5)*.35));put(c1*s1*1.2+d1*s2*1.2+c2*pw(s1,5.)*.3+d2*pw(s2,5.)*.3,(s1+s2)*m*(.75+uK*.5)*(.6+n*.7),.75);}`, { u: { uK: gl } }), g = new THREE.CircleGeometry(1, K.n(36, 20)).rotateX(-Math.PI / 2); K.add(g, m, null, k); };
    disc(r * 1.15, 0.3, 1, 8); if (!K.low) disc(r * 0.95, -0.5, -1, 9);
    const n = K.n(8, 5); toy(K, parts(THREE, [[new THREE.OctahedronGeometry(1, 0).scale(0.5, 1.5, 0.25), 0x7c8296]]), { iA: many(n, (i) => [i / n, K.rnd(), K.rnd(), K.rnd()]).flat() }, `float g=A.x*6.283-t*(1.2+A.y);float d=${f3(r)}*(1.05+.3*A.z);c=vec3(cos(g)*d,(A.w-.5)*${f3(r * 1.1)}+sin(t*2.+A.y*6.)*.02,sin(g)*d);s=${f3(r * 0.13)}*(.6+.7*A.w);R=rotAx(normalize(A.yzw-.4),t*2.+A.x*9.);`, { gl: 50, sp: 1.3, glow: 0.15 });
    const e = fin(K, [], true); e.flare = (k) => { gl.value = k; e.object.scale.setScalar(1 + k * 0.55); }; return e;
  },
};
