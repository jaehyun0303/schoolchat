// 셰이더 글에 박힌 숫자(맞은 자리, 크기, 길이)를 변수로 빼 줘요. 그림은 똑같아요.
// 이펙트들은 크기를 '0.177'처럼 글에 바로 써 넣어서, 숫자가 하나만 달라도 그래픽 장치가 셰이더를 처음부터 다시 만들었어요. 그때마다 화면이 멈칫했어요.
const TOK = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|\bconst\b|[{};]|(^|[(,=*/+\-<>?:]\s*)(-?)(\d+\.\d{3,4})(?![\d.eEfF])|(\d+\.\d{3,4})(?![\d.eEfF])/g, MAX = 200, seen = new Map();
export function lift(src, name) {
  const key = name + src; let r = seen.get(key); if (r) return r;
  const v = []; let deep = 0, con = false;
  const put = (n) => { v.push(+n); const i = v.length - 1; return `${name}[${i >> 2}].${'xyzw'[i & 3]}`; };
  const out = src.replace(TOK, (m, pre, sign, num, bare, at) => {
    if (m === '{') { deep++; return m; } if (m === '}') { deep--; con = false; return m; } if (m === ';') { con = false; return m; } if (m === 'const') { con = true; return m; }
    const n = num || bare; if (!n || !deep || con) return m; // 상수로 있어야 하는 자리는 그대로 둬요
    const p = src[at - 1]; if (bare && p && /[\w.]/.test(p)) return m; return num ? pre + put(sign + num) : put(n);
  });
  if (!v.length || v.length > MAX) r = { src, v: null }; else { while (v.length & 3) v.push(0); r = { src: `uniform vec4 ${name}[${v.length >> 2}];\n${out}`, v }; }
  if (seen.size > 1500) seen.clear(); seen.set(key, r); return r;
}
export function lifted(THREE) {
  class ShaderMaterial extends THREE.ShaderMaterial {
    constructor(o) {
      if (!o || !o.vertexShader || !o.fragmentShader || o.glslVersion || o.vertexShader.includes('«') || o.fragmentShader.includes('«')) { super(o); return; } // «숫자»는 전략전 이펙트가 직접 빼요
      const a = lift(o.vertexShader, 'kV_'), b = lift(o.fragmentShader, 'kF_'); if (!a.v && !b.v) { super(o); return; }
      const vec = (v) => { const l = []; for (let i = 0; i < v.length; i += 4) l.push(new THREE.Vector4(v[i], v[i + 1], v[i + 2], v[i + 3])); return { value: l }; }, u = { ...o.uniforms }; if (a.v) u.kV_ = vec(a.v); if (b.v) u.kF_ = vec(b.v);
      super({ ...o, vertexShader: a.src, fragmentShader: b.src, uniforms: u });
    }
  }
  return { ...THREE, ShaderMaterial };
}
