'use strict';
// 렉 확인 창과 화질 자동 조절. 어디가 느린지(기기에서 그리는 속도 / 인터넷) 나눠서 보여 줘요. 재는 값은 이 기기 화면에만 나오고 서버로 보내지 않아요.
const DPerf = (() => {
  let gpu = null, box = null, raf = 0, timer = 0;
  // 그래픽 장치 이름. 소프트웨어로 그리는 중이면(가속이 꺼짐) 3D 게임이 아주 느려요
  function card() {
    if (gpu) return gpu; let n = ''; try { const c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'); if (!g) n = '없음'; else { const x = g.getExtension('WEBGL_debug_renderer_info'); n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); const l = g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } } catch { n = '없음'; }
    const soft = /swiftshader|llvmpipe|software|basic render|없음/i.test(n), m = /ANGLE \([^,]*, ([^,(]+)/.exec(n); return (gpu = { soft, name: soft ? '꺼짐' : (m ? m[1] : n).replace(/\(R\)|\(TM\)|Direct3D.*$/g, '').trim().slice(0, 34) });
  }
  const on = () => { try { return localStorage.getItem('dt-perf') === '1'; } catch { return false; } };
  function show() {
    if (box) return; box = document.createElement('div'); box.className = 'dt-perf'; box.setAttribute('aria-hidden', 'true'); document.body.append(box); let last = 0, n = 0, t0 = performance.now(), worst = 0, ping = null;
    const loop = (t) => { raf = requestAnimationFrame(loop); if (last) worst = Math.max(worst, t - last); last = t; n++; }; raf = requestAnimationFrame(loop);
    const beat = async () => { const a = performance.now(); try { await fetch('/healthz', { cache: 'no-store' }); ping = Math.round(performance.now() - a); } catch { ping = -1; } }; beat(); let k = 0;
    timer = setInterval(() => { const t = performance.now(), fps = Math.round(n * 1000 / (t - t0)); if (!document.hidden) { const g = card(), slow = fps < 40, far = ping != null && (ping < 0 || ping > 400); box.textContent = `화면 ${fps}장/초 · 가장 긴 멈춤 ${Math.round(worst)}ms\n서버 응답 ${ping == null ? '재는 중' : ping < 0 ? '끊김' : ping + 'ms'}\n그래픽 가속 ${g.name}${g.soft ? '\n→ 가속이 꺼져서 3D가 느려요' : slow ? '\n→ 기기가 그리는 게 느려요' : far ? '\n→ 인터넷이나 서버가 느려요' : ''}`; box.classList.toggle('bad', g.soft || slow || far); } n = 0; worst = 0; t0 = t; if (++k % 3 === 0 && !document.hidden) beat(); }, 1000);
  }
  function hide() { cancelAnimationFrame(raf); clearInterval(timer); if (box) box.remove(); box = null; }
  function set(v) { try { localStorage.setItem('dt-perf', v ? '1' : '0'); } catch { /* */ } if (v) show(); else hide(); }
  // 매 장면 부르면 느릴 때(초당 45장 아래가 4초) 그리는 점 수를 조금씩 줄여요. 줄여도 안 빨라지면 되돌려요
  function auto(gl, resize) { const f = { t: 0, n: 0, slow: 0, was: 0, old: 0, stop: false, up: 0 }; const put = (p) => { gl.setPixelRatio(p); resize(); };
    return (real) => { if (document.hidden || !(real < 0.5)) return; if (f.up < 2.5) { f.up += real; return; } f.t += real; f.n++; if (f.t < 2) return; const v = f.n / f.t; f.t = f.n = 0; if (f.was) { const w = f.was; f.was = 0; if (v < w * 1.08) { f.stop = true; put(f.old); return; } } const s = v < 45; if (!s || !f.slow++) { if (!s) f.slow = 0; return; } const p = gl.getPixelRatio(), lo = v < 24 ? 0.5 : 0.7; if (f.stop || p <= lo) return; f.was = v; f.old = p; put(Math.max(lo, p * (v < 24 ? 0.65 : 0.8))); }; }
  if (on()) addEventListener('load', show);
  // 학교 노트북이나 태블릿처럼 가벼운 기기인지
  const weak = () => (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || DTouch.can();
  window.DPerfAuto = auto;
  return { weak, on, set, auto, card };
})();
