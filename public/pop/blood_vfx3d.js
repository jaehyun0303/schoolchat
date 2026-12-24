// 컬스의 '붉은 한 모금' 3D 이펙트. 그림체와 도구는 ink_vfx3d.js 와 같아요. 원점 = 발밑, 앞 = +Z
import { kit, grid, bills, floor, ring, ribbon, pol, W, B, f3, many } from './ink_vfx3d.js';
const R1 = [[0.16, 0.002, 0.008], [1.75, 0.02, 0.04], [2.6, 0.2, 0.17]];
// 물방울: 나선을 그리며 입(잔)으로 빨려 들어가요. 항목: 시작 각, 시작 거리, 크기, 시작 시각
function drops(K, n, { y, z, from, len }) {
  const A = [], C = [], R = K.rnd; for (let i = 0; i < n; i++) { A.push(R() * 6.283, from * (0.65 + 0.35 * R()), 0.045 + 0.075 * R() ** 2, R() * len * 0.42); C.push(len * (0.42 + 0.16 * R()), R(), 0, 0); }
  const g = new K.THREE.IcosahedronGeometry(1, K.low ? 1 : 2);
  return K.add(g, K.mat(`attribute vec4 iA,iB;varying vec3 vN,vV;varying float vK;vec3 at(float k){float e=k*k*(3.-2.*k),a=iA.x+e*(3.6+iB.y*1.6),r=iA.y*pw(1.-e,1.25);return vec3(cos(a)*r,mix(.08,${f3(y)},pw(e,.8))+sin(e*3.14)*.22*(iB.y-.3),sin(a)*r+${f3(z)}*e);}
void main(){float k=(uT-iA.w)/iB.x;vK=k;if(k<0.||k>1.){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 c=at(k),d=at(min(k+.03,1.))-at(max(k-.03,0.));float l=length(d)+1e-4;d/=l;vec3 x=normalize(cross(d,vec3(.3,.9,.2))),w=cross(x,d);float s=iA.z*smoothstep(0.,.14,k)*(1.-.45*k),st=1.+min(l*7.,2.6)*(.5-.5*position.y);
vec3 p=c+x*position.x*s+d*position.y*s*st+w*position.z*s;vN=normalMatrix*(x*position.x+d*position.y+w*position.z);vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
  'varying vec3 vN,vV;varying float vK;void main(){vec3 c=shade(vN,vV,c1*.34+c0,46.,2.2);float f=pw(1.-abs(dot(normalize(vN),normalize(vV))),2.);gl_FragColor=vec4(tm(c+c1*f*.8),1.);}', { solid: true, a: R1 }), { iA: A, iB: C }, 8);
}
// 바닥에 먹처럼 번지는 붉은 소용돌이
const SWIRL = (fade) => `float t=uT*2.2,sp=a+r*5.5-t;float n=texture2D(tN,vec2(sp*.32,r*.8+t*.06)).a,m=texture2D(tN,q*.55+vec2(0.,t*.05)).r;float b=smoothstep(.42,.72,n*.62+m*.42)*smoothstep(1.,.72,r)*smoothstep(.12,.45,r),e=exp(-pw(abs(r-.95)*30.,2.))*(.45+.8*n);float f=${fade};col=c0*.8+c1*(b*b*.20+e*.55)+c2*e*n*.18;al=(b*.95+e*1.2)*f;oc=.97;`;
export const EFFECTS = {
  // 마시기: 사방의 붉은 방울이 빨려 들어오고, hit(초)에 힘이 터져요
  blood_sip: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1.7, hit: 0.6, life: 1.2, seed: 31 }, R1, B), { r, hit: H, life: L } = K.o, X = [], R = K.rnd, y = 1.34;
    floor(K, r, r, SWIRL(`smoothstep(0.,.12,uT)*(1.-smoothstep(${f3(H)},${f3(H + 0.35)},uT))`));
    drops(K, K.n(46, 22), { y, z: 0.34, from: r, len: H });
    ribbon(K, many(K.n(7, 4), (i) => [R(), i / K.n(7, 4), R(), i % 3 === 0 ? 1 : 0]).flat(), K.n(26, 14), `vec3 P(float u,vec4 A,float st){float k=clamp(uT/${f3(H)},0.,1.),h=clamp(k*1.5-A.z*.25-(1.-u)*.42,0.,1.),e=h*h*(3.-2.*h),a=A.y*6.28318+e*4.4,q=${f3(r * 0.92)}*pw(1.-e,1.2);return vec3(cos(a)*q,.07+${f3(y - 0.07)}*pw(e,1.1),sin(a)*q+.34*e);}`, `.055*sin(3.14159*u)*(1.-smoothstep(${f3(H * 0.92)},${f3(H * 1.08)},uT))`, { a: R1, b: W, frag: 'float c=exp(-y*y*9.),h=exp(-pw(y-.35,2.)*60.);float e=smoothstep(0.,.1,q.x)*smoothstep(1.,.9,q.x);put(a1*.55*(.4+c)+a2*h*.35,c*e,.92);' });
    ring(K, r, { t0: H, life: 0.5, h: 0.55, w: r * 0.5, a: R1 }); ring(K, r * 0.7, { t0: H + 0.06, life: 0.42, h: 0.8, w: r * 0.25, a: W });
    X.push({ k: 'star', p: [0, y, 0.34], s: [0.25, 1.0], t: H - 0.02, l: 0.32 }, { k: 'glow', p: [0, 1, 0], s: [0.8, 1.9], t: H, l: 0.45 });
    for (let i = 0; i < K.n(18, 9); i++) { const a = i * 2.4; X.push({ k: 'flame', p: pol(a, 0.3, 0.2), d: pol(a + 0.7, 0.42, 1.5 + 0.8 * R()), s: [0.42, 0.12], t: H + 0.1 * R(), l: 0.36 + 0.2 * R(), b: i % 4 === 0 }); }
    for (let i = 0; i < K.n(12, 6); i++) { const a = i * 0.524 + R() * 0.3; X.push({ k: 'smoke', p: pol(a, 0.3, 0.15), d: pol(a, r * 0.62, 0.15), s: [0.2, 0.46], t: H, l: 0.5 + 0.12 * R() }); }
    for (let i = 0; i < K.n(34, 15); i++) { const a = R() * 6.283; X.push({ k: 'spark', p: [0, 1, 0], d: pol(a, r * (0.5 + 0.45 * R()), 0.6 + 0.9 * R()), s: 0.03, t: H + 0.03 * R(), l: 0.42 + 0.15 * R(), b: i % 3 === 0 }); }
    bills(K, X, { a: R1, b: B, smoke: [0.10, 0.006, 0.012], g: 3, push: 0.5 }); return K.end(false);
  },
  // 세진 동안: 발밑의 붉은 소용돌이와 몸을 감고 오르는 핏빛 기운 (반복)
  blood_aura: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.95, seed: 37 }, R1, B), { r } = K.o, X = [], R = K.rnd;
    floor(K, r, r, SWIRL('.92+.08*sin(uT*7.)'));
    ribbon(K, many(K.n(7, 4), (i) => [R(), i / K.n(7, 4), R(), i % 4 === 3 ? 1 : 0]).flat(), K.n(24, 13), `vec3 P(float u,vec4 A,float st){float t=fract(uT*(.62+A.z*.2)+A.y),h=t*1.5-.3+u*.62,a=A.y*6.28318+h*3.4+uT*1.5,q=.66-.14*h+.05*sin(h*9.+uT*6.);return vec3(cos(a)*q,max(h*1.35,.05),sin(a)*q);}`, '.105*sin(3.14159*u)*smoothstep(1.5,.9,P(u,iA,st).y/1.35)*smoothstep(-.02,.2,P(u,iA,st).y)', { a: R1, b: W, frag: 'float c=exp(-y*y*8.),n=texture2D(tN,vec2(q.x*1.6-uT*1.4,vI)).a;put(a1*.38*(.35+c)+a2*exp(-y*y*60.)*.4,c*smoothstep(.2,.5,n+.25)*smoothstep(0.,.12,q.x)*smoothstep(1.,.88,q.x),.75);' });
    for (let i = 0; i < K.n(34, 14); i++) { const a = R() * 6.283, d = 0.40 + 0.2 * R(); X.push({ k: i % 3 ? 'flame' : 'spark', p: pol(a, d, 0.1 + 0.7 * R()), d: pol(a + 0.8, d * 0.5, 0.9 + 0.5 * R()), s: i % 3 ? [0.34, 0.08] : 0.03, t: R() * 9, l: 0.55 + 0.3 * R(), b: i % 5 === 0 }); }
    bills(K, X, { a: R1, b: B, loop: 1, g: 0, push: -0.15 }); return K.end(true);
  },
  // 겁먹음: 발밑의 검은 그림자, 머리 위를 맴도는 먹 기운, 튀는 식은땀 (반복)
  fear: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.85, seed: 41 }, W, B), { r } = K.o, X = [], R = K.rnd;
    floor(K, r, r, 'float n=texture2D(tN,vec2(a*.9+uT*.3,r*.7-uT*.25)).a,m=texture2D(tN,q*.5+uT*.08).r;float e=smoothstep(1.,.55,r+(n-.5)*.55);col=c0+d1*smoothstep(.62,.8,m)*.35;al=e*.85;oc=1.;');
    ribbon(K, many(K.n(6, 4), (i) => [R(), i / K.n(6, 4), R(), i % 3 === 0 ? 1 : 0]).flat(), K.n(22, 13), 'vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+uT*(2.6+A.z)-u*2.3,q=.52+.07*sin(uT*4.+A.z*20.+u*6.);return vec3(cos(a)*q,2.15+.16*sin(a*2.+uT*3.)+A.z*.22,sin(a)*q);}', '.085*sin(3.14159*u)', { b: B, frag: 'float c=exp(-y*y*7.),n=texture2D(tN,vec2(q.x*1.3-uT*1.2,vI)).a;put(mix(vec3(.015,.012,.03),d1*.16,step(.5,vB))+vec3(.10,.07,.16)*exp(-pw(y-.55,2.)*40.),c*smoothstep(.15,.5,n+.2)*smoothstep(0.,.15,q.x)*smoothstep(1.,.8,q.x),.95);' });
    for (let i = 0; i < K.n(12, 6); i++) { const a = R() * 6.283; X.push({ k: 'smoke', p: pol(a, 0.32, 1.95 + 0.3 * R()), d: pol(a + 0.9, 0.22, 0.45), s: [0.16, 0.36], t: R() * 9, l: 0.8 + 0.4 * R() }); }
    bills(K, X, { a: W, b: B, loop: 1, g: 0, push: 0.1, smoke: [0.03, 0.02, 0.05] });
    const T = []; for (let i = 0; i < K.n(8, 5); i++) { const a = i / K.n(8, 5) * 6.283; T.push({ k: 'spark', p: pol(a, 0.42, 1.6), d: pol(a, 0.42, 0.35), s: 0.045, t: R() * 9, l: 0.5 + 0.2 * R() }); }
    bills(K, T, { a: [[0.05, 0.2, 0.4], [0.5, 1.3, 2.2], [1.6, 2.2, 2.6]], loop: 1, g: 5, order: 11 }); return K.end(true);
  },
};
