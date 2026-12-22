// 모든 팡이가 함께 쓰는 3D 이펙트. 다른 *_vfx3d.js와 쓰는 방법이 같아요: EFFECTS.이름(THREE, { r, len, life, enemy, low })
export const EFFECTS = {
  // 다시 나온 뒤 잠깐 지켜 주는 보호막. 원점 = 발밑, r = 반지름, len = 높이, life = 초. 마지막 0.4초 동안 깜빡이며 사라져요
  spawn_shield: (THREE, o = {}) => {
    const r = o.r || 1, H = o.len || 2.3, L = o.life || 2, c = new THREE.Color(o.enemy ? 0xff5a6e : 0x4fc3ff), object = new THREE.Group();
    const u = { uT: { value: 0 }, uL: { value: L }, uC: { value: c } }, geo = new THREE.SphereGeometry(1, o.low ? 20 : 32, o.low ? 14 : 22);
    const mat = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, side: THREE.FrontSide, toneMapped: false,
      vertexShader: 'varying vec3 vN,vV,vO;void main(){vO=position;vN=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}',
      fragmentShader: `uniform float uT,uL;uniform vec3 uC;varying vec3 vN,vV,vO;
        void main(){float f=pow(1.-max(dot(normalize(vN),normalize(vV)),0.),2.2);
          vec2 p=vec2(atan(vO.x,vO.z)*2.8648,vO.y*3.4);p.x+=.5*mod(floor(p.y),2.);vec2 q=abs(fract(p)-.5);float hx=smoothstep(.36,.5,max(q.x,q.y));
          float w=exp(-pow(abs(vO.y-(fract(uT*.8)*2.4-1.2))*7.,2.));
          float io=smoothstep(0.,.15,uT)*(1.-smoothstep(uL-.12,uL,uT));if(uT>uL-.4)io*=.55+.45*sin(uT*40.);
          gl_FragColor=vec4(mix(uC,vec3(1.),f*.55+w*.3),(f*.85+hx*(.1+w*.45)+.07)*io);}`,
    });
    const m = new THREE.Mesh(geo, mat); m.scale.set(r, H / 2, r); m.position.y = H / 2; m.renderOrder = 7; m.frustumCulled = false; object.add(m);
    return { object, update(t) { u.uT.value = t; const k = Math.min(1, t / 0.18), s = k * (1 + 0.18 * Math.sin(k * Math.PI)); m.scale.set(r * s, (H / 2) * s, r * s); return (object.visible = t < L); }, dispose() { geo.dispose(); mat.dispose(); object.removeFromParent(); } };
  },
};
