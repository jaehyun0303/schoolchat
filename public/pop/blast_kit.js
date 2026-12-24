// 이야기 애니메이션의 큰 이펙트 도구: 입체 불꽃·연기, 충격파, 돌 파편, 번개. 모두 시각표를 미리 받아서 GPU가 그려요
import { FB } from '/pop/star_set.js';
import { CS } from '/pop/cine_kit.js';

export const FC = 'vec3 fcol(float h){vec3 c=mix(vec3(.30,.012,.0),vec3(1.,.20,.02),smoothstep(.0,.34,h));c=mix(c,vec3(1.45,.62,.08),smoothstep(.26,.60,h));return mix(c,vec3(2.5,1.9,1.05),smoothstep(.58,1.05,h));}\n';

export function blasts({ THREE, s, K }, { U, low, sm, OCT }) {
  const inst = (geo, at, n, vs, fs, o, order) => { const g = K(new THREE.InstancedBufferGeometry()); g.index = geo.index; for (const k of ['position', 'normal']) if (geo.attributes[k]) g.attributes[k] = geo.attributes[k]; for (const [k, [a, z]] of Object.entries(at)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), z)); g.instanceCount = n; const m = new THREE.Mesh(g, sm(o.u || {}, vs, fs, { transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o.m })); m.frustumCulled = false; m.renderOrder = order; s.add(m); return m; };
  const OUT = 'gl_Position=vec4(2.,2.,2.,1.);', quad = K(new THREE.PlaneGeometry(2, 2));
  return {
    // 불꽃·연기 덩이 { t, l 길이, p 자리, v 밀리는 거리, a 처음 크기, b 끝 크기, h 뜨거운 정도(-1이면 연기만), k 0 불 1 밀가루 2 성운, up 떠오름 }
    puffs(A, order = 8) {
      const f = (g) => A.flatMap(g);
      return inst(quad, { iP: [f((q) => [...q.p, q.t]), 4], iV: [f((q) => [...q.v, q.l]), 4], iS: [f((q) => [q.a, q.b, q.h ?? 1, q.k || 0]), 4], iQ: [f((q, i) => [(Math.sin(i * 127.1 + 3) * 43758.5 % 1 + 1) % 1, q.up ?? 0.5]), 2] }, A.length,
        `attribute vec4 iP,iV,iS;attribute vec2 iQ;uniform float T;varying vec2 q;varying vec4 S;varying float g,nr,wy;void main(){g=(T-iP.w)/iV.w;if(g<0.||g>1.){${OUT}return;}float e=1.-exp(-3.4*g);vec3 p=iP.xyz+iV.xyz*e*1.034;p.y+=iQ.y*g*g+iQ.y*.3*g;float z=mix(iS.x,iS.y,1.-pow(1.-g,2.6)),a=iQ.x*6.283+(iQ.x-.5)*g*2.2;q=position.xy;S=vec4(iS.zw,iQ.x,0.);p.y=max(p.y,z*.32);vec4 m=viewMatrix*vec4(p,1.);nr=smoothstep(z*.5,z*1.6+.5,-m.z);m.xy+=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy*z;S.w=a;wy=p.y+(cos(a)*position.y-sin(a)*position.x)*z;gl_Position=projectionMatrix*m;}`,
        `uniform float T;varying vec2 q;varying vec4 S;varying float g,nr,wy;${FC}void main(){float r=length(q);if(r>1.)discard;float z=sqrt(1.-r*r);vec3 p=vec3(q*1.25,z*.8+g*1.6)+S.z*31.;float n=fb(p*1.5+vec3(0.,0.,g)),m=fb(p*3.3+n*2.2);float d=(1.-r*r)*1.12+(n-.5)*1.25+(m-.5)*.75-.12-g*g*.85;float a=smoothstep(0.,.30,d)*(1.-smoothstep(.62,1.,g))*nr*smoothstep(.02,.5,wy);if(a<.01)discard;
float c0=cos(S.w),s0=sin(S.w);vec3 N=normalize(vec3(mat2(c0,-s0,s0,c0)*(q+vec2(m-.5,n-.5)*.9),z));float l=clamp(.5+.5*dot(N,normalize(vec3(-.35,.75,.55)))+(m-.5)*.7,0.,1.);vec3 c;if(S.y<.5){float h=S.x*(1.12-g*2.1)+(m-.5)*1.5+(n-.5)*.7-r*.32;c=mix(vec3(.045,.03,.045),vec3(.40,.29,.29),l*l);c+=vec3(1.1,.26,.04)*max(-N.y,0.)*max(S.x,0.)*(1.-g)*.8;c=mix(c,fcol(h),smoothstep(-.02,.22,h));}else if(S.y<1.5){c=mix(vec3(.42,.34,.46),vec3(1.,.95,.88),l);a*=.92;}else{c=mix(vec3(.10,.10,.55),vec3(.75,.28,1.),smoothstep(.35,.65,n));c=mix(c,vec3(.55,1.3,1.9),smoothstep(.52,.75,m));c*=.7+1.1*l*(1.-g);}
gl_FragColor=vec4(c,a);${CS}`, {}, order);
    },
    // 충격파 고리 { t, l, p, n 향하는 쪽, r 크기, w 굵기, c 색 }
    rings(A) {
      const f = (g) => A.flatMap(g), col = new THREE.Color(), nn = new THREE.Vector3();
      return inst(quad, { iP: [f((q) => [...q.p, q.t]), 4], iN: [f((q) => [...nn.fromArray(q.n || [0, 1, 0]).normalize().toArray(), q.l]), 4], iR: [f((q) => [q.r, q.w || 0.12]), 2], iC: [f((q) => { col.set(q.c); return [col.r, col.g, col.b]; }), 3] }, A.length,
        `attribute vec4 iP,iN;attribute vec2 iR;attribute vec3 iC;uniform float T;varying vec2 q;varying vec3 vc;varying float g,w;void main(){g=(T-iP.w)/iN.w;if(g<0.||g>1.){${OUT}return;}vec3 n=iN.xyz,a=normalize(abs(n.y)>.9?cross(n,vec3(1.,0.,0.)):cross(n,vec3(0.,1.,0.))),b=cross(n,a);q=position.xy;vc=iC;w=iR.y;gl_Position=projectionMatrix*viewMatrix*vec4(iP.xyz+(a*q.x+b*q.y)*iR.x*(1.-pow(1.-g,3.)),1.);}`,
        `uniform float T;varying vec2 q;varying vec3 vc;varying float g,w;void main(){float r=length(q),a=atan(q.y,q.x),n=fb(vec3(cos(a)*3.,sin(a)*3.,r*3.-T*3.));float x=(r-.86+(n-.5)*.10)/w,e=exp(-x*x*(x>0.?14.:1.6));e*=(.35+1.1*n)*pow(1.-g,1.5)*smoothstep(1.,.94,r);gl_FragColor=vec4((vc+vec3(1.)*exp(-x*x*22.)*.4)*e*1.05,1.);${CS}`, { m: { blending: THREE.AdditiveBlending } }, 9);
    },
    // 튀어 오르는 돌 { t, l, p, v 처음 속도, s 크기, h 달궈진 정도 }
    rocks(A) {
      const f = (g) => A.flatMap(g), geo = K(new THREE.IcosahedronGeometry(1, 0));
      return inst(geo, { iP: [f((q) => [...q.p, q.t]), 4], iV: [f((q) => [...q.v, q.l]), 4], iS: [f((q, i) => [q.s, q.h, (i * 0.618) % 1]), 3] }, A.length,
        `attribute vec4 iP,iV;attribute vec3 iS;uniform float T;varying vec3 N,O;varying float h;void main(){float a=T-iP.w;if(a<0.||a>iV.w){${OUT}return;}float fl=(iV.y+sqrt(iV.y*iV.y+19.6*max(iP.y,0.)))/9.8,b=min(a,fl);vec3 p=iP.xyz+iV.xyz*b+vec3(0.,-4.9*b*b+iS.x*.3,0.),x=normalize(vec3(iS.z-.5,.6,fract(iS.z*7.)-.5));float w=b*(5.+iS.z*9.),c=cos(w),s=sin(w);O=position;vec3 v=position*(vec3(1.,.72,.86)+.3*fract(iS.z*vec3(3.,5.,11.)));v=v*c+cross(x,v)*s+x*dot(x,v)*(1.-c);vec3 n=normal*c+cross(x,normal)*s+x*dot(x,normal)*(1.-c);N=n;h=iS.y*exp(-a*.9);O+=iS.z*9.;gl_Position=projectionMatrix*viewMatrix*vec4(p+v*iS.x*smoothstep(iV.w,iV.w-.35,a),1.);}`,
        `varying vec3 N,O;varying float h;${FC}void main(){vec3 n=normalize(N);float l=.32+.68*max(dot(n,normalize(vec3(-.4,.8,.45))),0.),k=fb(O*2.2);vec3 c=mix(vec3(.05,.035,.05),vec3(.30,.23,.27),l*(.6+k*.7));c+=fcol(h*1.1*smoothstep(.42,.60,k)+h*.25)*h*smoothstep(.40,.56,k)+vec3(.9,.22,.04)*max(-n.y,0.)*h*.5;gl_FragColor=vec4(c,1.);${CS}`, { m: { transparent: false, depthWrite: true } }, 3);
    },
    // 번개: 가운데에서 사방으로. set(t, 세기, 자리, 길이)
    bolts(n, c) {
      const SG = 13, g = K(new THREE.BufferGeometry()), P = new Float32Array(n * SG * 6), Q = new Float32Array(n * SG * 2), ix = [], fr = (v) => { const x = Math.sin(v * 127.1) * 43758.5; return x - Math.floor(x); }; for (let i = 0; i < n; i++) for (let j = 0; j < SG; j++) { const b = (i * SG + j) * 2; Q[b] = 1; Q[b + 1] = -1; if (j < SG - 1) ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('sd', new THREE.BufferAttribute(Q, 1)); g.setIndex(ix); const u = { uK: { value: 0 }, uC: { value: new THREE.Color(c) } }, m = new THREE.Mesh(g, sm(u, 'attribute float sd;varying float x;void main(){x=sd;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', `varying float x;uniform float uK;uniform vec3 uC;void main(){float a=abs(x);gl_FragColor=vec4((uC*exp(-a*a*4.)*1.3+vec3(2.4)*exp(-a*a*60.))*uK,1.);${CS}`, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.frustumCulled = false; m.renderOrder = 11; m.visible = false; s.add(m);
      const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3(), eye = new THREE.Vector3(); m.onBeforeRender = (r, sc, cam) => eye.setFromMatrixPosition(cam.matrixWorld);
      return { m, set(t, k, p, len, w = 0.07) { m.visible = k > 0.01; if (!m.visible) return; u.uK.value = k; const f = Math.floor(t * 22); for (let i = 0; i < n; i++) { const z = f * 13 + i * 57, th = fr(z) * 6.283, ph = (fr(z + 1) - 0.45) * 2, L = len * (0.55 + 0.75 * fr(z + 2)), on = fr(z + 3) > 0.25 ? 1 : 0; d.set(Math.cos(th) * Math.cos(ph), Math.sin(ph), Math.sin(th) * Math.cos(ph) * 0.6).normalize(); a.fromArray(p); for (let j = 0; j < SG; j++) { const v = j / (SG - 1), amp = L * 0.13 * Math.sin(v * 3.14 * 0.85 + 0.2); b.fromArray(p).addScaledVector(d, v * L); b.x += (fr(z + j * 3 + 5) - 0.5) * amp; b.y += (fr(z + j * 3 + 6) - 0.5) * amp; b.z += (fr(z + j * 3 + 7) - 0.5) * amp; e.copy(eye).sub(b).cross(j ? a.sub(b) : d).normalize().multiplyScalar(w * (1.05 - v) * on); const o = (i * SG + j) * 6; P.set([b.x + e.x, b.y + e.y, b.z + e.z, b.x - e.x, b.y - e.y, b.z - e.z], o); a.copy(b); } } g.attributes.position.needsUpdate = true; } };
    }
  };
}
