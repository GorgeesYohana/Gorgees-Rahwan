{
  const P = window.PROJECTS;
  const $ = (s, r = document) => r.querySelector(s);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const bySlug = s => P.find(p => p.slug === s);
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

  /* Smaller copies of each render live in img/s (800 px) and img/m (1600 px); the browser picks the one that fits */
  const W = window.IMG_W || {};
  const fit = (src, w) => { const f = src.split("/").pop(), full = W[f]; if (!full || !/^img\/[^/]+$/.test(src)) return src;
    return w <= 800 ? "img/s/" + f : w <= 1600 && full > 1600 ? "img/m/" + f : src; };
  const srcset = src => { const f = src.split("/").pop(), full = W[f]; if (!full || !/^img\/[^/]+$/.test(src)) return "";
    return ` srcset="img/s/${f} 800w,${full > 1600 ? ` img/m/${f} 1600w,` : ""} ${src} ${full}w"`; };

  /* Hero: each render moves like a camera shot. A depth map of the render
     drives a WebGL parallax, so near objects move more than far ones. */
  const MOVE_ORDER = ["push", "truck", "dolly", "crane", "orbit"];
  const heroPx = Math.max(innerWidth, innerHeight) * Math.min(devicePixelRatio || 1, 2) / 1.15;
  const heroSet = P.flatMap(p => (p.hero || []).map(img => ({ p, img: fit(img, heroPx), depth: "img/depth/" + img.split("/").pop() })))
    .map((x, i) => ({ ...x, move: MOVE_ORDER[i % MOVE_ORDER.length] }));
  const SHOT = 8400, FADE = 1400; // each shot plays 8.4 s; a new one starts every 7 s
  const slides = $("#heroSlides"), nowT = $("#nowTitle"), nowP = $("#nowPlace"), nowBar = $("#nowBar");
  const caption = i => {
    nowT.textContent = heroSet[i].p.title; nowP.textContent = heroSet[i].p.location;
    nowBar.classList.remove("run"); void nowBar.offsetWidth; if (!reduce) nowBar.classList.add("run");
  };
  // Camera paths: t goes 0..1 over a shot. off = sideways/vertical camera move, push = move forward.
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const MOVES = {
    push:  t => ({ x: 0, y: -.004 * t, push: .02 + .11 * ease(t) }),
    dolly: t => ({ x: .012 - .024 * ease(t), y: 0, push: .05 + .06 * ease(t) }),
    truck: t => ({ x: -.032 + .064 * ease(t), y: 0, push: .06 }),
    crane: t => ({ x: 0, y: .02 - .04 * ease(t), push: .05 + .03 * t }),
    walkL: t => ({ x: .016 - .03 * ease(t), y: -.006 * t, push: .02 + .2 * ease(t) }),
    walkR: t => ({ x: -.016 + .03 * ease(t), y: -.006 * t, push: .02 + .2 * ease(t) }),
    orbit: t => ({ x: .03 * Math.sin((ease(t) - .5) * 2.4), y: .006 * Math.cos(ease(t) * 3), push: .07 }),
  };
  const glOK = !reduce && (() => { try { return !!document.createElement("canvas").getContext("webgl"); } catch (e) { return false; } })();
  if (!glOK || !cinema(slides, heroSet, {
    visible: () => !document.hidden && scrollY < innerHeight && !document.body.classList.contains("in-project"),
    onShot: caption, shot: SHOT, fade: FADE })) startStill();

  function startStill() {
    heroSet.forEach((x, i) => { const im = new Image(); im.src = x.img; im.alt = ""; if (i) im.loading = "lazy"; slides.appendChild(im); });
    const imgs = [...slides.children]; let hi = -1;
    const next = () => { hi = (hi + 1) % heroSet.length; imgs.forEach((im, i) => { im.classList.toggle("on", i === hi); }); caption(hi); };
    next();
    if (!reduce) setInterval(() => { if (!document.hidden && scrollY < innerHeight) next(); }, SHOT - FADE);
  }

  /* Cinema: plays a list of renders as camera shots in WebGL, cross-fading from one to the next.
     shots = [{ img, depth, move }]. Returns a stop function, or null if WebGL is not available. */
  function cinema(host, shots, { visible = () => true, onShot = () => {}, onReady = () => {}, shot = SHOT, fade = FADE, hold = false }) {
    const cv = document.createElement("canvas");
    const g = cv.getContext("webgl", { premultipliedAlpha: false, antialias: false });
    if (!g) return null;
    host.appendChild(cv); cv.className = "hero-gl";
    const vs = "attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;v.y=1.-v.y;gl_Position=vec4(a,0.,1.);}";
    const fs = `precision mediump float;varying vec2 v;uniform sampler2D img,dep;uniform vec2 cover,off;uniform float push,alpha;
      void main(){vec2 uv=(v-.5)*cover+.5;vec2 p=uv;float d=0.;
        for(int i=0;i<4;i++){d=texture2D(dep,p).r;p=(uv-.5)/(1.+push*(.35+d))+.5-off*(d-.35);}
        gl_FragColor=vec4(texture2D(img,clamp(p,.001,.999)).rgb,alpha);}`;
    const sh = (t, src) => { const s = g.createShader(t); g.shaderSource(s, src); g.compileShader(s); return s; };
    const pr = g.createProgram(); g.attachShader(pr, sh(g.VERTEX_SHADER, vs)); g.attachShader(pr, sh(g.FRAGMENT_SHADER, fs)); g.linkProgram(pr);
    if (!g.getProgramParameter(pr, g.LINK_STATUS)) { cv.remove(); return null; }
    g.useProgram(pr);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    const aLoc = g.getAttribLocation(pr, "a"); g.enableVertexAttribArray(aLoc); g.vertexAttribPointer(aLoc, 2, g.FLOAT, false, 0, 0);
    const U = n => g.getUniformLocation(pr, n);
    g.uniform1i(U("img"), 0); g.uniform1i(U("dep"), 1);
    g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
    const tex = im => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, im); return t; };
    const loadImg = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
    const ready = []; let dead = false;
    const prep = async i => { if (ready[i] !== undefined) return ready[i];
      ready[i] = null; const [im, dp] = await Promise.all([loadImg(shots[i].img), loadImg(shots[i].depth)]);
      if (dead) return false;
      try { ready[i] = im && dp ? { img: tex(im), dep: tex(dp), w: im.width, h: im.height } : false; } catch (e) { ready[i] = false; } return ready[i]; };
    const size = () => { const r = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(cv.clientWidth * r); cv.height = Math.round(cv.clientHeight * r); g.viewport(0, 0, cv.width, cv.height); };
    addEventListener("resize", size);
    const draw = (i, t, a) => { const r = ready[i]; if (!r) return;
      const ca = cv.width / cv.height, ia = r.w / r.h;
      g.uniform2f(U("cover"), ca > ia ? 1 : ca / ia, ca > ia ? ia / ca : 1);
      const m = MOVES[shots[i].move](clamp(t));
      g.uniform2f(U("off"), m.x, m.y); g.uniform1f(U("push"), m.push); g.uniform1f(U("alpha"), a);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, r.img); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, r.dep);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4); };
    let cur = 0, start = 0, paused = 0, raf = 0, user = false;
    const n = shots.length;
    (async () => {
      if (!(await prep(0)) || dead) { cv.remove(); return; }
      size(); start = performance.now(); onShot(0); cv.classList.add("on"); onReady();
      if (n > 1) prep(1);
      const loop = now => {
        if (dead) return;
        if (user || !visible()) { if (!paused) paused = now; raf = requestAnimationFrame(loop); return; }
        if (paused) { start += now - paused; paused = 0; }
        let el = now - start;
        const nx = (cur + 1) % n;
        if (n > 1 && el > shot && ready[nx]) { cur = nx; start += shot - fade; el -= shot - fade; onShot(cur); prep((cur + 1) % n); }
        g.clearColor(.13, .13, .13, 1); g.clear(g.COLOR_BUFFER_BIT);
        draw(cur, el / shot, 1);
        if (n > 1 && el > shot - fade && ready[nx]) draw(nx, (el - shot + fade) / shot, clamp((el - (shot - fade)) / fade));
        if (n === 1 && hold && el > shot) { start = now - shot; }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    })();
    const ctl = () => { dead = true; cancelAnimationFrame(raf); removeEventListener("resize", size);
      const x = g.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); cv.remove(); };
    ctl.pause = v => { user = v; };
    ctl.index = () => cur;
    return ctl;
  }

  /* Top bar: solid after the hero, hides on scroll down */
  const bar = $("#bar"); let lastY = 0;
  addEventListener("scroll", () => {
    const y = scrollY;
    bar.classList.toggle("solid", y > innerHeight * .6);
    bar.classList.toggle("away", y > innerHeight && y > lastY + 4);
    if (y < lastY - 4) bar.classList.remove("away");
    lastY = y;
  }, { passive: true });

  /* Intro statement: words light up as you read down */
  const intro = $("#introText");
  intro.innerHTML = intro.textContent.trim().split(/\s+/).map(w => `<span class="w">${esc(w)}</span>`).join(" ");
  const words = [...intro.querySelectorAll(".w")];

  /* Summary lines and numbers are built from projects.js, so adding a project updates them */
  {
    const list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
    const uniq = a => [...new Set(a)];
    const byCount = arr => { const c = {}; arr.forEach(x => c[x] = (c[x] || 0) + 1); return Object.keys(c).sort((x, y) => c[y] - c[x]); };
    const city = p => p.location.split(",")[0].trim();
    const types = byCount(P.map(p => p.type)).map((t, i) => i ? t.toLowerCase() : t);
    const cities = byCount(P.map(city));
    const countries = byCount(P.map(p => p.country || "Iraq"));
    $("#workSummary").textContent = `${list(types)} projects in ${list(cities)}.`;
    $("#moreBtn").textContent = `See all ${P.length} projects`;
    $("#moreBtn").hidden = P.length <= 6;
    const np = $("#numProjects"); np.dataset.n = P.length; np.textContent = P.length;
    $("#numProjectsText").textContent = P.length === 1 ? "project in this portfolio" : "projects in this portfolio";
    const nc = $("#numCountries"); nc.dataset.n = countries.length; nc.textContent = countries.length;
    $("#numCountriesText").textContent = `${countries.length === 1 ? "country" : "countries"} with our designs: ${list(countries)}`;
  }

  /* Selected projects */
  const feat = P.slice(0, 6);
  $("#featGrid").classList.toggle("solo", feat.length === 1);
  $("#featGrid").innerHTML = feat.map(p => `
    <a class="tile" href="#project-${p.slug}">
      <div class="ph arch"><img src="${fit(p.images[0], 1600)}"${srcset(p.images[0])} sizes="(max-width: 760px) 100vw, 50vw" alt="${esc(p.title)}, ${esc(p.location)}" loading="lazy"><span class="view" aria-hidden="true">View</span></div>
      <div class="cap"><h3>${esc(p.title)}</h3><span class="meta">${esc(p.location)}, ${esc(p.type)}</span></div>
    </a>`).join("");
  $("#allList").innerHTML = P.map(p => `<li><a href="#project-${p.slug}"><strong>${esc(p.title)}</strong><span>${esc(p.location)}</span><span>${esc(p.type)}</span><img src="${fit(p.images[0], 800)}" alt="" loading="lazy"></a></li>`).join("");
  const more = $("#moreBtn"), all = $("#all");
  more.addEventListener("click", () => {
    const open = all.hidden; all.hidden = !open;
    more.setAttribute("aria-expanded", open); more.textContent = open ? "Show fewer projects" : `See all ${P.length} projects`;
    if (open) all.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  });

  /* Reveal tiles and count numbers when they come into view */
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const t = e.target; io.unobserve(t);
    if (t.classList.contains("tile")) t.classList.add("seen");
    if (t.dataset.n && !reduce) {
      const n = +t.dataset.n, suf = t.dataset.s || "", t0 = performance.now();
      const step = now => { const k = clamp((now - t0) / 1400); t.textContent = Math.round(n * (1 - Math.pow(1 - k, 3))) + (k === 1 ? suf : ""); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }
  }), { threshold: .2 });
  document.querySelectorAll(".numbers strong").forEach(el => io.observe(el));

  /* Opening: unlock scrolling once the arch has opened onto the hero */
  if (document.documentElement.classList.contains("lock")) setTimeout(() => document.documentElement.classList.remove("lock"), 3300);

  /* Floating arch preview: a render follows the cursor over a list and changes from row to row */
  function floater(rows, srcOf) {
    if (!matchMedia("(hover: hover) and (min-width: 761px)").matches) return;
    const fl = document.createElement("div"); fl.className = "floater"; fl.setAttribute("aria-hidden", "true"); document.body.appendChild(fl);
    const imgs = {}; let x = 0, y = 0, tx = 0, ty = 0, on = false, raf = 0, idle = 0;
    const loop = () => {
      const dx = tx - x; x += dx * .14; y += (ty - y) * .14;
      const rot = reduce ? 0 : clamp(dx * .04, -7, 7);
      fl.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${rot}deg)`;
      if (on || Math.abs(dx) > .5 || ++idle < 40) raf = requestAnimationFrame(loop); else raf = 0;
    };
    rows.forEach(row => {
      row.addEventListener("mouseenter", e => {
        const src = srcOf(row);
        if (!imgs[src]) { const im = new Image(); im.src = src; im.alt = ""; fl.appendChild(im); imgs[src] = im; }
        Object.values(imgs).forEach(im => im.classList.toggle("show", im === imgs[src]));
        if (!on) { x = tx = e.clientX; y = ty = e.clientY; }
        on = true; idle = 0; fl.classList.add("on"); if (!raf) raf = requestAnimationFrame(loop);
      });
      row.addEventListener("mousemove", e => { tx = e.clientX; ty = e.clientY; });
      row.addEventListener("mouseleave", () => { on = false; fl.classList.remove("on"); });
    });
    addEventListener("scroll", () => { if (on) { on = false; fl.classList.remove("on"); } }, { passive: true });
  }
  floater([...$("#servList").querySelectorAll("li")], li => fit(li.dataset.img, 800));
  floater([...$("#allList").querySelectorAll("a")], a => $("img", a).getAttribute("src"));

  /* Arch reveal: every render opens out of the Avahî arch as it scrolls into view, then settles into a rectangle */
  const setArch = (el, p) => {
    if (el._p === p) return; el._p = p;
    const w = el.offsetWidth, h = el.offsetHeight, side = w * .2 * (1 - p), vw = w - 2 * side;
    const top = h * .42 * (1 - p), r = (vw / 2) * (1 - p * p * p);
    el.style.clipPath = p >= 1 ? "none" : `inset(${top.toFixed(1)}px ${side.toFixed(1)}px 0px ${side.toFixed(1)}px round ${r.toFixed(1)}px ${r.toFixed(1)}px 0px 0px)`;
    el.style.setProperty("--s", (1.2 - .2 * p).toFixed(4));
  };
  function archFrame() {
    const vh = innerHeight;
    document.querySelectorAll(document.body.classList.contains("in-project") ? "#project .arch" : "#home .arch").forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.top >= vh) return setArch(el, 0);
      if (r.bottom < 0) return;
      const t = clamp((vh - r.top) / (Math.min(r.height, vh) * .9 + vh * .15));
      setArch(el, +(1 - Math.pow(1 - t, 3)).toFixed(3));
    });
  }

  /* Name window: the AVAHÎ letters grow until you fall through them into the render */
  const nameSec = $("#name"), nameWord = $("#nameWord"), nameBg = $("#nameBg"), nameSub = $("#nameSub");
  function nameFrame() {
    const r = nameSec.getBoundingClientRect(); if (r.top > innerHeight || r.bottom < 0) return;
    const t = clamp(-r.top / (nameSec.offsetHeight - innerHeight));
    nameWord.style.transform = `scale(${(1 + Math.pow(t, 2.4) * 26).toFixed(3)})`;
    nameWord.style.opacity = 1 - clamp((t - .35) / .25);
    nameBg.style.opacity = clamp((t - .35) / .3);
    nameSub.style.opacity = 1 - clamp(t * 4);
  }

  /* Scroll-linked: intro words and contact parallax */
  const contactBg = $(".contact-bg");
  function frame() {
    archFrame();
    if (!document.body.classList.contains("in-project")) {
      nameFrame();
      const vh = innerHeight, ri = intro.getBoundingClientRect();
      if (ri.top < vh && ri.bottom > 0) {
        const k = clamp((vh * .85 - ri.top) / (ri.height + vh * .2));
        const lit = Math.round(k * words.length);
        words.forEach((w, i) => w.classList.toggle("lit", i < lit));
      }
      const rc = contactBg.parentElement.getBoundingClientRect();
      if (rc.top < vh && rc.bottom > 0) contactBg.style.setProperty("--py", ((rc.top / vh) * -8).toFixed(2) + "%");
    }
    requestAnimationFrame(frame);
  }
  if (reduce) words.forEach(w => w.classList.add("lit")); else requestAnimationFrame(frame);

  /* Project pages */
  const view = $("#project");
  let lastScroll = 0, walk = null, cameFrom = null;
  const WALK = ["walkL", "push", "walkR", "dolly"];
  function renderProject(slug, shared) {
    const i = P.findIndex(p => p.slug === slug);
    if (i < 0) return closeProject();
    const p = P[i], n = P[(i + 1) % P.length];
    if (!document.body.classList.contains("in-project")) lastScroll = scrollY;
    if (walk) { walk(); walk = null; }
    const many = p.images.length > 1;
    view.innerHTML = `
      <div class="p-hero${shared ? " no-intro" : ""}"><img src="${fit(p.images[0], 1600)}"${srcset(p.images[0])} sizes="100vw" alt="${esc(p.title)}, ${esc(p.location)}">
        <div class="walk" hidden><span class="walk-label">${many ? "Walking through" : "Camera"}</span><span class="walk-n" aria-live="off">${many ? `1 / ${p.images.length}` : ""}</span><span class="walk-bar"><i></i></span><button class="walk-pause" aria-pressed="false">Pause</button></div>
      </div>
      <div class="p-head">
        <a class="p-back" href="#work">Back to all projects</a>
        <h1>${esc(p.title)}</h1>
        <dl class="p-meta">${[["Year", p.year], ["Location", p.location], ["Type of project", p.type], ["Area", p.area], ["Capacity", p.capacity], ["Our role", p.role], ["Status", p.status], ["Software", p.software]].filter(r => r[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
        <div class="desc">${String(p.text).split(/\n\s*\n/).map(t => `<p>${esc(t)}</p>`).join("")}</div>
      </div>
      <div class="gallery">${p.images.slice(1).map((src, k) => `<button class="arch" data-k="${k + 1}" aria-label="Open image ${k + 2} of ${p.images.length}"><img src="${fit(src, 1600)}"${srcset(src)} sizes="(max-width: 760px) 100vw, 90vw" alt="${esc(p.title)}, view ${k + 2}" loading="lazy"></button>`).join("")}</div>
      ${(p.drawings || []).map(dr => `<figure class="p-plan"><figcaption>${esc(dr.caption)}</figcaption><img src="${fit(dr.src, 1600)}"${srcset(dr.src)} sizes="100vw" alt="${esc(dr.caption)}, ${esc(p.title)}" loading="lazy"></figure>`).join("")}
      <a class="p-next" href="#project-${n.slug}"><small>Next project</small><strong>${esc(n.title)}</strong></a>`;
    view.hidden = false;
    document.body.classList.add("in-project");
    document.title = `${p.title} | Avahî Studio`;
    scrollTo({ top: 0, behavior: "instant" });
    const h1 = $("h1", view); h1.setAttribute("tabindex", "-1"); h1.focus({ preventScroll: true });
    view.querySelectorAll(".gallery button").forEach(b => b.addEventListener("click", () => openLb(p.images, +b.dataset.k)));
    const hero = $(".p-hero", view);

    /* Walk-through: the project's renders play one after another as slow forward camera moves,
       as if walking through the rooms. Starts after the opening, pauses when scrolled away. */
    const SH = 6800, FD = 1800;
    const hud = $(".walk", hero), num = $(".walk-n", hero), barI = $(".walk-bar i", hero), pauseBtn = $(".walk-pause", hero);
    barI.style.animationDuration = (many ? SH - FD : SH) + "ms";
    const px = Math.max(innerWidth, innerHeight) * Math.min(devicePixelRatio || 1, 2) / 1.15;
    const shots = p.images.map((src, k) => ({ img: fit(src, px), depth: "img/depth/" + src.split("/").pop(), move: WALK[k % WALK.length] }));
    if (glOK) setTimeout(() => {
      if (!hero.isConnected) return;
      walk = cinema(hero, shots, {
        shot: SH, fade: FD, hold: !many,
        visible: () => !document.hidden && scrollY < hero.offsetHeight * .9 && lb.hidden,
        onReady: () => { hud.hidden = false; },
        onShot: k => { num.textContent = many ? `${k + 1} / ${p.images.length}` : ""; barI.classList.remove("run"); void barI.offsetWidth; barI.classList.add("run"); },
      });
    }, shared ? 700 : 1300);
    pauseBtn.addEventListener("click", e => { e.stopPropagation(); if (!walk) return;
      const on = pauseBtn.getAttribute("aria-pressed") !== "true";
      pauseBtn.setAttribute("aria-pressed", on); pauseBtn.textContent = on ? "Play" : "Pause"; hero.classList.toggle("paused", on); walk.pause(on); });
    hero.addEventListener("click", () => openLb(p.images, walk ? walk.index() : 0));
  }
  function closeProject(target) {
    const wasOpen = document.body.classList.contains("in-project");
    if (wasOpen) { if (walk) { walk(); walk = null; } view.hidden = true; view.innerHTML = ""; document.body.classList.remove("in-project"); document.title = "Avahî Studio | Architecture and 3D visualization, Duhok"; }
    const el = target && document.getElementById(target);
    if (wasOpen && cameFrom) { const t = document.querySelector(`#featGrid a[href="#project-${cameFrom}"]`) || document.querySelector(`#allList a[href="#project-${cameFrom}"]`);
      if (t && !t.closest("[hidden]")) { scrollTo({ top: lastScroll, behavior: "instant" }); const r = t.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) t.scrollIntoView({ block: "center", behavior: "instant" }); return; } }
    if (el) el.scrollIntoView({ behavior: wasOpen ? "instant" : "smooth" });
    else if (wasOpen) scrollTo({ top: lastScroll, behavior: "instant" });
  }
  function route(shared) {
    const m = location.hash.match(/^#project-(.+)$/);
    if (m) { renderProject(decodeURIComponent(m[1]), shared); cameFrom = decodeURIComponent(m[1]); }
    else { closeProject(location.hash.slice(1)); cameFrom = null; }
  }

  /* Page transitions. Opening a project: the picture you clicked grows into the project's first image.
     Going back: the project image shrinks into its place on the home page.
     Anything else (next project, menu links from a project): the new page opens through the Avahî arch. */
  let clicked = null;
  document.addEventListener("click", e => { const a = e.target.closest && e.target.closest('a[href^="#"]'); clicked = a; }, true);
  const vtName = (el, on) => { if (el) el.style.viewTransitionName = on ? "proj" : ""; };
  const visibleImg = a => { const im = a && a.querySelector("img"); if (!im) return null;
    const r = im.getBoundingClientRect(); return r.width > 8 && getComputedStyle(im).visibility !== "hidden" && r.bottom > 0 && r.top < innerHeight ? im : null; };
  addEventListener("hashchange", () => {
    const toProject = /^#project-/.test(location.hash), inProject = document.body.classList.contains("in-project");
    if (!document.startViewTransition || reduce || (!toProject && !inProject)) return route();
    const root = document.documentElement;
    let oldEl = null, kind = "arch";
    if (toProject && !inProject) oldEl = visibleImg(clicked);
    if (!toProject && inProject) oldEl = $(".p-hero", view);
    const prevSlug = cameFrom;
    if (oldEl) { vtName(oldEl, true); kind = "share"; }
    root.classList.add("vt-" + kind);
    let newEl = null;
    const t = document.startViewTransition(() => {
      vtName(oldEl, false);
      route(kind === "share");
      if (kind !== "share") return;
      if (toProject) newEl = $(".p-hero", view);
      else { const a = document.querySelector(`#featGrid a[href="#project-${prevSlug}"]`) || document.querySelector(`#allList a[href="#project-${prevSlug}"]`); newEl = visibleImg(a); }
      if (newEl) vtName(newEl, true); else { root.classList.remove("vt-share"); root.classList.add("vt-arch"); }
    });
    t.finished.finally(() => { vtName(newEl, false); root.classList.remove("vt-share", "vt-arch"); clicked = null; });
  });
  route();

  /* Phone and tablet menu: opens through the Avahî arch, links rise one by one */
  {
    const btn = $("#menuBtn"), menu = $("#menu"), word = $(".menu-word", btn);
    const rest = [$("main"), $("#project"), $(".foot")];
    let closeT = 0;
    const setOpen = open => {
      clearTimeout(closeT);
      btn.setAttribute("aria-expanded", open); word.textContent = open ? "Close" : "Menu";
      document.documentElement.classList.toggle("menu-open", open);
      rest.forEach(el => el.inert = open);
      if (open) { menu.hidden = false; bar.classList.remove("away"); requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add("open"))); setTimeout(() => $("a", menu).focus({ preventScroll: true }), 350); }
      else { menu.classList.remove("open"); closeT = setTimeout(() => { menu.hidden = true; }, reduce ? 0 : 600); }
    };
    btn.addEventListener("click", () => setOpen(btn.getAttribute("aria-expanded") !== "true"));
    menu.addEventListener("click", e => { if (e.target.closest("a")) setOpen(false); });
    addEventListener("keydown", e => { if (e.key === "Escape" && !menu.hidden) { setOpen(false); btn.focus(); } });
    matchMedia("(min-width: 1001px)").addEventListener("change", e => { if (e.matches && !menu.hidden) setOpen(false); });
  }

  /* Filter the full project list by type. Rows glide to their new places. */
  {
    const chips = $("#chips"), rows = [...$("#allList").children];
    const order = ["Landscape", "Hospitality", "Commercial", "Retail", "Healthcare", "Residential"];
    const types = [...new Set(P.map(p => p.type))].sort((a, b) => (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99);
    const count = t => P.filter(p => p.type === t).length;
    chips.innerHTML = [["All", P.length], ...types.map(t => [t, count(t)])].map(([t, c], i) =>
      `<button class="chip" aria-pressed="${!i}" data-t="${esc(t)}">${esc(t)}<sup>${c}</sup></button>`).join("");
    rows.forEach((li, i) => { li.dataset.t = P[i].type; });
    const apply = t => rows.forEach(li => { li.hidden = t !== "All" && li.dataset.t !== t; });
    chips.addEventListener("click", e => {
      const b = e.target.closest(".chip"); if (!b || b.getAttribute("aria-pressed") === "true") return;
      chips.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", c === b));
      const t = b.dataset.t;
      if (!document.startViewTransition || reduce) return apply(t);
      document.documentElement.classList.add("vt-list");
      rows.forEach((li, i) => li.style.viewTransitionName = "row" + i);
      const vt = document.startViewTransition(() => apply(t));
      vt.finished.finally(() => { rows.forEach(li => li.style.viewTransitionName = ""); document.documentElement.classList.remove("vt-list"); });
    });
  }

  /* Lightbox */
  const lb = $("#lightbox"), lbImg = $("img", lb);
  let set = [], k = 0, opener = null;
  const show = () => { lbImg.src = set[k]; lbImg.alt = `Image ${k + 1} of ${set.length}`; };
  function openLb(images, start) { opener = document.activeElement; set = images; k = start; show(); lb.hidden = false; $(".lb-close", lb).focus(); }
  function closeLb() { lb.hidden = true; if (opener) opener.focus(); }
  $(".lb-close", lb).onclick = closeLb;
  $(".lb-prev", lb).onclick = () => { k = (k - 1 + set.length) % set.length; show(); };
  $(".lb-next", lb).onclick = () => { k = (k + 1) % set.length; show(); };
  lb.addEventListener("click", e => { if (e.target === lb) closeLb(); });
  /* Swipe left or right to change image on phones */
  let sx = null, sy = 0;
  lb.addEventListener("touchstart", e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  lb.addEventListener("touchend", e => { if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) $(dx < 0 ? ".lb-next" : ".lb-prev", lb).click(); }, { passive: true });
  addEventListener("keydown", e => {
    if (lb.hidden) return;
    if (e.key === "Escape") closeLb();
    if (e.key === "ArrowRight") $(".lb-next", lb).click();
    if (e.key === "ArrowLeft") $(".lb-prev", lb).click();
    if (e.key === "Tab") { const f = [...lb.querySelectorAll("button")]; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
  });
}
