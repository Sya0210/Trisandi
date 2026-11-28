/* Trisandi 3D: galeri cincin WebGL (tanpa library) + tilt 3D kartu */
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // ---- Tilt 3D kartu
  if (!reduce && matchMedia("(hover:hover) and (pointer:fine)").matches) {
    let last = null;
    document.addEventListener("pointermove", (e) => {
      const c = e.target.closest && e.target.closest(".card,.feat");
      if (last && last !== c) { last.style.setProperty("--rx", "0deg"); last.style.setProperty("--ry", "0deg"); }
      last = c; if (!c) return;
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      c.style.setProperty("--ry", x * 12 + "deg"); c.style.setProperty("--rx", -y * 12 + "deg");
    });
  }
  const box = document.querySelector(".slider"), hs = document.getElementById("heroSlides");
  if (!box || !hs || reduce) return;
  const srcs = [...hs.querySelectorAll("img")].map((i) => i.src), N = srcs.length;
  const cv = document.createElement("canvas"); cv.className = "gl-canvas"; cv.setAttribute("aria-hidden", "true");
  const gl = cv.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return;
  // ---- matematika
  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; };
  const T = (x, y, z) => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1]);
  const RY = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]); };
  const persp = (fov, a, n, f) => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t/a,0,0,0, 0,t,0,0, 0,0,(f+n)/(n-f),-1, 0,0,2*f*n/(n-f),0]); };
  const look = (e, c) => {
    let z = [e[0]-c[0], e[1]-c[1], e[2]-c[2]]; const zl = Math.hypot(...z); z = z.map((v) => v / zl);
    let x = [z[2], 0, -z[0]]; const xl = Math.hypot(...x); x = x.map((v) => v / xl);
    const y = [z[1]*x[2]-z[2]*x[1], z[2]*x[0]-z[0]*x[2], z[0]*x[1]-z[1]*x[0]], d = (a) => a[0]*e[0]+a[1]*e[1]+a[2]*e[2];
    return new Float32Array([x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -d(x),-d(y),-d(z),1]);
  };
  // ---- geometri (bidang melengkung mengikuti cincin)
  const W = 1.5, H = 2, R = 2.3, S = 14, pos = [], uv = [], idx = [];
  for (let u = 0; u <= S; u++) { const x = (u / S - 0.5) * W, a = x / R; for (const v of [0, 1]) { pos.push(R * Math.sin(a), (v - 0.5) * H, R * Math.cos(a) - R); uv.push(u / S, v); } }
  for (let u = 0; u < S; u++) { const a = u * 2, c = a + 2; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec3 p;attribute vec2 t;uniform mat4 m;varying vec2 v;void main(){v=t;gl_Position=m*vec4(p,1.);}"));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, "precision mediump float;varying vec2 v;uniform sampler2D s;uniform float b,a,r;void main(){vec4 c=texture2D(s,v);float al=a*mix(1.,pow(1.-v.y,1.6),r);gl_FragColor=vec4(c.rgb*b*al,al);}"));
  gl.linkProgram(pr); gl.useProgram(pr);
  const buf = (d, t) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); };
  buf(new Float32Array(pos), gl.ARRAY_BUFFER); let l = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0);
  buf(new Float32Array(uv), gl.ARRAY_BUFFER); l = gl.getAttribLocation(pr, "t"); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
  buf(new Uint16Array(idx), gl.ELEMENT_ARRAY_BUFFER);
  const uM = gl.getUniformLocation(pr, "m"), uB = gl.getUniformLocation(pr, "b"), uA = gl.getUniformLocation(pr, "a"), uR = gl.getUniformLocation(pr, "r");
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  // ---- tekstur (dipotong "cover" ke rasio bidang)
  const tex = new Array(N).fill(null); let failed = false, loaded = 0;
  const fail = () => { if (failed) return; failed = true; box.classList.remove("gl-on"); cv.remove(); };
  srcs.forEach((src, i) => {
    const im = new Image(); im.onload = () => {
      try {
        const c = document.createElement("canvas"); c.width = 480; c.height = 640; const x = c.getContext("2d");
        const k = Math.max(480 / im.naturalWidth, 640 / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
        x.drawImage(im, (480 - w) / 2, (640 - h) * 0.4, w, h);
        const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
        [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
        tex[i] = t; if (++loaded === 1) { box.classList.add("gl-on"); box.prepend(cv); size(); }
      } catch (e) { fail(); }
    }; im.onerror = fail; im.src = src;
  });
  // ---- kontrol (menggantikan slider 2D saat 3D aktif)
  let cur = 0, tgt = 0, drag = null, paused = false, mx = 0, my = 0, px = 0, py = 0, vis = true;
  const swap = (el) => { const c = el.cloneNode(el.id === "heroDots" ? false : true); el.replaceWith(c); return c; };
  const prev = swap(document.getElementById("heroPrev")), next = swap(document.getElementById("heroNext")), dots = swap(document.getElementById("heroDots"));
  const dotEls = srcs.map((_, i) => { const b = document.createElement("button"); b.type = "button"; b.className = "hero-dot"; b.setAttribute("aria-label", "Foto " + (i + 1)); b.onclick = () => { const d = ((i - tgt) % N + N) % N; tgt += d > N / 2 ? d - N : d; }; dots.appendChild(b); return b; });
  prev.onclick = () => tgt--; next.onclick = () => tgt++;
  // ---- Lightbox: klik foto di cincin untuk memperbesar
  const alts = [...hs.querySelectorAll("img")].map((i) => i.alt.replace(/ - Trisandi Furniture$/, ""));
  const lb = document.createElement("div"); lb.className = "modal"; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", "Foto proyek");
  lb.innerHTML = '<div class="modal-bg"></div><div class="modal-box"><button type="button" class="modal-close" aria-label="Tutup">&times;</button><div class="lightbox-stage"><button type="button" class="lightbox-btn prev" aria-label="Sebelumnya">&lsaquo;</button><img alt=""/><button type="button" class="lightbox-btn next" aria-label="Berikutnya">&rsaquo;</button></div><div class="modal-content"><p></p></div></div>';
  document.body.appendChild(lb);
  const lbImg = lb.querySelector("img"), lbTxt = lb.querySelector("p"); let lbI = 0;
  const show = (i) => {
    lbI = ((i % N) + N) % N; lbImg.src = srcs[lbI]; lbImg.alt = alts[lbI]; lbTxt.textContent = alts[lbI] + " (" + (lbI + 1) + "/" + N + ")";
    const dd = ((lbI - Math.round(cur)) % N + N) % N; tgt = Math.round(cur) + (dd > N / 2 ? dd - N : dd);
  };
  const openLb = (i) => { show(i); lb.classList.add("open"); lb.querySelector(".modal-close").focus(); };
  const closeLb = () => lb.classList.remove("open");
  lb.querySelector(".modal-bg").onclick = closeLb; lb.querySelector(".modal-close").onclick = closeLb;
  lb.querySelector(".prev").onclick = () => show(lbI - 1); lb.querySelector(".next").onclick = () => show(lbI + 1);
  document.addEventListener("keydown", (e) => { if (!lb.classList.contains("open")) return; if (e.key === "ArrowLeft") show(lbI - 1); if (e.key === "ArrowRight") show(lbI + 1); });
  // hit-test: foto mana yang berada di titik klik
  let view = null;
  const pj = (m, x, y, z) => { const w = m[3]*x + m[7]*y + m[11]*z + m[15]; return [(m[0]*x + m[4]*y + m[8]*z + m[12]) / w, (m[1]*x + m[5]*y + m[9]*z + m[13]) / w]; };
  const hit = (cx, cy) => {
    if (!view) return -1; const r = cv.getBoundingClientRect(), X = cx - r.left, Y = cy - r.top; let best = -1, bf = 0.05;
    const px_ = (p) => (p[0] * 0.5 + 0.5) * r.width, py_ = (p) => (0.5 - p[1] * 0.5) * r.height, ex = R * Math.sin(W / 2 / R), ez = R * Math.cos(W / 2 / R) - R;
    view.items.forEach(([i, a]) => {
      const f = Math.cos(a); if (f <= bf) return; const m = mul(view.vp, mul(RY(a), T(0, 0, R)));
      const xs = [px_(pj(m, -ex, 0, ez)), px_(pj(m, ex, 0, ez))], ys = [py_(pj(m, 0, H / 2, 0)), py_(pj(m, 0, -H / 2, 0))];
      if (X >= Math.min(...xs) && X <= Math.max(...xs) && Y >= Math.min(...ys) && Y <= Math.max(...ys)) { best = i; bf = f; }
    });
    return best;
  };
  setInterval(() => { if (!window.tfPaused && !box.matches(":focus-within") && !paused && !drag && vis && !document.hidden && !lb.classList.contains("open")) tgt++; }, 5000);
  box.addEventListener("mouseenter", () => (paused = true)); box.addEventListener("mouseleave", () => { paused = false; drag = null; });
  cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, c: cur }; cv.setPointerCapture(e.pointerId); cv.style.cursor = "grabbing"; });
  cv.addEventListener("pointermove", (e) => { mx = e.clientX / cv.clientWidth - 0.5; my = e.clientY / cv.clientHeight - 0.5; if (drag) cur = drag.c - (e.clientX - drag.x) / (cv.clientWidth * 0.28); else cv.style.cursor = hit(e.clientX, e.clientY) >= 0 ? "zoom-in" : "grab"; });
  const end = (e) => {
    if (!drag) return; const moved = Math.hypot(e.clientX - drag.x, e.clientY - drag.y); drag = null; cv.style.cursor = "grab";
    const h = moved < 6 && e.type === "pointerup" ? hit(e.clientX, e.clientY) : -1;
    if (h >= 0) openLb(h); else tgt = Math.round(cur);
  };
  cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
  new IntersectionObserver((e) => (vis = e[0].isIntersecting)).observe(box);
  const size = () => { const d = Math.min(devicePixelRatio || 1, 2); cv.width = box.clientWidth * d; cv.height = box.clientHeight * d; gl.viewport(0, 0, cv.width, cv.height); };
  addEventListener("resize", size);
  // ---- render
  const draw = (m, b, a, r) => { gl.uniformMatrix4fv(uM, false, m); gl.uniform1f(uB, b); gl.uniform1f(uA, a); gl.uniform1f(uR, r); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0); };
  const flip = mul(T(0, -1, 0), mul(new Float32Array([1,0,0,0, 0,-1,0,0, 0,0,1,0, 0,0,0,1]), T(0, 1, 0)));
  let t0 = performance.now();
  const frame = (t) => {
    requestAnimationFrame(frame);
    if (failed || !vis || document.hidden || !loaded) return;
    if (!drag) cur += (tgt - cur) * 0.07;
    px += (mx - px) * 0.05; py += (my - py) * 0.05;
    const asp = cv.width / cv.height, sp = Math.min(1, scrollY / (box.clientHeight || 600)), tt = (t - t0) / 1000;
    const camZ = R + (asp < 0.8 ? 5.6 : 4.4) + sp * 2.4, eye = [px * 1.6, 0.45 + sp * 0.9 - py * 0.6, camZ];
    const vp = mul(persp(0.72, asp, 0.1, 40), look(eye, [0, -0.15 - sp * 0.5, 0]));
    const ring = -cur * (2 * Math.PI / N) + Math.sin(tt * 0.6) * 0.025;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const items = [];
    for (let i = 0; i < N; i++) { if (!tex[i]) continue; const a = i * 2 * Math.PI / N + ring, f = Math.max(0, Math.cos(a)); items.push([i, a, 0.28 + 0.72 * Math.pow(f, 2.2)]); }
    view = { vp, items }; gl.depthMask(false); gl.frontFace(gl.CW);
    items.forEach(([i, a, b]) => { gl.bindTexture(gl.TEXTURE_2D, tex[i]); draw(mul(vp, mul(flip, mul(RY(a), T(0, 0, R)))), b, 0.38, 1); });
    gl.depthMask(true); gl.frontFace(gl.CCW);
    items.forEach(([i, a, b]) => { gl.bindTexture(gl.TEXTURE_2D, tex[i]); draw(mul(vp, mul(RY(a), T(0, 0, R))), b, 1, 0); });
    const act = ((Math.round(cur) % N) + N) % N; dotEls.forEach((d, i) => d.classList.toggle("active", i === act));
  };
  requestAnimationFrame(frame);
})();
