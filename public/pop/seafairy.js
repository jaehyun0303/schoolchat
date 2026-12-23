// 바다요정 쿠키 모델 준비: 동작 만들기, 칼을 손에 쥐이기, 머리카락과 드레스에 물 입히기
// 모델: "Sea Fairy Cookie (AR TOUR)" by Zeeperzy (https://sketchfab.com/Zeeperzy), CC-BY-4.0
//       https://sketchfab.com/3d-models/sea-fairy-cookie-ar-tour-88cfa88d649f49aea528be3218332baf
//       크기, 칼 위치, 재질(물 셰이더)을 바꾸고 동작을 더했어요
export const TIME = { value: 0 };
const NOISE = `
uniform float uSea;varying vec3 vSea;varying float vHair;
float sh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float sn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(sh(i),sh(i+vec2(1,0)),f.x),mix(sh(i+vec2(0,1)),sh(i+vec2(1,1)),f.x),f.y);}
float sf(vec2 p){return sn(p)*.55+sn(p*2.03+7.)*.3+sn(p*4.1+3.)*.15;}
float caus(vec2 p){vec2 q=p+vec2(sf(p*.7+uSea*.35),sf(p*.7-uSea*.3+9.))*1.7;return pow(1.-abs(sf(q*1.25)*2.-1.),6.);}`;
// 머리카락은 통째로 물, 몸은 파란 천(드레스)만 물이에요
function water(THREE, map, hair) {
  const m = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, transparent: hair, color: map ? 0xffffff : 0x54acf6 });
  m.onBeforeRender = () => { TIME.value = (performance.now() / 1000) % 600; };
  m.customProgramCacheKey = () => 'sea' + hair;
  m.onBeforeCompile = (s) => {
    s.uniforms.uSea = TIME;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uSea;varying vec3 vSea;varying float vHair;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vSea=position;${hair ? `{float s=position.y-length(position.xz)*.85;float a=smoothstep(105.,40.,position.y);transformed+=normal*a*(sin(s*.13+uSea*4.2)*1.3+sin(s*.27+uSea*6.1+position.x*.1)*.6);}` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + NOISE)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float wet=${hair ? '1.' : 'smoothstep(.12,.32,diffuseColor.b-diffuseColor.r)'};
if(wet>.01){
  float s=vSea.y-length(vSea.xz)*.85, w=${hair ? 'vSea.x+vSea.z*.6' : 'atan(vSea.x,vSea.z)*13.'};
  vec2 f=vec2(w*.085,s*.03+uSea*.85);
  float big=sf(f*vec2(1.5,1.)), st=sf(f*vec2(4.2,1.35)+big*1.3), c=caus(vec2(w*.055,s*.05+uSea*.42)), fr=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.2);
  vec3 col=mix(vec3(.012,.115,.42),vec3(.05,.42,.86),smoothstep(.25,.75,big));
  col=mix(col,vec3(.3,.78,1.),smoothstep(.55,.8,st)*.75);
  col+=vec3(.45,.85,1.)*c*.5+vec3(.35,.75,1.)*fr*.55;
  float end=${hair ? 'smoothstep(24.,4.,vSea.y)*.75' : 'smoothstep(13.,2.,vSea.y)'};
  float foam=smoothstep(.62,.74,sf(vec2(w*.17,s*.11+uSea*1.5))+end*.36)*(.25+.75*end)+smoothstep(.8,.87,st)*.7;
  float spark=smoothstep(.93,.99,sh(floor(vec2(w*.6,s*.6+uSea*6.))))*smoothstep(.5,.8,st);
  col=mix(col,vec3(.93,.99,1.),clamp(foam+spark,0.,1.));
  diffuseColor.rgb=mix(diffuseColor.rgb,col,wet); totalEmissiveRadiance+=col*wet*.16;
  ${hair ? 'diffuseColor.a=clamp(.8+fr*.1+foam*.3+c*.15,0.,1.);' : ''}
}`);
  };
  return m;
}

export function prep(THREE, g) {
  const S = g.scene, names = {}, V = THREE.Vector3, Q = THREE.Quaternion, B = {}, find = (n) => { for (const k in B) if (k.includes(n)) return B[k]; return null; };
  S.updateMatrixWorld(true); S.traverse((o) => { if (o.isBone) B[o.name] = o; });
  S.traverse((o) => {
    if (!o.isMesh) return; const n = o.material.name, t = o.material.map, hair = /Hair/.test(n);
    o.material = hair ? water(THREE, t, true) : /74|76|78|80/.test(o.name) ? new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }) : water(THREE, t, false); o.castShadow = true; o.frustumCulled = false; if (hair) o.renderOrder = 1;
  });
  // 칼: 손뼈 아래로 옮겨요. 날은 팔을 따라 뻗고, 앞으로 조금 기울여요
  const hand = find('R_Hand'), wp = find('Point_Weapon_01'), hw = hand.getWorldPosition(new V()), dir = new V(-0.95, -0.31, 0.62).normalize(), rot = new Q().setFromUnitVectors(new V(0, -1, 0), dir), wq = rot.multiply(wp.getWorldQuaternion(new Q())), ws = wp.getWorldScale(new V()).multiplyScalar(1.25);
  hand.add(wp); new THREE.Matrix4().copy(hand.matrixWorld).invert().multiply(new THREE.Matrix4().compose(hw, wq, ws)).decompose(wp.position, wp.quaternion, wp.scale);
  // 동작: 뼈마다 "모델 기준으로 얼마나 돌릴지"를 적으면 뼈 기준으로 바꿔서 넣어요 (x 앞뒤로 숙이기, y 좌우로 돌기, z 옆으로 기울기)
  const N = 24, pq = new Q(), e = new THREE.Euler();
  const clip = (name, T, rots, moves) => {
    const tr = [], ts = Array.from({ length: N + 1 }, (_, i) => i / N * T);
    for (const [n, f] of rots) { const b = find(n); if (!b) continue; const p = b.parent.getWorldQuaternion(new Q()), pi = p.clone().invert(), v = []; for (let i = 0; i <= N; i++) { pq.setFromEuler(e.set(...f(i / N * Math.PI * 2))); pi.clone().multiply(pq).multiply(p).multiply(b.quaternion).toArray(v, i * 4); } tr.push(new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', ts, v)); }
    for (const [n, f] of moves) { const b = find(n); if (!b) continue; const m3 = new THREE.Matrix3().setFromMatrix4(b.parent.matrixWorld).invert(), v = []; for (let i = 0; i <= N; i++) new V(...f(i / N * Math.PI * 2)).applyMatrix3(m3).add(b.position).toArray(v, i * 3); tr.push(new THREE.VectorKeyframeTrack(b.name + '.position', ts, v)); }
    return new THREE.AnimationClip(name, T, tr);
  };
  const s = Math.sin, hair = (a, k) => [2, 3, 4, 5, 6].map((i) => [`Bone_Hair_00${i}`, (t) => [s(t - i * 0.9) * a, s(t - i * 0.8 + 1) * a * 0.5, s(t * k - i * 0.7) * a * 0.6]]);
  const all = ['Foot', 'Thigh', 'Spine_', 'Spine1'], lift = (f) => all.map((n) => [n, f(n)]);
  const idle = clip('idle', 3.2, [['Spine1', (t) => [0.02 + s(t) * 0.02, 0, 0]], ['Head', (t) => [s(t - 0.6) * 0.03, s(t) * 0.04, 0]], ['L_UpperArm', (t) => [0, 0, -0.78 - s(t) * 0.05]], ['R_UpperArm', (t) => [0, 0, 0.72 + s(t) * 0.05]], ...hair(0.07, 1)], lift((n) => (t) => [0, n === 'Foot' ? 0 : s(t) * 0.05, 0]));
  // 다리가 없는 긴 드레스라서, 몸을 앞으로 기울이고 물 위를 미끄러지듯 가요
  const run = clip('run', 0.9, [['Spine_', () => [0.12, 0, 0]], ['Spine1', (t) => [0.2, s(t) * 0.1, s(t) * 0.05]], ['Head', (t) => [-0.12, -s(t) * 0.08, 0]], ['L_UpperArm', (t) => [0.55 + s(t) * 0.2, 0, -0.62]], ['R_UpperArm', (t) => [0.45 - s(t) * 0.2, 0, 0.6]], ...hair(0.13, 1)], lift((n) => (t) => ({ Foot: [s(t) * 0.35, 0.05, -0.85], Thigh: [s(t) * 0.12, 0.1 + s(t * 2) * 0.08, -0.12], Spine_: [0, 0.12 + s(t * 2) * 0.09, 0.02], Spine1: [0, 0.1 + s(t * 2) * 0.09, 0.14] }[n])));
  for (const [k, n] of [['RightArm', 'R_UpperArm'], ['RightForeArm', 'R_Forearm'], ['RightHand', 'R_Hand'], ['Spine1', 'Spine1'], ['Head', 'Head']]) names[k] = find(n).name;
  const box = 8.9, w = new THREE.Group(); S.scale.multiplyScalar(1 / box); w.add(S); return { scene: w, idle, run, names }; // 키를 1로 (산호 장식까지)
}
