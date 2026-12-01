// Shipwright Labs: site behaviour. Vanilla JS, no dependencies, no network calls.
(() => {
  'use strict';
  const doc = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(pointer: fine)');
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} },
  };
  const inView = (el, cb, opts = { threshold: 0.25 }) => {
    if (!('IntersectionObserver' in window)) { cb(); return; }
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => { if (e.isIntersecting) { io.disconnect(); cb(); } });
    }, opts);
    io.observe(el);
  };

  /* ---------------- theme ---------------- */
  const systemLight = matchMedia('(prefers-color-scheme: light)');
  const effective = () => doc.getAttribute('data-theme') || (systemLight.matches ? 'light' : 'dark');
  const themeListeners = [];
  function applyTheme(mode) {
    if (mode === 'system') { doc.removeAttribute('data-theme'); store.set('swl-theme', null); }
    else { doc.setAttribute('data-theme', mode); store.set('swl-theme', mode); }
    const saved = store.get('swl-theme');
    const current = doc.getAttribute('data-theme') ? (saved || effective()) : 'system';
    $$('[data-theme-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === current)));
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', effective() === 'light' ? '#f5f4ef' : '#07080a');
    themeListeners.forEach((f) => f());
  }
  $('#theme').addEventListener('click', () => applyTheme(effective() === 'light' ? 'dark' : 'light'));
  $$('[data-theme-set]').forEach((b) => b.addEventListener('click', () => applyTheme(b.dataset.themeSet)));
  systemLight.addEventListener('change', () => themeListeners.forEach((f) => f()));
  applyTheme(doc.getAttribute('data-theme') || 'system');

  /* ---------------- nav hide on scroll ---------------- */
  const nav = $('#nav');
  let lastY = 0; // not scrollY: reading it here would force a layout before first paint
  addEventListener('scroll', () => {
    const y = scrollY;
    nav.classList.toggle('hide', y > lastY && y > 400);
    lastY = y;
  }, { passive: true });

  /* ---------------- reveal ---------------- */
  const rvs = $$('.rv');
  if (reduce.matches || !('IntersectionObserver' in window)) rvs.forEach((el) => el.classList.add('in'));
  else {
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => {
        if (!e.isIntersecting) return;
        const sibs = $$('.rv:not(.in)', e.target.parentElement);
        e.target.style.setProperty('--d', Math.max(0, sibs.indexOf(e.target)) * 70 + 'ms');
        e.target.classList.add('in');
        io.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    rvs.forEach((el) => io.observe(el));
  }

  /* ---------------- card spotlight + magnetic buttons ---------------- */
  if (fine.matches) {
    $$('.card').forEach((c) => c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect();
      c.style.setProperty('--x', e.clientX - r.left + 'px');
      c.style.setProperty('--y', e.clientY - r.top + 'px');
    }));
    if (!reduce.matches) $$('.mag').forEach((b) => {
      b.addEventListener('pointermove', (e) => {
        const r = b.getBoundingClientRect();
        b.style.setProperty('--mx', ((e.clientX - r.left) / r.width - 0.5) * 10 + 'px');
        b.style.setProperty('--my', ((e.clientY - r.top) / r.height - 0.5) * 8 + 'px');
      });
      b.addEventListener('pointerleave', () => { b.style.setProperty('--mx', '0px'); b.style.setProperty('--my', '0px'); });
    });
  }

  /* ---------------- live vitals ---------------- */
  const V = {};
  $$('.vital').forEach((el) => { V[el.dataset.k] = el; });
  function setVital(k, text, unit, frac, warn) {
    const el = V[k]; if (!el) return;
    const v = $('.v', el);
    v.textContent = text;
    if (unit) { const s = document.createElement('small'); s.textContent = unit; v.appendChild(s); }
    $('.bar i', el).style.width = Math.max(4, Math.min(100, frac * 100)) + '%';
    el.classList.toggle('warn', !!warn);
  }
  const gaugeArc = $('#gaugeArc'), gaugeRead = $('#gaugeRead');
  function showLcp(ms) {
    setVital('lcp', (ms / 1000).toFixed(2), 's', 1 - ms / 4000, ms > 2000);
    if (gaugeArc) {
      const C = 2 * Math.PI * 50, f = Math.max(0.04, Math.min(1, 1 - ms / 4000));
      gaugeArc.style.strokeDasharray = (C * f).toFixed(1) + ' ' + C.toFixed(1);
      const b = $('b', gaugeRead); b.textContent = (ms / 1000).toFixed(2) + ' s';
    }
  }
  const po = (type, cb, extra = {}) => {
    try { new PerformanceObserver((l) => cb(l.getEntries())).observe({ type, buffered: true, ...extra }); return true; }
    catch (e) { return false; }
  };
  let lcp = 0;
  const hasLcp = po('largest-contentful-paint', (es) => { const last = es[es.length - 1]; if (last) { lcp = last.startTime; showLcp(lcp); } });
  if (!hasLcp) {
    addEventListener('load', () => {
      const n = performance.getEntriesByType('navigation')[0];
      if (n) { setVital('lcp', (n.domContentLoadedEventEnd / 1000).toFixed(2), 's', 1 - n.domContentLoadedEventEnd / 4000); $('.k', V.lcp).textContent = 'DCL'; }
    });
  }
  let cls = 0;
  if (po('layout-shift', (es) => { es.forEach((e) => { if (!e.hadRecentInput) cls += e.value; }); setVital('cls', cls.toFixed(3), '', 1 - cls / 0.25, cls > 0.1); })) {
    setVital('cls', '0.000', '', 1, false);
  } else setVital('cls', 'n/a', '', 0, false);
  let inp = 0;
  const onEvents = (es) => {
    es.forEach((e) => { if ((e.interactionId || e.entryType === 'first-input') && e.duration > inp) inp = e.duration; });
    if (inp) setVital('inp', String(Math.round(inp)), 'ms', 1 - inp / 500, inp > 200);
  };
  if (!po('event', onEvents, { durationThreshold: 16 })) po('first-input', onEvents);
  setVital('inp', 'click', '', 0.04, false);
  function weigh() {
    let bytes = 0;
    performance.getEntriesByType('navigation').concat(performance.getEntriesByType('resource'))
      .forEach((e) => { bytes += e.encodedBodySize || e.transferSize || 0; });
    if (bytes) setVital('kb', String(Math.round(bytes / 1024)), 'KB', 1 - bytes / (1024 * 1024), bytes > 500 * 1024);
  }
  addEventListener('load', () => { weigh(); setTimeout(weigh, 2500); });

  /* ---------------- security scan ---------------- */
  const scan = $('#scan');
  if (scan) inView(scan, () => {
    scan.classList.add('run');
    $$('.ln', scan).forEach((ln, i) => setTimeout(() => ln.classList.add('ok'), reduce.matches ? 0 : 500 + i * 480));
  });

  /* ---------------- hash chain (real SHA-256 when available) ---------------- */
  const blocksEl = $('#blocks'), stateEl = $('#chainState'), tamperBtn = $('#tamper');
  const original = ['GENESIS', 'INV-1042 · $480.00', 'PAY-2211 · $480.00', 'ADJ-0007 · -$12.50'];
  let data = original.slice(), recorded = [];
  async function H(s) {
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, '0').repeat(8);
  }
  async function chainOf(arr) { const out = []; let prev = '0'; for (let i = 0; i < arr.length; i++) { prev = await H(i + '|' + arr[i] + '|' + prev); out.push(prev); } return out; }
  async function render() {
    const now = await chainOf(data);
    blocksEl.textContent = '';
    let firstBad = -1;
    data.forEach((d, i) => {
      const bad = now[i] !== recorded[i];
      if (bad && firstBad < 0) firstBad = i;
      const b = document.createElement('div'); b.className = 'blk' + (bad ? ' bad' : '');
      const t = document.createElement('div'); t.className = 't'; t.textContent = '#' + (i + 1) + ' ' + d;
      const h = document.createElement('div'); h.className = 'h'; h.textContent = now[i].slice(0, 10) + '…';
      b.title = 'sha256 ' + now[i];
      b.append(t, h); blocksEl.appendChild(b);
    });
    if (firstBad < 0) { stateEl.textContent = '✓ chain verified · ' + data.length + ' blocks'; stateEl.className = 'state ok'; tamperBtn.textContent = 'Tamper with block 2'; }
    else { stateEl.textContent = '✕ tampering detected at block ' + (firstBad + 1); stateEl.className = 'state bad'; tamperBtn.textContent = 'Restore record'; }
  }
  if (blocksEl) {
    chainOf(original).then((r) => { recorded = r; render(); });
    tamperBtn.addEventListener('click', () => {
      data[1] = data[1] === original[1] ? 'INV-1042 · $4,800.00' : original[1];
      render();
    });
  }

  /* ---------------- process progress line ---------------- */
  const proc = $('#processLine');
  if (proc && !reduce.matches) {
    // Measure only while the section is on screen, at most once per frame: a layout read at
    // startup would force the browser to lay out below-the-fold content it is skipping.
    let near = false, queued = false;
    const upd = () => {
      queued = false;
      const r = proc.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, (innerHeight * 0.85 - r.top) / (innerHeight * 0.6)));
      proc.style.setProperty('--p', p.toFixed(3));
    };
    const onScroll = () => { if (near && !queued) { queued = true; requestAnimationFrame(upd); } };
    new IntersectionObserver((es) => { near = es[0].isIntersecting; onScroll(); }, { rootMargin: '200px 0px' }).observe(proc);
    addEventListener('scroll', onScroll, { passive: true });
  } else if (proc) proc.style.setProperty('--p', '1');

  /* ---------------- release gate terminal (illustrative) ---------------- */
  const term = $('#termOut');
  const LINES = [
    ['dim', '$ npm run gate'],
    ['des', 'design ', 'visual regression ........ pass'],
    ['des', 'design ', 'axe accessibility ........ 0 violations'],
    ['ok', 'perf   ', 'lighthouse ci (mobile) ... within budget'],
    ['ok', 'perf   ', 'bundle size .............. under budget'],
    ['sec', 'sec    ', 'semgrep sast ............. 0 high'],
    ['sec', 'sec    ', 'dependency audit ......... 0 high/critical'],
    ['sec', 'sec    ', 'zap baseline ............. pass'],
    ['sec', 'sec    ', 'llm attack suite ......... all blocked'],
    ['sec', 'sec    ', 'secret scan .............. clean'],
    ['dat', 'data   ', 'property tests ........... pass'],
    ['dat', 'data   ', 'migration dry-run ........ pass'],
    ['dat', 'data   ', 'reconciliation ........... balanced'],
    ['ok', '', '✓ gate passed · release allowed'],
  ];
  function line(spec) {
    const frag = document.createDocumentFragment();
    if (spec.length === 2) { const s = document.createElement('span'); s.className = 'c-' + spec[0]; s.textContent = spec[1]; frag.appendChild(s); }
    else {
      if (spec[1]) { const a = document.createElement('span'); a.className = 'c-' + spec[0]; a.textContent = '› ' + spec[1]; frag.appendChild(a); }
      const b = document.createElement('span'); if (!spec[1]) b.className = 'c-ok'; b.textContent = spec[2]; frag.appendChild(b);
    }
    frag.appendChild(document.createTextNode('\n'));
    return frag;
  }
  if (term) inView(term, () => {
    const caret = document.createElement('span'); caret.className = 'caret';
    if (reduce.matches) { LINES.forEach((l) => term.appendChild(line(l))); return; }
    term.appendChild(caret);
    let i = 0;
    const tick = () => {
      if (i >= LINES.length) return;
      term.insertBefore(line(LINES[i]), caret);
      i++; setTimeout(tick, i === 1 ? 600 : 170 + Math.random() * 160);
    };
    setTimeout(tick, 300);
  }, { threshold: 0.35 });

  /* ---------------- hero field (WebGL) ---------------- */
  // Started after load + idle so the shader never competes with first paint or LCP.
  const cv = $('#field');
  function startField() {
  const gl = cv && (cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true }));
  if (gl) {
    const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    const fs = `precision mediump float;
uniform vec2 R;uniform float T;uniform vec2 M;uniform vec3 C1,C2,C3,BG;uniform float L;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
  vec2 uv=gl_FragCoord.xy/R;float ar=R.x/R.y;vec2 p=vec2(uv.x*ar,uv.y);vec2 m=vec2(M.x*ar,M.y);
  float d=distance(p,m);float t=T*.045;
  vec2 q=vec2(fbm(p*1.3+vec2(0.,t)),n(p*2.1+vec2(5.2,-t)));
  vec2 r=vec2(n(p*2.4+q*2.2+vec2(1.7,9.2)+t*.7),n(p*2.2+q*2.0+vec2(8.3,2.8)-t*.5));
  vec2 pull=(m-p)*.35*exp(-d*2.2);
  float f=fbm(p*1.2+r*1.7+pull);
  float band=smoothstep(.42,.98,f);
  vec3 col=BG;
  col=mix(col,C1,band*.95*(.6+.4*uv.y));
  col=mix(col,C2,smoothstep(.45,.95,r.x)*.75*uv.y);
  col=mix(col,C3,smoothstep(.62,1.,q.y)*.35);
  col+=C1*.10*exp(-d*3.5);
  float lines=smoothstep(.0,.02,abs(fract(f*9.)-.5)-.47);
  col=mix(col,mix(col,C1,.5),lines*band*.35);
  col=mix(BG,col,smoothstep(.0,.55,uv.y)*mix(.9,.6,L));
  col+=(h(gl_FragCoord.xy+fract(T))-.5)*.025;
  gl_FragColor=vec4(col,1.);
}`;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
    const pr = gl.createProgram();
    if (v && f) { gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr); }
    if (v && f && gl.getProgramParameter(pr, gl.LINK_STATUS)) {
      gl.useProgram(pr);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const U = {}; ['R', 'T', 'M', 'C1', 'C2', 'C3', 'BG', 'L'].forEach((k) => { U[k] = gl.getUniformLocation(pr, k); });
      const hex = (s) => { s = s.trim().replace('#', ''); if (s.length === 3) s = s.split('').map((c) => c + c).join(''); const n = parseInt(s, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
      const colors = () => {
        const cs = getComputedStyle(doc);
        gl.uniform3fv(U.C1, hex(cs.getPropertyValue('--p-perf')));
        gl.uniform3fv(U.C2, hex(cs.getPropertyValue('--p-design')));
        gl.uniform3fv(U.C3, hex(cs.getPropertyValue('--p-data')));
        gl.uniform3fv(U.BG, hex(cs.getPropertyValue('--bg')));
        gl.uniform1f(U.L, effective() === 'light' ? 1 : 0);
        if (!running) draw(performance.now());
      };
      let W = 0, Hh = 0, running = false, visible = true, raf = 0;
      // Performance governor: the hero must never cost INP. Start low-res; if frames run slow,
      // halve resolution, then cap to ~20 fps, then freeze on a static frame.
      let quality = innerWidth < 700 ? 0.35 : 0.5, minGap = 0, frozen = false;
      let last = 0, slow = 0, frames = 0;
      const mouse = [0.7, 0.6], target = [0.7, 0.6];
      let cw = 0, ch = 0; // CSS size, delivered by ResizeObserver after layout (never read synchronously)
      const size = () => {
        const s = Math.min(devicePixelRatio || 1, 1.5) * quality;
        W = Math.max(2, Math.round(cw * s)); Hh = Math.max(2, Math.round(ch * s));
        cv.width = W; cv.height = Hh; gl.viewport(0, 0, W, Hh); gl.uniform2f(U.R, W, Hh);
      };
      const t0 = performance.now() - 20000;
      function draw(now) {
        mouse[0] += (target[0] - mouse[0]) * 0.05; mouse[1] += (target[1] - mouse[1]) * 0.05;
        gl.uniform1f(U.T, (now - t0) / 1000); gl.uniform2f(U.M, mouse[0], mouse[1]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      function loop(now) {
        raf = requestAnimationFrame(loop);
        const dt = last ? now - last : 16;
        if (minGap && dt < minGap) return;
        last = now; frames++;
        // dt > 45 ms = under ~22 fps: genuinely struggling (30 Hz screens and battery saver stay untouched).
        if (frames > 10) slow = dt > (minGap ? 95 : 45) ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 24) {
          slow = 0; frames = 0;
          if (quality > 0.22) { quality /= 1.5; size(); }
          else if (!minGap) minGap = 48;
          else { frozen = true; setRun(); return; }
        }
        draw(now);
      }
      function setRun() {
        const should = visible && !document.hidden && !reduce.matches && !frozen;
        last = 0;
        if (should && !running) { running = true; raf = requestAnimationFrame(loop); }
        else if (!should && running) { running = false; cancelAnimationFrame(raf); }
      }
      themeListeners.push(() => { if (cw) colors(); });
      let started = false;
      const begin = () => {
        started = true;
        colors(); draw(performance.now());
        if (fine.matches) addEventListener('pointermove', (e) => { target[0] = e.clientX / innerWidth; target[1] = 1 - e.clientY / innerHeight; }, { passive: true });
        if ('IntersectionObserver' in window) new IntersectionObserver((es) => { visible = es[0].isIntersecting; setRun(); }).observe(cv);
        document.addEventListener('visibilitychange', setRun);
        reduce.addEventListener('change', setRun);
        setRun();
        requestAnimationFrame(() => cv.classList.add('on'));
      };
      new ResizeObserver((es) => {
        const r = es[0].contentRect; cw = r.width; ch = r.height; size();
        if (!started) begin(); else if (!running) draw(performance.now());
      }).observe(cv);
      cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); running = false; cancelAnimationFrame(raf); cv.style.display = 'none'; });
    } else cv.style.display = 'none';
  } else if (cv) cv.style.display = 'none';
  }
  if (cv) {
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
    const go = () => idle(startField, { timeout: 3000 });
    if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
  }

  const yr = $('#yr'); if (yr) yr.textContent = String(new Date().getFullYear());
})();
