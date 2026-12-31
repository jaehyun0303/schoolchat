// 하쿠의 눈꽃 이펙트: 눈꽃 바람, 서리 쌓임과 폭발, 눈꽃 진, 얼음 길, 투기 보호막. 기본 기술 이펙트는 haku_vfx3d.js
// 원점 = 하쿠(또는 맞은 적) 발밑, +Z = 공격 방향. 1 = 한 칸. 공통 옵션: enemy(빨강), low(가볍게)
//   hak_gale {len, w, sp}   눈꽃 바람. sp칸/초로 len칸까지 / hak_rime {n} 쌓인 서리 [반복] / hak_burst {r} 서리 폭발
//   hak_field {r, life}     눈꽃 진 / hak_spikes {len, w, sp} 앞으로 솟는 얼음 / hak_wrap {} 보호막이 생길 때
import { TOOLS } from './jaguar_vfx3d.js';
const { make, stage, fin, bills, ring, floor, toy, parts, many, f3, addF } = TOOLS;
const BL = [[0.004, 0.035, 0.36], [0.035, 0.36, 2.3], [0.7, 1.75, 2.8]], IC = [[0.02, 0.16, 0.5], [0.3, 1.25, 2.2], [1.5, 2.4, 2.8]];
// 여섯 갈래 눈송이까지의 거리 (0보다 작으면 안쪽)
const SNOW = `float sg(vec2 p,vec2 a,vec2 b){vec2 e=b-a,w=p-a;return length(w-e*clamp(dot(w,e)/dot(e,e),0.,1.));}float SNOW(vec2 q){float r=length(q),a=mod(atan(q.x,q.y)+.5235988,1.0471976)-.5235988;vec2 p=r*vec2(cos(a),abs(sin(a))),u=vec2(.5,.8660254);float d=sg(p,vec2(0.),vec2(.92,0.))-mix(.045,.02,r);d=min(d,sg(p,vec2(.34,0.),vec2(.34,0.)+u*.17)-.026);d=min(d,sg(p,vec2(.56,0.),vec2(.56,0.)+u*.24)-.026);d=min(d,sg(p,vec2(.76,0.),vec2(.76,0.)+u*.13)-.02);d=min(d,abs(r-.2)-.02);return d;}`;
const FLK = `float d=SNOW(q),lit=1.-smoothstep(.0,.03,d),gl=exp(-max(d,0.)*11.);`;
// 얼음 결정: 안쪽이 비치고 모서리가 빛나요
const ICE = `vec3 nn=normalize(vN);float e=pw(1.-abs(dot(nn,normalize(vV))),2.),f=texture2D(tN,vO.xy*.7+vA.w).a;b=mix(c0*.6+c1*.22,c1*.12+c2*.34,smoothstep(.05,.95,vO.y))*(.75+.5*f);gw=.4+e*1.6+smoothstep(.62,.7,f)*.6;`;
const shard = (T) => { const g = parts(T, [[new T.CylinderGeometry(0.62, 0.8, 1, 6, 1).translate(0, 0.5, 0), 0xffffff], [new T.ConeGeometry(0.62, 0.9, 6, 1).translate(0, 1.45, 0), 0xffffff]]); g.scale(0.32, 0.53, 0.32); return g; }; // 바닥에서 위로 1칸
const flakes = (K, n, f) => { const m = K.mat(`attribute vec4 iA,iB;varying vec2 q;varying float vF;void main(){float t=uT,k=clamp(uT/uL,0.,1.);vec4 A=iA,B=iB;vec3 c=vec3(0.);float s=.1,g=0.;vF=1.;q=position.xy*1.08;${f}vec4 m=modelViewMatrix*vec4(c,1.);m.xy+=mat2(cos(g),sin(g),-sin(g),cos(g))*position.xy*s*step(.001,vF);gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying float vF;void main(){${FLK}put(c1*(gl*.8+lit*.4)+c2*lit*1.1,(lit+gl*.45*(1.-smoothstep(.8,1.05,length(q))))*vF,.7);}`, { a: IC }), o = K.add(new K.THREE.PlaneGeometry(2, 2), addF({ material: m }, SNOW).material, { iA: many(n, () => [K.rnd(), K.rnd(), K.rnd(), K.rnd()]).flat(), iB: many(n, (i) => [i / n, i, 0, 0]).flat() }, 12); return o; };

export const EFFECTS = {
  hak_gale: (THREE, opt) => { // 큰 눈송이를 앞세운 바람이 바닥을 얼리며 날아가요
    const o = { len: 7, w: 1.8, sp: 15, ...opt }, fly = o.len / o.sp, K = make(THREE, { ...o, life: fly + 0.55 }, { seed: 11 }, BL, IC), { len, w } = o, Z = `float hd=min(uT*${f3(o.sp)},${f3(len)}),ot=smoothstep(${f3(fly + 0.16)},${f3(fly - 0.02)},uT);`;
    // 앞날: 휜 바람벽 두 겹
    K.add(new THREE.PlaneGeometry(2, 1, K.n(28, 16), 5), K.mat(`varying vec2 q;varying float vO;void main(){${Z}q=vec2(position.x,position.y+.5);vO=ot;float x=q.x*${f3(w / 2)},b=1.-q.x*q.x;vec3 p=vec3(x,.05+q.y*1.5*sqrt(max(b,.02)),hd-.95*(1.-b)-q.y*q.y*.55);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      `varying vec2 q;varying float vO;void main(){float n=texture2D(tN,vec2(q.x*.9+q.y*.3,q.y*.5-uT*2.4)).a,m=texture2D(tN,vec2(q.x*2.1,q.y*.8-uT*4.)).r;float s=smoothstep(.42,.72,n*.6+m*.5),e=smoothstep(1.,.75,abs(q.x))*smoothstep(1.,.55,q.y+(n-.5)*.5),lo=exp(-q.y*5.);put(c0+d1*(s*.8+lo*.7)+d2*(s*s*.5+lo*lo*.8),(s*.75+lo*.8+.12)*e*vO,.72);}`, { a: BL, b: IC }), null, 7);
    // 눈송이: 돌면서 앞장서요
    addF(K.add(new THREE.PlaneGeometry(2, 2), K.mat(`varying vec2 q;varying float vO;void main(){${Z}vO=ot;float g=uT*7.;q=position.xy*1.1;vec2 r=mat2(cos(g),sin(g),-sin(g),cos(g))*position.xy*${f3(w * 0.62)}*min(1.,.4+uT*8.);vec4 m=modelViewMatrix*vec4(0.,.85,hd-.1,1.);m.xy+=r*vec2(1.,.92);m.z+=.3;gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying float vO;void main(){${FLK}float c=exp(-dot(q,q)*5.);put(d1*(gl*.8+c*.5)+d2*(lit*1.2+c*.5),(lit+(gl*.55+c*.4)*(1.-smoothstep(.75,1.08,length(q))))*vO,.6);}`, { a: BL, b: IC }), null, 11), SNOW);
    // 얼어붙은 길
    stage(K, { z: len / 2, L: K.o.life }, () => floor(K, w * 0.5, len / 2, `float v=q.y*.5+.5,h=min(1.,uT/${f3(fly)}),n=texture2D(tN,vec2(q.x*.7,v*${f3(len * 0.32)})).a,m=texture2D(tN,vec2(q.x*1.7,v*${f3(len * 0.8)})).r;float on=smoothstep(h+.01,h-.03,v)*smoothstep(0.,.08,v),bd=1.-smoothstep(.45,.95,abs(q.x)+(n-.5)*.7),cr=1.-smoothstep(.0,.05,abs(m-.5+(n-.5)*.4)),f=1.-smoothstep(.55,1.,uP);col=c0*.8+d1*(.25+cr*.8)+d2*(cr*.35+exp(-abs(h-v)*22.)*.6);al=on*bd*(.5+.5*cr)*f;oc=.75;`, { square: true, a: BL }));
    flakes(K, K.n(26, 12), `float st=A.x*${f3(fly)},u=(t-st)/.5;vF=step(0.,u)*(1.-clamp(u,0.,1.));c=vec3((A.y-.5)*${f3(w)}*(1.+u*.5),.25+A.z*1.1+u*.3,A.x*${f3(len)}-u*.4);s=.06+.09*A.w;g=t*4.*(A.y-.5);`);
    return fin(K, [{ t: 0 }]);
  },
  hak_rime: (THREE, opt) => { // 쌓인 만큼 눈송이가 둘레를 돌아요. 3개면 더 밝고 빨라요
    const o = { n: 1, ...opt }, n = Math.max(1, Math.min(3, o.n)), K = make(THREE, o, { seed: 3 }, BL, IC);
    flakes(K, n, `float a=B.x*6.28318+t*${f3(1.5 + n * 0.9)};c=vec3(cos(a)*.62,1.25+sin(t*3.+B.y*2.)*.06,sin(a)*.62);s=.2*min(1.,.3+t*6.);g=t*1.6;`);
    floor(K, 0.72, 0.72, `float n=texture2D(tN,q*.9).a,e=exp(-abs(r-.82)*16.);col=c1*.7+d1*.6*n;al=(e*.8+(1.-r)*.25*n)*smoothstep(1.,.9,r)*${f3(0.4 + n * 0.2)};oc=.5;`, { a: BL });
    return fin(K, [], true);
  },
  hak_burst: (THREE, opt) => { // 서리가 터지며 얼음 조각이 솟고 부서져요
    const o = { r: 1.8, ...opt }, r = o.r, K = make(THREE, { ...o, life: 0.95 }, { seed: 17 }, BL, IC), n = K.n(13, 8);
    toy(K, shard(THREE), { iA: many(n, (i) => [i / n + K.rnd() * 0.04, K.rnd(), K.rnd(), K.rnd()]).flat() }, `float a=A.x*6.28318,q=min(1.,t/.09),en=smoothstep(.55,.95,k),l=${f3(r)}*(.34+.3*A.y);vec3 ax=vec3(cos(a),0.,-sin(a));R=rotAx(ax,.95-.35*A.z);c=vec3(sin(a),0.,cos(a))*${f3(r * 0.2)};P.y*=l*(1.-pw(1.-q,3.))/.8;s=.8*(1.-en);`, { gl: 70, sp: 1.3, fs: ICE });
    addF(floor(K, r, r, `${FLK}float g=ez(uP*4.),f=1.-smoothstep(.45,1.,uP),n=texture2D(tN,q*.8).a;float on=smoothstep(g+.02,g-.08,r);col=c0*.6+d1*(gl*.5+lit*.5)+d2*lit*.8;al=(lit+gl*.35+.28*n*(1.-r))*on*f*smoothstep(1.,.93,r);oc=.75;`, { a: BL }), SNOW);
    ring(K, r, { life: 0.42, h: 0.5, w: r * 0.45, a: IC });
    bills(K, [{ k: 'glow', p: [0, 0.7, 0], s: [r * 0.5, r * 0.95], l: 0.3 }, { k: 'star', p: [0, 0.8, 0], s: [r * 0.4, r * 0.8], l: 0.24, b: 1 }, ...many(K.n(18, 9), () => { const a = K.rnd() * 6.283, d = r * (0.5 + 0.5 * K.rnd()); return { k: 'spark', p: [0, 0.6, 0], d: [Math.cos(a) * d, 0.4 + K.rnd(), Math.sin(a) * d], s: 0.028, l: 0.35 + 0.3 * K.rnd(), b: 1 }; }), ...many(K.n(8, 4), (i) => ({ k: 'smoke', p: [0, 0.2, 0], d: [Math.cos(i * 0.785) * r * 0.75, 0.2, Math.sin(i * 0.785) * r * 0.75], s: [0.25, 0.6], l: 0.7 }))], { a: BL, b: IC, smoke: [1.5, 1.9, 2.4] });
    return fin(K, [{ t: 0 }]);
  },
  hak_field: (THREE, opt) => { // 난타하는 동안 하쿠를 따라다니는 눈꽃 진. 눈보라가 안으로 빨려 들어가요
    const o = { r: 4, life: 2.3, ...opt }, r = o.r, K = make(THREE, o, { seed: 23 }, BL, IC);
    floor(K, r, r, `float f=smoothstep(0.,.08,uP)*(1.-smoothstep(.88,1.,uP)),g=ez(uT*3.);float sw=texture2D(tN,vec2(a*.4775+r*.55+uT*.12,r*.9+uT*.95)).a,s2=texture2D(tN,vec2(a*.955+r*.9,r*1.3+uT*1.5)).r;float st=smoothstep(.55,.78,sw*.6+s2*.5)*smoothstep(1.,.8,r)*smoothstep(.1,.45,r);float ln=exp(-pw(abs(r-.965)*60.,2.))+exp(-abs(r-.95)*18.)*.4*step(r,.975);float tk=smoothstep(.04,.0,abs(abs(fract(a*1.90986+.5)-.5)*r-.0))*smoothstep(.86,.89,r)*smoothstep(.96,.93,r);col=c0*.35+c1*st*.7+d1*(ln*.9+st*.45+tk)+d2*(ln*.5+st*st*.3);al=(.14*(1.-smoothstep(.9,1.,r))+st*.6+ln+tk*.7)*f*smoothstep(g+.02,g-.05,r);oc=.7;`, { a: BL, y: 0.02, order: 0 });
    flakes(K, K.n(44, 18), `float u=fract(A.x+t*(.5+.35*A.y)),a=B.x*6.28318+u*1.9,d=${f3(r * 0.97)}*(1.-u*.8);c=vec3(sin(a)*d,.12+A.z*1.1*(1.-u*.4)+u*.4,cos(a)*d);s=(.07+.1*A.w);g=t*3.*(A.y-.5);vF=smoothstep(0.,.15,u)*smoothstep(1.,.75,u)*smoothstep(0.,.1,k)*smoothstep(1.,.9,k)*.85;`);
    return fin(K, []);
  },
  hak_spikes: (THREE, opt) => { // 앞으로 차례차례 솟았다가 부서지는 얼음
    const o = { len: 8, w: 2.4, sp: 30, ...opt }, { len, w } = o, fly = len / o.sp, stay = 0.75, K = make(THREE, { ...o, life: fly + stay + 0.4 }, { seed: 29 }, BL, IC), n = K.n(Math.round(len * 4.2), Math.round(len * 2.4));
    toy(K, shard(THREE), { iA: many(n, (i) => [(i + 0.6) / n, K.rnd(), K.rnd(), K.rnd()]).flat(), iB: many(n, (i) => [i % 3 - 1, 0, 0, 0]).flat() }, `float u=t-A.x*${f3(fly)},q=clamp(u/.1,0.,1.),up=1.-pw(1.-q,3.),en=clamp((u-${f3(stay)})/.22,0.,1.);float x=B.x*.62+(A.y-.5)*.5;c=vec3(x*${f3(w * 0.5)},-.05-en*.35,.5+A.x*${f3(len - 0.5)});R=rotAx(vec3(0.,0.,1.),-x*.42)*rotAx(vec3(1.,0.,0.),.18+(A.z-.5)*.5)*rotAx(vec3(0.,1.,0.),A.w*6.);P.y*=(1.05+.85*A.w-abs(x)*.55)*(up+.12*sin(q*3.1416));s=(.95+.35*A.z)*step(0.,u)*(1.-en*en);`, { gl: 80, sp: 1.5, fs: ICE });
    stage(K, { z: len / 2, L: K.o.life }, () => floor(K, w * 0.62, len / 2 + 0.2, `float v=q.y*.5+.5,h=min(1.,uT/${f3(fly)}),n=texture2D(tN,vec2(q.x*.8,v*${f3(len * 0.35)})).a,m=texture2D(tN,vec2(q.x*1.9,v*${f3(len * 0.9)})).r;float on=smoothstep(h+.01,h-.03,v)*smoothstep(0.,.05,v),bd=1.-smoothstep(.5,.95,abs(q.x)+(n-.5)*.6),cr=1.-smoothstep(.0,.06,abs(m-.5+(n-.5)*.4)),f=1.-smoothstep(.72,1.,uP);col=c0*.9+d1*(.3+cr*.9)+d2*cr*.4;al=on*bd*(.55+.45*cr)*f;oc=.8;`, { square: true, a: BL }));
    bills(K, many(K.n(16, 8), (i) => { const u = (i + 0.5) / K.n(16, 8); return { k: i % 2 ? 'smoke' : 'glow', p: [(K.rnd() - 0.5) * w * 0.7, 0.35, u * len], d: [(K.rnd() - 0.5) * 0.8, 0.5, 0.3], s: [0.35, 0.95], t: u * fly, l: 0.55, b: 1 }; }), { a: BL, b: IC, smoke: [1.5, 1.9, 2.4] });
    flakes(K, K.n(30, 14), `float st=A.x*${f3(fly)}+${f3(stay)}*step(.5,A.y),u=(t-st)/.55;vF=step(0.,u)*(1.-clamp(u,0.,1.));c=vec3((A.z-.5)*${f3(w)}*(1.+u*.6),.3+A.w*.9+u*.8-u*u*.7,A.x*${f3(len)});s=.07+.09*A.y;g=t*5.*(A.z-.5);`);
    return fin(K, [{ t: 0 }]);
  },
  hak_wrap: (THREE, opt) => { // 투기가 몸을 한 바퀴 감싸요
    const K = make(THREE, { ...opt, life: 0.6 }, { seed: 31 }, BL, IC);
    K.add(new THREE.CylinderGeometry(1, 1, 1, K.n(40, 24), 8, true), K.mat(`varying vec2 q;varying float vR;void main(){q=uv;float g=ez(uP*2.2);float r=.55+.18*sin(3.1416*uv.y)+.1*g;vec3 p=vec3(position.x*r,.05+uv.y*1.75*g,position.z*r);vec3 nn=normalize(normalMatrix*vec3(position.x,0.,position.z));vec4 m=modelViewMatrix*vec4(p,1.);vR=1.-abs(dot(nn,normalize(m.xyz)));gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying float vR;void main(){float n=texture2D(tN,vec2(q.x*2.+q.y*.6-uT*.9,q.y*.7-uT*1.1)).a,s=smoothstep(.5,.72,n);float f=smoothstep(0.,.1,uP)*(1.-smoothstep(.55,1.,uP)),e=smoothstep(0.,.12,q.y)*smoothstep(1.,.7,q.y);put(c1*.7+d1*(s*.7+vR*.6)+d2*s*s*.5,(s*.55+vR*vR*.7+.06)*e*f,.5);}`, { a: BL, b: IC }), null, 9);
    ring(K, 1, { life: 0.4, h: 0.25, w: 0.4, a: IC });
    return fin(K, []);
  }
};
