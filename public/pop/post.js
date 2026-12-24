// 이야기 애니메이션의 화면 효과: 빛 번짐, 아지랑이, 충격 때 번지는 색, 화면 색감. 기기가 못 버티면 스스로 꺼져요
const VS = 'varying vec2 q;void main(){q=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';

export function makePost(THREE, r, low) {
  if (!r.extensions.has('EXT_color_buffer_float') && !r.extensions.has('EXT_color_buffer_half_float')) return null;
  const NB = low ? 4 : 6, rt = (d, s) => { const o = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: d, samples: s }); o.texture.generateMipmaps = false; return o; };
  const main = rt(true, low ? 0 : 4); main.isXRRenderTarget = true; main.texture.colorSpace = THREE.SRGBColorSpace; // 화면에 바로 그릴 때와 같은 색으로, 1보다 밝은 빛도 남겨요
  const mips = Array.from({ length: NB }, () => rt(false, 0)), ups = Array.from({ length: NB - 1 }, () => rt(false, 0)), px = { value: new THREE.Vector2() };
  const mk = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: 'varying vec2 q;' + fs, depthTest: false, depthWrite: false, toneMapped: false });
  const uA = { value: null }, uB = { value: null }, uF = { value: 0 };
  const down = mk('uniform sampler2D uA;uniform vec2 px;uniform float uF;vec3 g(vec2 o){vec3 c=min(texture2D(uA,q+o*px).rgb,vec3(6.));if(uF>.5){float m=max(c.r,max(c.g,c.b));c*=smoothstep(.97,1.7,m)*.8;}return c;}void main(){vec3 c=g(vec2(0.))*.25+(g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.125+(g(vec2(-2.,0.))+g(vec2(2.,0.))+g(vec2(0.,-2.))+g(vec2(0.,2.)))*.0625;gl_FragColor=vec4(c,1.);}', { uA, px, uF });
  const up = mk('uniform sampler2D uA,uB;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){float w=(i==0?2.:1.)*(j==0?2.:1.);c+=texture2D(uA,q+vec2(float(i),float(j))*px).rgb*w;}gl_FragColor=vec4(c/16.*.92+texture2D(uB,q).rgb,1.);}', { uA, uB, px });
  const P = { bloom: 0.55, blur: 0, bx: 0.5, by: 0.5, heat: [0, 0, 0, 0], con: 1, vig: 0.3, tint: new THREE.Color(1, 1, 1) };
  const cu = { uA, uB, uT: { value: 0 }, uBl: { value: 0 }, uR: { value: new THREE.Vector3() }, uH: { value: new THREE.Vector4() }, uG: { value: new THREE.Vector2() }, uC: { value: P.tint }, uS: { value: 1 } };
  const comp = mk(`uniform sampler2D uA,uB;uniform float uT,uBl,uS;uniform vec3 uR,uC;uniform vec4 uH;uniform vec2 uG;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
void main(){vec2 u=q;if(uH.w>.001){vec2 d=(u-uH.xy)*vec2(uS,1.);float k=smoothstep(uH.z,0.,length(d*vec2(1.,.62)))*uH.w;vec2 p=vec2(u.x*uS,u.y)*22.;u+=(vec2(n2(p-vec2(0.,uT*7.)),n2(p+vec2(9.,-uT*8.)))-.5)*.022*k;}
vec3 c;if(uR.z>.002){vec2 d=(uR.xy-u)*uR.z;c=vec3(0.);float w=0.;for(int i=0;i<${low ? 6 : 12};i++){float f=(float(i)+h(q*917.+uT))/${low ? 6 : 12}.;vec3 e=vec3(1.+f*.6,1.,1.6-f*.6);vec2 s=u+d*f*.38;c+=texture2D(uA,s).rgb*e;w+=1.;}c/=w*vec3(1.3,1.,1.3);}else c=texture2D(uA,u).rgb;
c=c*uC+texture2D(uB,u).rgb*uBl;c=(c-.5)*uG.x+.5;c*=1.-uG.y*pow(length((q-.5)*vec2(1.05,1.25))*1.25,2.6);c=max(c,0.);float m=max(c.r,max(c.g,c.b));if(m>.88){float k=1.-exp(-(m-.88)/.3)*.12;c=mix(min(c,vec3(1.)),mix(c*k/m,vec3(k),smoothstep(1.4,3.6,m)*.6),.5);}gl_FragColor=vec4(c+(h(q*731.+uT)-.5)*.012,1.);}`, cu);
  const sc = new THREE.Scene(), cam = new THREE.Camera(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const quad = new THREE.Mesh(g, down); quad.frustumCulled = false; sc.add(quad);
  const pass = (m, to) => { quad.material = m; r.setRenderTarget(to); r.render(sc, cam); }, size = new THREE.Vector2(); let W = 0, H = 0, slow = 0, last = 0, off = false;
  return {
    P, warm: (s, c) => { r.setRenderTarget(main); const q = r.compileAsync(s, c); r.setRenderTarget(null); return q; },
    render(s, c, t) {
      const now = performance.now(), gap = now - last; last = now; if (gap > 48 && gap < 400) slow++; else if (slow > 0) slow -= 0.5; if (slow > 45 && !this.keep) off = true; // 1~2초 내내 버벅이면 그냥 그려요
      if (off) { r.setRenderTarget(null); return r.render(s, c); }
      r.getDrawingBufferSize(size); if (size.x !== W || size.y !== H) { W = size.x; H = size.y; main.setSize(W, H); let w = W, h = H; mips.forEach((m, i) => { const k = low && !i ? 4 : 2; w = Math.max(2, w / k | 0); h = Math.max(2, h / k | 0); m.setSize(w, h); if (i < NB - 1) ups[i].setSize(w, h); }); }
      r.setRenderTarget(main); r.render(s, c); let src = main; mips.forEach((m, i) => { uA.value = src.texture; px.value.set(1 / src.width, 1 / src.height); uF.value = i ? 0 : 1; pass(down, m); src = m; });
      for (let i = NB - 2; i >= 0; i--) { uA.value = src.texture; uB.value = mips[i].texture; px.value.set(1 / src.width, 1 / src.height); pass(up, ups[i]); src = ups[i]; }
      uA.value = main.texture; uB.value = src.texture; cu.uT.value = t % 10; cu.uBl.value = P.bloom / (NB * 0.55); cu.uR.value.set(P.bx, P.by, P.blur); cu.uH.value.fromArray(P.heat); cu.uG.value.set(P.con, P.vig); cu.uS.value = W / H; pass(comp, null);
    },
    dispose() { for (const o of [main, ...mips, ...ups]) o.dispose(); for (const m of [down, up, comp]) m.dispose(); g.dispose(); }
  };
}
