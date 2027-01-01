// 디톡 광장 — 모양을 빚는 도구와 재질. 여러 조각을 색·금속·거칠기·빛 정보와 함께 한 덩어리로 모아서 그리는 횟수를 줄여요
import * as THREE from '/vendor/three/build/three.module.js';
import { hook } from '../rr/place.js';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const col = new THREE.Color(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = V(), n3 = new THREE.Matrix3();
export const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), V(sx, sy, sz));
// 재질 이름 → [색, 금속, 거칠기, 빛(음수면 밤에만), 칠할 수 있는지]
export const M = (c, m = 0, r = 0.7, g = 0, p = 0) => [c, m, r, g, p];
export class Bld {
  constructor() { this.P = []; this.N = []; this.C = []; this.K = []; this.I = []; }
  add(geo, k, m) { const p = geo.attributes.position, n = geo.attributes.normal, o = this.P.length / 3, c = geo.attributes.color; col.set(k[0]); if (m) n3.getNormalMatrix(m); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); this.P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i); if (m) v.applyMatrix3(n3).normalize(); this.N.push(v.x, v.y, v.z); if (c) this.C.push(c.getX(i) * col.r, c.getY(i) * col.g, c.getZ(i) * col.b); else this.C.push(col.r, col.g, col.b); this.K.push(k[1], k[2], k[3], k[4]); }
    const flip = m && m.determinant() < 0, ix = geo.index, cnt = ix ? ix.count : p.count, g = (i) => o + (ix ? ix.getX(i) : i); for (let i = 0; i < cnt; i += 3) if (flip) this.I.push(g(i), g(i + 2), g(i + 1)); else this.I.push(g(i), g(i + 1), g(i + 2)); return this; }
  box(k, w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), k, at(x, y, z, rx, ry, rz)); }
  cyl(k, r0, r1, h, x = 0, y = 0, z = 0, seg = 12, rx = 0, ry = 0, rz = 0, open = false) { return this.add(new THREE.CylinderGeometry(r1, r0, h, seg, 1, open), k, at(x, y, z, rx, ry, rz)); }
  ball(k, r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 14) { return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), k, at(x, y, z, 0, 0, 0, sx, sy, sz)); }
  // 두 점을 잇는 막대
  rod(k, a, b, r = 0.05, seg = 6, r1 = r) { const A = V(...a), B = V(...b), d = B.clone().sub(A), l = d.length(); return this.add(new THREE.CylinderGeometry(r1, r, l, seg), k, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))); }
  // 둥근 모서리 상자
  soft(k, w, h, d, r, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 4) { const g = new THREE.BoxGeometry(w, h, d, s, s, s), p = g.attributes.position, n = g.attributes.normal, a = w / 2 - r, b = h / 2 - r, c = d / 2 - r; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), cx = clamp(X, -a, a), cy = clamp(Y, -b, b), cz = clamp(Z, -c, c); v.set(X - cx, Y - cy, Z - cz).normalize(); p.setXYZ(i, cx + v.x * r, cy + v.y * r, cz + v.z * r); n.setXYZ(i, v.x, v.y, v.z); } return this.add(g, k, at(x, y, z, rx, ry, rz)); }
  // 단면을 이어 붙인 몸통. f(u, v) → [x, y, z]
  surf(k, nu, nv, f, m) { const g = new THREE.BufferGeometry(), p = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...f(i / nu, j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return this.add(g, k, m); }
  // 앞뒤로 이어지는 통. S: [z, 가운데 높이, 반폭, 위 높이, 아래 높이, 각진 정도]
  loft(k, S, seg = 24, m, cap = true) { const N = S.length - 1, f = (u, t) => { const x = t * N, i = Math.min(N - 1, Math.floor(x)), h = x - i, a = S[i], b = S[i + 1], g = (j) => lerp(a[j], b[j], h), an = u * Math.PI * 2, c = Math.cos(an), s = Math.sin(an), pw = 2 / g(5), X = Math.sign(c) * Math.abs(c) ** pw * g(2), Y = Math.sign(s) * Math.abs(s) ** pw * (s > 0 ? g(3) : g(4)); return [-X, g(1) + Y, g(0)]; }; this.surf(k, seg, N * 3, f, m);
    if (cap) for (const j of [0, 1]) { const g = new THREE.BufferGeometry(), p = [], ix = [], a = S[j ? N : 0]; p.push(0, a[1], a[0]); for (let i = 0; i <= seg; i++) p.push(...f(i / seg, j)); for (let i = 1; i <= seg; i++) ix.push(0, j ? i : i + 1, j ? i + 1 : i); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); this.add(g, k, m); } return this; }
  // 납작한 날개: 앞뒤 단면 모양. pts: [x, z앞, z뒤, y, 두께]
  wing(k, pts, m) { for (let i = 0; i < pts.length - 1; i++) this.surf(k, 1, 12, (u, t) => { const g = (j) => lerp(pts[i][j], pts[i + 1][j], u), a = t * Math.PI * 2, c = Math.cos(a), z = lerp(g(2), g(1), 0.5 + 0.5 * c); return [g(0), g(3) + Math.sin(a) * g(4) * 0.5 * (1 - 0.35 * c), z]; }, m); return this; }
  merge(b, m) { const g = b.geo(); return this.add2(g, m); }
  add2(g, m) { const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, k = g.attributes.mr, o = this.P.length / 3; if (m) n3.getNormalMatrix(m); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); this.P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i); if (m) v.applyMatrix3(n3).normalize(); this.N.push(v.x, v.y, v.z); this.C.push(c.getX(i), c.getY(i), c.getZ(i)); this.K.push(k.getX(i), k.getY(i), k.getZ(i), k.getW(i)); } for (let i = 0; i < g.index.count; i++) this.I.push(o + g.index.getX(i)); return this; }
  geo() { const g = new THREE.BufferGeometry(), s = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); s('position', this.P, 3); s('normal', this.N, 3); s('color', this.C, 3); s('mr', this.K, 4); g.setIndex(this.P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1)); g.computeBoundingSphere(); return g; }
  get empty() { return !this.I.length; }
}
// three.js 조각(그룹)을 한 덩어리로. name(mesh) → 재질
export function bake(root, kOf) { const b = new Bld(); root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(); root.traverse((o) => { if (!o.isMesh || !o.visible) return; const k = kOf(o); if (k) b.add(o.geometry, k, inv.clone().multiply(o.matrixWorld)); }); return b; }

// ----- 재질들. U는 모두가 함께 쓰는 값(해, 밤 정도, 시간) -----
export function mats(U, low, F) {
  const std = (o) => new THREE.MeshStandardMaterial(o), S = {};
  // 조각 덩어리: 꼭짓점마다 색·금속·거칠기·빛이 달라요
  const kit = (key, extra = {}, o = {}) => hook(std({ vertexColors: true, envMapIntensity: 1, ...o }), 'pzkit' + key + low, U, { vh: 'attribute vec4 mr;varying vec4 vM;' + (extra.vh || ''), vs: 'vM=mr;' + (extra.vs || ''), head: 'varying vec4 vM;uniform float night;' + (extra.head || ''), at: { roughnessmap_fragment: 'roughnessFactor=vM.y;' + (low ? '' : 'roughnessFactor=clamp(roughnessFactor+(texture2D(nz,vW.xz*.31+vW.yy*.27).b-.5)*.22*(1.-vM.x*.6),.03,1.);'), metalnessmap_fragment: 'metalnessFactor=vM.x;', emissivemap_fragment: 'totalEmissiveRadiance+=diffuseColor.rgb*(vM.z>=0.?vM.z:-vM.z*night);', ...(extra.at || {}) } });
  const paint = (m) => { const old = m.onBeforeCompile; m.onBeforeCompile = (s, gl) => { old(s, gl); s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor=color;\n#ifdef USE_INSTANCING_COLOR\nvColor=mix(color,color*instanceColor.rgb,mr.w);\n#endif'); }; return m; };
  S.kit = kit('a'); S.car = paint(kit('c', { vh: 'attribute vec2 drt;varying vec2 vDt;varying vec4 vLp;', vs: 'vDt=drt;vLp=vec4(position,normal.y);', head: 'varying vec2 vDt;varying vec4 vLp;float dM=0.,dS=0.;', at: { // 달린 만큼 진흙이 튀고, 눈길에서는 지붕에 눈이 쌓여요
    color_fragment: `if(vDt.x+vDt.y>.01){vec3 a=texture2D(nz,vLp.zy*.9+vLp.x*.37).rgb,b=texture2D(nz,vLp.zy*3.7+vLp.xz*1.3).rgb;float hi=vLp.y*.55-.3-(abs(vLp.z)>1.9?.25:0.);dM=vDt.x*smoothstep(.1,.34,a.b*.62+b.b*.5-hi*.62-.52+vDt.x*.42);dS=vDt.y*smoothstep(.35,.75,vLp.w+(a.b-.5)*.5)*smoothstep(.9,1.15,vLp.y+a.b*.2);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.075,.05,.032),vec3(.2,.145,.095),b.b),clamp(dM,0.,1.)*.94);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.97),clamp(dS,0.,1.));}`,
    roughnessmap_fragment: 'roughnessFactor=mix(vM.y,.9,clamp(dM+dS,0.,1.));', metalnessmap_fragment: 'metalnessFactor=vM.x*(1.-clamp(dM+dS,0.,1.));', emissivemap_fragment: 'totalEmissiveRadiance+=diffuseColor.rgb*(vM.z>=0.?vM.z:-vM.z*night)*(1.-clamp(dM+dS,0.,1.)*.7);' } }, { envMapIntensity: 1.35 })); S.glass = std({ color: 0x9fc4d6, metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.28, envMapIntensity: 1.6 });
  // 바람에 흔들리는 잎
  const sway = 'uniform float tm;'; S.leaf = hook(std({ vertexColors: true, roughness: 0.62, side: 2, envMapIntensity: 0.7 }), 'pzleaf' + low, U, { head: 'uniform float night;', at: { opaque_fragment: '={vec3 V=normalize(cameraPosition-vW);outgoingLight+=diffuseColor.rgb*sunC*pow(max(dot(-V,sunD),0.),3.)*.5;}\n#include <opaque_fragment>' } });
  { const old = S.leaf.onBeforeCompile; S.leaf.onBeforeCompile = (s, gl) => { old(s, gl); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + sway).replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n{float h=position.y,ph=instanceMatrix[3].x*.31+instanceMatrix[3].z*.17;transformed.xz+=vec2(sin(tm*1.1+ph),cos(tm*.9+ph))*h*h*.05+vec2(sin(tm*3.1+ph+position.x*3.),cos(tm*2.7+position.z*3.))*.02*h;}\n#endif'); }; }

  // ----- 건물 벽: 창문 안에 방이 보여요. 그림 없이 계산으로 그려서 가까이서도 또렷해요 -----
  S.wall = hook(std({ vertexColors: true, envMapIntensity: 1.15 }), 'pzwall' + low, U, { vh: 'attribute vec4 st;attribute vec2 cuv;varying vec4 vS;varying vec2 vU;varying vec3 vNW;', vs: 'vS=st;vU=cuv;vNW=normal;',
    head: `varying vec4 vS;varying vec2 vU;varying vec3 vNW;uniform float night;
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float bx(vec2 f,vec4 r,vec2 w){vec2 a=smoothstep(r.xz-w,r.xz+w,f),b=smoothstep(r.yw+w,r.yw-w,f);return a.x*a.y*b.x*b.y;}
float gW,gFr,gFar;vec3 gE;`, at: {
      color_fragment: `gW=0.;gE=vec3(0.);gFr=0.;vec3 wall=diffuseColor.rgb;float seed=floor(vS.w+.5),sty=floor(vS.z+.5);
if(sty>=0.){vec2 cz=vS.xy,c=floor(vU),f=fract(vU),pw=max(fwidth(vU),vec2(.0015)),w=pw*.7;vec3 N=normalize(vNW),T=normalize(cross(vec3(0.,1.,0.),N)),V=normalize(vW-cameraPosition);float id=h1(c+seed*17.31),id2=h1(c.yx*1.7+seed*3.7);
bool shop=sty<3.5&&sty>1.5?false:(vU.y<1.);vec4 r=sty<.5?vec4(.1,.9,.3,.8):sty<1.5?vec4(.24,.76,.24,.84):sty<2.5?vec4(.02,.98,.08,.985):vec4(.12,.88,.3,.86);if(shop)r=vec4(.05,.95,.1,.8);if(sty>3.5)r=vec4(.0,.0,.0,.0);
gFar=smoothstep(.35,.8,max(pw.x,pw.y));float win=mix(bx(f,r,w),(r.y-r.x)*(r.w-r.z),gFar);
vec2 q=(f-r.xz)/max(r.yw-r.xz,vec2(.001));float mull=sty<.5?min(abs(q.x-.33),abs(q.x-.67)):sty<1.5?min(abs(q.x-.5),abs(q.y-.62)*cz.y/cz.x):sty<2.5?abs(q.x-.5)+.02:abs(q.x-.5);float fr=(1.-smoothstep(.014,.014+w.x*2.,mull))+(1.-bx(q,vec4(.03,.97,.035,.965),w*1.5));fr=clamp(fr,0.,1.)*win*(1.-gFar);gFr=fr;gW=win*(1.-fr);
float lit=step(id,mix(.16,sty>1.5&&sty<2.5?.5:.62,night));if(shop)lit=step(id,.9);vec3 lc=mix(vec3(1.,.72,.42),vec3(1.,.9,.74),id2);if(id2>.93)lc=vec3(.55,.75,1.);if(shop)lc=mix(vec3(1.,.78,.5),vec3(.98,.92,.86),id2);
#ifndef PZLOW
vec3 d=vec3(dot(V,T)/cz.x,V.y/cz.y,max(.02,-dot(V,N))/(shop?6.:4.2));vec3 o=vec3(f,0.);vec3 tt=(step(vec3(0.),d)-o)/(d+vec3(1e-5)*sign(d+1e-6));tt.z=1./d.z;float t=min(min(tt.x,tt.y),tt.z);vec3 p=o+d*t;vec3 rc=mix(vec3(.62,.55,.48),vec3(.5,.58,.62),id2);
if(t==tt.z){rc*=.8;vec2 a=p.xy;float pic=bx(a,vec4(.3,.62,.5,.76),vec2(.01));rc=mix(rc,vec3(id,id2*.6+.2,fract(id*7.)),pic*.7);float fu=step(a.y,.2+.24*h1(vec2(floor(a.x*4.),id*9.)));rc=mix(rc,vec3(.16,.12,.1)*(1.+id2),fu);if(shop){float sh=step(.5,fract(a.y*5.))*step(.12,a.y)*step(a.y,.72);rc=mix(vec3(.5,.4,.32),vec3(h1(floor(a*vec2(14.,5.))),h1(floor(a*vec2(14.,5.))+3.),h1(floor(a*vec2(14.,5.))+7.))*.8,sh*step(.3,h1(floor(a*vec2(14.,5.))+9.)));}}
else if(t==tt.y)rc=d.y>0.?vec3(.85)+lit*2.2*bx(p.xz,vec4(.3,.7,.3,.6),vec2(.02)):vec3(.3,.2,.14);else rc*=.62;
float dep=mix(1.,.45,p.z);vec3 room=rc*lc*lit*dep*mix(.5,1.15,night)+rc*(1.-lit)*vec3(.05,.055,.07)*(1.-night*.7);
#else
vec3 room=mix(vec3(.05,.055,.07),lc*.45,lit);
#endif
if(!shop&&sty<1.9||sty>2.6&&!shop){float cu=step(q.x,.24*id2*1.6)+step(1.-.22*id,q.x);float bl=step(1.-id*.55,q.y)*step(.5,id2);room=mix(room,mix(vec3(.75,.68,.6),vec3(.8,.76,.7),id)*(lit*lc*mix(.42,.8,night)+.1*(1.-night)),clamp(cu+bl,0.,1.)*.92);}
gE=mix(room,lc*lit*.42+vec3(.03),gFar)*gW*(sty>1.5&&sty<2.5?.75:1.);
float ed=smoothstep(.0,.16,q.y)*0.;float sh=win*(1.-smoothstep(.0,.13,1.-q.y))*.6;gE*=1.-sh*(1.-gFar);
vec3 nA=texture2D(nz,vec2(dot(vW,T),vW.y)*.021+seed).rgb,nB=texture2D(nz,vec2(dot(vW,T),vW.y)*.24).rgb;wall*=.8+.3*nA.b;wall*=.9+.2*nB.b;
float stain=smoothstep(.55,.85,texture2D(nz,vec2(dot(vW,T)*.33,vW.y*.012)+seed).b);wall*=1.-.16*stain*step(vU.y,99.);
if(sty<.5){float band=smoothstep(.02,.0,abs(f.y-.2)-.012)+smoothstep(.02,.0,abs(f.y-.9)-.012);wall*=1.-.22*clamp(band,0.,1.)*(1.-gFar);}
else if(sty<1.5){vec2 bk=vec2(dot(vW,T)*4.2+floor(vW.y*13.)*.5,vW.y*13.);vec2 bf=fract(bk);float mo=1.-smoothstep(.0,.1,min(bf.x,1.-bf.x)*.35)*smoothstep(.0,.12,min(bf.y,1.-bf.y));float am=1.-smoothstep(.2,.7,fwidth(bk.y));wall*=mix(1.,mix(1.+.25*(h1(floor(bk))-.5),1.35,mo*.4),am);wall=mix(wall,vec3(.7,.67,.62)*(.8+.3*nB.b),bx(f,vec4(r.x-.05,r.y+.05,r.z-.05,r.w+.06),w)*(1.-win)*(1.-gFar));}
else if(sty>2.5&&sty<3.5){vec2 pn=min(f,1.-f)*cz;wall*=.72+.28*smoothstep(.015,.05,min(pn.x,pn.y));}
if(shop)wall=mix(wall,wall*.55,.6);
diffuseColor.rgb=mix(wall*(1.-sh*.4),sty>1.5&&sty<2.5?diffuseColor.rgb*.55:vec3(.035,.045,.055),gW);diffuseColor.rgb=mix(diffuseColor.rgb,sty>1.5&&sty<2.5?vec3(.07,.08,.09):sty<.5?vec3(.86,.84,.8):vec3(.16,.16,.17),fr);
diffuseColor.rgb*=mix(.55,1.,smoothstep(0.,2.4,vW.y));}`,
      roughnessmap_fragment: 'roughnessFactor=mix(.86,sty<-.5?.8:.045,gW);if(gFr>.5)roughnessFactor=.4;', metalnessmap_fragment: 'metalnessFactor=sty>1.5&&sty<2.5?gW*.82:gW*.25;',
      normal_fragment_maps: `if(gW>.3&&gFar<.9){vec2 c=floor(vU);vec3 T=normalize(cross(vec3(0.,1.,0.),normalize(vNW)));vec3 k=T*(h1(c+seed)-.5)*.035+vec3(0.,(h1(c.yx+seed*2.)-.5)*.035,0.);k+=(texture2D(nz,vec2(dot(vW,T),vW.y)*.06).xyx-.5)*.02;normal=normalize(normal+(viewMatrix*vec4(k,0.)).xyz);}`,
      emissivemap_fragment: 'totalEmissiveRadiance+=gE*1.25;' } });
  if (low) { const old = S.wall.onBeforeCompile; S.wall.onBeforeCompile = (s, gl) => { old(s, gl); s.fragmentShader = '#define PZLOW\n' + s.fragmentShader; }; }

  // ----- 도로: 차선·횡단보도·정지선·아스팔트·물웅덩이를 세상 좌표로 바로 그려요 -----
  const nsA = F.NS.map((r) => `vec2(${r.x.toFixed(1)},${r.w.toFixed(1)})`).join(), ewA = F.EW.map((r) => `vec2(${r.z.toFixed(1)},${r.w.toFixed(1)})`).join();
  S.road = hook(std({ color: 0x34353b, roughness: 0.8, envMapIntensity: 0.55 }), 'pzroad' + low, U, { vh: '', head: `uniform float night,wet,tm;uniform sampler2D mT;uniform mat4 mM;uniform float mOn;const vec2 NS[${F.NS.length}]=vec2[${F.NS.length}](${nsA});const vec2 EW[${F.EW.length}]=vec2[${F.EW.length}](${ewA});float gP,gL;
float ln(float d,float hw){float w=max(fwidth(d),.004)*.8;return 1.-smoothstep(hw-w,hw+w,abs(d));}float dash(float s,float on,float per){float f=mod(s,per);float w=max(fwidth(s),.01);return smoothstep(0.,w,f)*(1.-smoothstep(on,on+w,f));}
vec3 refl(vec3 w,vec2 b,float l,float k){vec4 p=mM*vec4(w,1.);vec2 u=p.xy/p.w+b;vec3 s=vec3(0.);float a=0.,j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5;for(int i=0;i<7;i++){float f=(float(i)-3.+j)/3.,g=1.-f*f*.7;s+=g*min(textureLod(mT,clamp(u+vec2(0.,f*k),.002,.998),l).rgb,vec3(6.));a+=g;}return s/a;}`, at: {
      color_fragment: `{vec2 P=vW.xz;vec3 a=texture2D(nz,P*.019).rgb,b=texture2D(nz,P.yx*.17).rgb,g=texture2D(nz,P*1.35).rgb;float D=length(cameraPosition-vW);vec3 c=diffuseColor.rgb*(.62+.55*a.b)*(.8+.34*b.b);c*=mix(1.,.45+1.05*g.b,smoothstep(32.,4.,D));
vec2 dx=vec2(1e3,9.),dz=vec2(1e3,9.);for(int i=0;i<${F.NS.length};i++)if(abs(P.x-NS[i].x)<abs(dx.x))dx=vec2(P.x-NS[i].x,NS[i].y);for(int i=0;i<${F.EW.length};i++)if(abs(P.y-EW[i].x)<abs(dz.x))dz=vec2(P.y-EW[i].x,EW[i].y);
if(P.x<-413.&&abs(P.y)<6.5){dz=vec2(P.y,6.);}if(P.x>-139.&&P.x<-25.5&&abs(P.y)<8.)dz=vec2(60.,6.);bool inX=abs(dx.x)<dx.y,inZ=abs(dz.x)<dz.y;float m=0.;vec3 mc=vec3(.82,.81,.77);
// 바퀴가 지나간 자리는 반들반들 어두워요
float tr=0.;if(inX&&!inZ){float q=dx.y>7.?min(abs(abs(dx.x)-2.6),abs(abs(dx.x)-6.2)):abs(abs(dx.x)-2.3);tr=1.-smoothstep(.0,.55,abs(q-.8));}else if(inZ&&!inX)tr=1.-smoothstep(.0,.55,abs(abs(abs(dz.x)-2.6)-.8));c*=1.-.2*tr;
float eX=abs(dz.x)-dz.y,eZ=abs(dx.x)-dx.y; // 교차로까지 남은 거리
if(inX&&!inZ){float cr=smoothstep(4.4,4.5,eX);float yl=max(ln(abs(dx.x)-.16,.06),0.)*cr;c=mix(c,vec3(.78,.52,.09)*(.8+.4*b.b),yl*(.65+.35*b.b)*step(.28,g.b*.6+b.b*.4));
if(dx.y>7.)m=max(m,ln(abs(dx.x)-4.35,.07)*dash(P.y,3.,8.)*cr);m=max(m,ln(abs(dx.x)-(dx.y-(dx.y>7.?.45:2.55)),.05)*cr);m=max(m,bx2(vec2(dx.x*sign(dz.x),eX),vec4(-dx.y+.5,-.35,4.6,5.05)));m=max(m,step(.9,eX)*step(eX,3.9)*dash(dx.x+20.,.5,1.05)*step(abs(dx.x),dx.y-.4));}
else if(inZ&&!inX){float cr=smoothstep(4.4,4.5,eZ);float yl=ln(dz.x,.07)*dash(P.x,3.,6.)*cr;c=mix(c,vec3(.78,.52,.09),yl*(.6+.4*b.b));m=max(m,ln(abs(dz.x)-(dz.y-.4),.05)*cr);m=max(m,bx2(vec2(-dz.x*sign(dx.x),eZ),vec4(-dz.y+.5,-.35,4.6,5.05)));m=max(m,step(.9,eZ)*step(eZ,3.9)*dash(dz.x+20.,.5,1.05)*step(abs(dz.x),dz.y-.4));}
c=mix(c,mc*(.75+.4*b.b),m*(.55+.45*smoothstep(.25,.5,g.b*.5+b.b*.5)));
float cx=1.-smoothstep(.0,.02,abs(texture2D(nz,P*.043+a.xy*.06).b-.5)-.0015);c*=1.-.4*cx*smoothstep(60.,14.,D);
gL=m;gP=smoothstep(.47,.64,texture2D(nz,P*.031).b*.72+texture2D(nz,P.yx*.11).b*.28)*wet;diffuseColor.rgb=c*mix(1.,.42,gP)*mix(1.,.7,wet);}`,
      roughnessmap_fragment: 'roughnessFactor=mix(mix(.82,.5,wet),.05,gP);', normal_fragment_maps: `{vec3 g1=texture2D(nz,vW.xz*1.35).rgb,g2=texture2D(nz,vW.xz*.17).rgb;vec2 b=((g1.xy-.502)*.75+(g2.xy-.502)*.25)*(1.-gP);normal=normalize(normal+(viewMatrix*vec4(b.x,0.,b.y,0.)).xyz);}`,
      opaque_fragment: `={vec3 V=normalize(cameraPosition-vW);float f=pow(1.-max(V.y,0.),4.),D=length(cameraPosition-vW);if(mOn>.5&&wet>.01){vec2 rp=(texture2D(nz,vW.xz*.55+vec2(tm*.03,-tm*.02)).xy-.502)*mix(.03,.007,gP);rp.x*=.45;outgoingLight=mix(outgoingLight,refl(vW,rp,mix(2.6,.9,gP),mix(.1,.03,gP)),clamp(mix(.1+.5*f,.34+.6*f,gP),0.,.92)*wet);}}\n#include <opaque_fragment>` } });
  { const old = S.road.onBeforeCompile; S.road.onBeforeCompile = (s, gl) => { old(s, gl); s.fragmentShader = s.fragmentShader.replace('float ln(float d', 'float bx2(vec2 p,vec4 r){vec2 w=max(fwidth(p),vec2(.004))*.8;return smoothstep(r.x-w.x,r.x+w.x,p.x)*smoothstep(r.y+w.x,r.y-w.x,p.x)*smoothstep(r.z-w.y,r.z+w.y,p.y)*smoothstep(r.w+w.y,r.w-w.y,p.y);}\nfloat ln(float d'); }; }

  // ----- 보도와 광장 바닥: 돌판 무늬. st.x 0 보도, 1 광장, 2 풀밭, 3 콘크리트, 4 나무판 -----
  S.pave = hook(std({ color: 0xb9b2a6, roughness: 0.75, envMapIntensity: 0.6 }), 'pzpave' + low, U, { vh: 'attribute float kd;varying float vD;', vs: 'vD=kd;', head: `varying float vD;uniform float night,wet;float gP;float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float gr(vec2 p,float s,float w){vec2 f=abs(fract(p/s-.5)-.5)*s,a=fwidth(p)*.8;vec2 l=smoothstep(vec2(w)-a,vec2(w)+a,f);return mix(l.x*l.y,1.,smoothstep(s*.15,s*.6,max(a.x,a.y)));}`, at: {
      color_fragment: `{vec2 P=vW.xz;vec3 a=texture2D(nz,P*.021).rgb,b=texture2D(nz,P.yx*.23).rgb,g=texture2D(nz,P*1.7).rgb;vec3 c;gP=0.;
if(vD<.5){vec2 t=floor(P/.8);c=mix(vec3(.46,.43,.4),vec3(.56,.51,.46),h2(t));float wv=sin(P.y*.55+sin(P.x*.5)*1.2);c=mix(c,vec3(.26,.25,.27),step(.72,abs(wv))*step(4.,P.x+0.)*step(-7.,P.x)*.0);c*=mix(.62,1.,gr(P,.8,.012));}
else if(vD<1.5){vec2 q=P-vec2(${F.PLAZA.cx.toFixed(1)},0.);float r=length(q),an=atan(q.y,q.x);float ring=step(.5,fract(r/6.4)),k=floor(an/6.28318*48.);float ri=floor(r/.8),na=max(6.,floor(6.28318*(ri+.5)*.8/1.25)),af=(an/6.28318+.5)*na+mod(ri,2.)*.5;vec2 t=vec2(ri,floor(af));float sun=step(abs(fract(an/6.28318*16.)-.5),.5*(1.-smoothstep(10.,46.,r)))*step(r,46.);
vec3 A=vec3(.60,.52,.44),B=vec3(.30,.29,.33),C=vec3(.58,.33,.26);c=mix(A,B,sun*.85);float e=smoothstep(.12,.05,abs(r-14.))+smoothstep(.3,.2,abs(r-22.))+smoothstep(.12,.05,abs(r-46.));c=mix(c,C,clamp(e,0.,1.));if(r>46.){vec2 u=floor(P/2.4);c=mix(A,mix(B,C,step(.5,h2(u+3.))),step(.5,mod(u.x+u.y,2.))*.55);}float fr2=fwidth(r),gx=r<46.?mix(mix(.62,1.,smoothstep(0.,.02+fr2,abs(fract(r/.8-.5)-.5)*.8)*smoothstep(0.,.02+fr2,abs(fract(af-.5)-.5)*1.25)),.9,smoothstep(.1,.5,fr2)):gr(P,.8,.012);c*=gx*(.86+.28*h2(r<46.?t:floor(P/.8)));gP=smoothstep(.5,.66,texture2D(nz,P*.027).b*.75+texture2D(nz,P.yx*.09).b*.25)*wet*.9;}
else if(vD<2.5){c=mix(vec3(.10,.17,.045),vec3(.23,.27,.08),a.b);c*=.55+.85*g.b;c=mix(c,vec3(.3,.25,.15),smoothstep(.62,.8,b.b)*.4);}
else if(vD<3.5){c=vec3(.40,.40,.39)*gr(P,6.,.03);float ck=1.-smoothstep(0.,.02,abs(b.b-.5)-.001);c*=1.-.1*ck;}
else{vec2 t=vec2(floor(P.x/.28),floor(P.y/3.4+h2(vec2(floor(P.x/.28),1.))));c=mix(vec3(.36,.22,.13),vec3(.55,.37,.23),h2(t));c*=.75+.4*texture2D(nz,vec2(P.x*.9,P.y*.06)).b;c*=mix(.35,1.,smoothstep(.0,.03+fwidth(P.x),abs(fract(P.x/.28-.5)-.5)*.28));}
c*=(.74+.42*a.b)*(.86+.24*b.b);if(vD>3.6||vD<1.6)c*=1.06;diffuseColor.rgb=c*mix(1.,.45,gP);}`,
      roughnessmap_fragment: 'roughnessFactor=vD>1.5&&vD<2.5?.95:mix(mix(.78,.6,wet),.05,gP);', normal_fragment_maps: '{vec2 b=(texture2D(nz,vW.xz*1.7).xy-.502)*(vD>1.5&&vD<2.5?1.5:.3)*(1.-gP);normal=normalize(normal+(viewMatrix*vec4(b.x,0.,b.y,0.)).xyz);}' } });

  // ----- 산과 모래밭 -----
  S.land = hook(std({ color: 0xffffff, roughness: 0.95, envMapIntensity: 0.55 }), 'pzland' + low, U, { head: 'uniform float night,tm;varying vec3 vN2;varying float vDes;', vh: 'attribute float des;varying float vDes;varying vec3 vN2;', vs: 'vN2=mat3(modelMatrix)*normal;vDes=des;', at: {
    color_fragment: `{vec2 P=vW.xz;vec3 a=texture2D(nz,P*.0067).rgb,b=texture2D(nz,P.yx*.047).rgb,g=texture2D(nz,P*.6).rgb;float up=normalize(vN2).y,D=length(cameraPosition-vW);
vec3 gc=mix(vec3(.085,.14,.035),vec3(.27,.26,.09),smoothstep(.3,.72,a.b));gc*=.62+.8*b.b;gc*=mix(1.,.5+1.*g.b,smoothstep(90.,8.,D));vec3 rc=vec3(.34,.27,.22)*(.42+.62*texture2D(nz,vec2((P.x+P.y)*.0045,vW.y*.011)+a.b*.05).b+.5*texture2D(nz,vec2((P.x-P.y)*.019,vW.y*.0035)).b)*(.8+.4*g.b);
vec3 sc=vec3(.80,.63,.44)*(.86+.2*b.b);sc*=1.-.08*smoothstep(.4,.7,g.b);float rip=sin(vW.x*3.6+a.b*30.+b.b*6.);sc*=1.+.035*rip*smoothstep(50.,6.,D);
float wd=smoothstep(-820.,-960.,P.x),sn=smoothstep(mix(120.,106.,wd),mix(205.,146.,wd),vW.y+(a.b-.5)*mix(70.,40.,wd))*smoothstep(.55,.8,up);gc=mix(gc,rc*vec3(.95,.92,.95),smoothstep(70.,150.,vW.y+(b.b-.5)*50.));gc=mix(gc,vec3(.86,.88,.95),sn);rc=mix(rc,vec3(.8,.83,.9),sn*.5);// 사막: 붉은 바위 띠와 모래. 들판: 네모난 밭
lSn=sn*smoothstep(.55,.75,up);{float fo=smoothstep(-700.,-860.,P.x)*smoothstep(-560.,-600.,P.y)*(1.-sn);gc=mix(gc,mix(vec3(.15,.105,.05),vec3(.11,.135,.04),smoothstep(.35,.65,b.b))*(.55+.9*g.b),fo*.8);}float des=smoothstep(.35,.65,vDes+(b.b-.5)*.35);if(des>.001){float st=vW.y*.16+a.b*2.4+b.b*.5;vec3 r2=mix(vec3(.34,.095,.035),vec3(.52,.2,.08),smoothstep(.25,.75,.5+.5*sin(st*3.1)));r2=mix(r2,vec3(.68,.38,.2),smoothstep(.8,.97,sin(st*1.37+1.)));r2*=(.7+.5*b.b)*(.82+.36*g.b);vec3 s2=mix(vec3(.5,.21,.08),vec3(.64,.33,.14),a.b)*(.86+.24*b.b);s2*=1.+.05*sin(P.x*1.9+P.y*.7+a.b*26.+b.b*5.)*smoothstep(60.,8.,D);s2=mix(s2,vec3(.3,.25,.09)*(.7+.6*g.b),smoothstep(.6,.76,b.b)*.4);gc=mix(gc,s2,des);rc=mix(rc,r2,des);}
{vec2 q=P/vec2(118.,86.),c0=floor(q),f=fract(q);float hh=fract(sin(dot(c0,vec2(41.3,289.1)))*4375.5),zone=max(smoothstep(-1000.,-1030.,P.x)*smoothstep(-1840.,-1800.,P.x)*smoothstep(-330.,-300.,P.y)*smoothstep(610.,580.,P.y),smoothstep(-470.,-500.,P.x)*smoothstep(-1840.,-1800.,P.x)*smoothstep(1600.,1630.,P.y)*smoothstep(2440.,2410.,P.y));if(zone>.01&&hh>.34){vec2 e=smoothstep(vec2(0.),vec2(.03,.045),f)*smoothstep(vec2(1.),vec2(.97,.955),f);float rw=hh>.7?P.x:P.y,w=fwidth(rw)*1.1,row=mix(.5+.5*sin(rw*3.4),.5,smoothstep(.4,1.4,w));vec3 cr=hh>.82?mix(vec3(.2,.26,.05),vec3(.86,.6,.05),row*.75+.2*g.b):hh>.62?mix(vec3(.42,.31,.1),vec3(.74,.57,.24),row*.6+.4*g.b):hh>.48?mix(vec3(.16,.1,.06),vec3(.3,.2,.12),row):mix(vec3(.08,.13,.03),vec3(.2,.34,.08),row);gc=mix(gc,cr*(.8+.35*b.b),zone*e.x*e.y);}}
float sand=smoothstep(2.6,1.1,vW.y+(b.b-.5)*1.6);sand*=mix(1.,.0,des*smoothstep(-.9,-.2,vW.y));sand*=mix(1.,smoothstep(-.5,-1.2,vW.y),smoothstep(-30.,-70.,P.x)*(1.-des));vec3 c=mix(mix(gc,rc,1.-smoothstep(.62,.82,up+(b.b-.5)*.3)),sc,sand);float wl=smoothstep(.55,-.1,vW.y-(${F.SEA.toFixed(2)})-.25*sin(tm*.55+P.y*.05)+(a.b-.5)*.5);c*=mix(1.,.52,wl);diffuseColor.rgb=c;roughnessFactor2=mix(.95,.22,wl);}`,
    roughnessmap_fragment: 'roughnessFactor=roughnessFactor2;', normal_fragment_maps: '{' + (low ? '' : 'vec3 wn=normalize(vN2);float cf=smoothstep(.86,.6,wn.y);if(cf>.01){vec3 B=pow(abs(wn),vec3(3.));B/=B.x+B.y+B.z;vec2 q=vec2(0.);float a1=1.;vec3 T=normalize(vec3(wn.z,0.,-wn.x)+1e-4);for(int i=0;i<3;i++){float k=i==0?.0085:i==1?.027:.085;vec3 X=texture2D(nz,vec2(vW.z*.8,vW.y)*k).rgb,Z=texture2D(nz,vec2(vW.x*.8,vW.y)*k+.3).rgb;vec3 m=(X*B.x+Z*B.z)/max(B.x+B.z,.01);q+=(m.xy-.502)*a1*(i==2?smoothstep(260.,60.,length(cameraPosition-vW)):i==1?smoothstep(900.,250.,length(cameraPosition-vW)):1.);a1*=.75;}normal=normalize(normal+(viewMatrix*vec4((T*q.x+vec3(0.,q.y,0.))*2.1*cf,0.)).xyz);}') + 'vec2 b=(texture2D(nz,vW.xz*.6).xy-.502)*.9+(texture2D(nz,vW.zx*.047).xy-.502)*.6;normal=normalize(normal+(viewMatrix*vec4(b.x,0.,b.y,0.)).xyz);}' } });
  { const old = S.land.onBeforeCompile; S.land.onBeforeCompile = (s, gl) => { old(s, gl); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nfloat roughnessFactor2=.95,lSn=0.;'); }; }
  return S;
}
