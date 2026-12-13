{
  const P = window.PROJECTS;
  const $ = (s, r = document) => r.querySelector(s);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const bySlug = s => P.find(p => p.slug === s);
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

  /* Hero: each render moves like a camera shot. A depth map of the render
     drives a WebGL parallax, so near objects move more than far ones. */
  const heroSet = [
    ["verda-padel-club-reception", "img/d05.webp", "push"],
    ["jewelry-shop", "img/d06.webp", "truck"],
    ["master-bedroom-private-villa", "img/d12.webp", "dolly"],
    ["library-caf-outdoor-seating", "img/d02.webp", "crane"],
    ["villa-kitchen-dining", "img/d10.webp", "orbit"],
    ["sipsense-coffee-shop", "img/d03.webp", "push"],
  ].map(([slug, depth, move]) => ({ p: bySlug(slug), depth, move })).filter(x => x.p);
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
    orbit: t => ({ x: .03 * Math.sin((ease(t) - .5) * 2.4), y: .006 * Math.cos(ease(t) * 3), push: .07 }),
  };
  const gl = !reduce && (() => { try { const c = document.createElement("canvas"); return c.getContext("webgl", { premultipliedAlpha: false, antialias: false }) ? c : null; } catch (e) { return null; } })();
  if (gl) startGL(gl); else startStill();

  function startStill() {
    heroSet.forEach((x, i) => { const im = new Image(); im.src = x.p.images[0]; im.alt = ""; if (i) im.loading = "lazy"; slides.appendChild(im); });
    const imgs = [...slides.children]; let hi = -1;
    const next = () => { hi = (hi + 1) % heroSet.length; imgs.forEach((im, i) => { im.classList.toggle("on", i === hi); }); caption(hi); };
    next();
    if (!reduce) setInterval(() => { if (!document.hidden && scrollY < innerHeight) next(); }, SHOT - FADE);
  }

  function startGL(cv) {
    const g = cv.getContext("webgl");
    slides.appendChild(cv); cv.className = "hero-gl";
    const vs = "attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;v.y=1.-v.y;gl_Position=vec4(a,0.,1.);}";
    const fs = `precision mediump float;varying vec2 v;uniform sampler2D img,dep;uniform vec2 cover,off;uniform float push,alpha;
      void main(){vec2 uv=(v-.5)*cover+.5;vec2 p=uv;float d=0.;
        for(int i=0;i<4;i++){d=texture2D(dep,p).r;p=(uv-.5)/(1.+push*(.35+d))+.5-off*(d-.35);}
        gl_FragColor=vec4(texture2D(img,clamp(p,.001,.999)).rgb,alpha);}`;
    const sh = (t, src) => { const s = g.createShader(t); g.shaderSource(s, src); g.compileShader(s); return s; };
    const pr = g.createProgram(); g.attachShader(pr, sh(g.VERTEX_SHADER, vs)); g.attachShader(pr, sh(g.FRAGMENT_SHADER, fs)); g.linkProgram(pr);
    if (!g.getProgramParameter(pr, g.LINK_STATUS)) { cv.remove(); return startStill(); }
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
    const ready = [];
    const prep = async i => { if (ready[i] !== undefined) return ready[i];
      ready[i] = null; const [im, dp] = await Promise.all([loadImg(heroSet[i].p.images[0]), loadImg(heroSet[i].depth)]);
      try { ready[i] = im && dp ? { img: tex(im), dep: tex(dp), w: im.width, h: im.height } : false; } catch (e) { ready[i] = false; } return ready[i]; };
    const size = () => { const r = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(cv.clientWidth * r); cv.height = Math.round(cv.clientHeight * r); g.viewport(0, 0, cv.width, cv.height); };
    addEventListener("resize", size);
    const draw = (i, t, a) => { const r = ready[i]; if (!r) return;
      const ca = cv.width / cv.height, ia = r.w / r.h;
      g.uniform2f(U("cover"), ca > ia ? 1 : ca / ia, ca > ia ? ia / ca : 1);
      const m = MOVES[heroSet[i].move](clamp(t));
      g.uniform2f(U("off"), m.x, m.y); g.uniform1f(U("push"), m.push); g.uniform1f(U("alpha"), a);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, r.img); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, r.dep);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4); };
    let cur = 0, start = 0, paused = 0;
    (async () => {
      if (!(await prep(0))) { cv.remove(); return startStill(); } size(); start = performance.now(); caption(0); cv.classList.add("on");
      prep(1);
      const loop = now => {
        const visible = !document.hidden && scrollY < innerHeight && !document.body.classList.contains("in-project");
        if (!visible) { if (!paused) paused = now; requestAnimationFrame(loop); return; }
        if (paused) { start += now - paused; paused = 0; }
        let el = now - start;
        const nx = (cur + 1) % heroSet.length;
        if (el > SHOT && ready[nx]) { cur = nx; start += SHOT - FADE; el -= SHOT - FADE; caption(cur); prep((cur + 1) % heroSet.length); }
        g.clearColor(.13, .13, .13, 1); g.clear(g.COLOR_BUFFER_BIT);
        draw(cur, el / SHOT, 1);
        if (el > SHOT - FADE && ready[nx]) draw(nx, (el - SHOT + FADE) / SHOT, clamp((el - (SHOT - FADE)) / FADE));
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    })();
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
    const np = $("#numProjects"); np.dataset.n = P.length; np.textContent = P.length;
    const nc = $("#numCountries"); nc.dataset.n = countries.length; nc.textContent = countries.length;
    $("#numCountriesText").textContent = `${countries.length === 1 ? "country" : "countries"} with our designs: ${list(countries)}`;
  }

  /* Selected projects */
  const featSlugs = ["jewelry-shop", "verda-padel-club-reception", "library-caf-outdoor-seating", "master-bedroom-private-villa", "sipsense-coffee-shop", "villa-kitchen-dining"];
  $("#featGrid").innerHTML = featSlugs.map(bySlug).filter(Boolean).map(p => `
    <a class="tile" href="#project-${p.slug}">
      <div class="ph"><img src="${p.images[0]}" alt="${esc(p.title)}, ${esc(p.location)}" loading="lazy"><span class="view" aria-hidden="true">View</span></div>
      <div class="cap"><h3>${esc(p.title)}</h3><span class="meta">${esc(p.location)}, ${esc(p.type)}</span></div>
    </a>`).join("");
  $("#allList").innerHTML = P.map(p => `<li><a href="#project-${p.slug}"><strong>${esc(p.title)}</strong><span>${esc(p.location)}</span><span>${esc(p.type)}</span><img src="${p.images[0]}" alt="" loading="lazy"></a></li>`).join("");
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
  document.querySelectorAll(".tile, .numbers strong").forEach(el => io.observe(el));

  /* Services: a render follows the cursor over each row */
  const peek = $("#servPeek"), peekImg = $("img", peek), serv = $("#services");
  $("#servList").querySelectorAll("li").forEach(li => {
    li.addEventListener("mouseenter", () => { peekImg.src = li.dataset.img; peek.classList.add("on"); });
    li.addEventListener("mouseleave", () => peek.classList.remove("on"));
  });
  serv.addEventListener("mousemove", e => { const r = serv.getBoundingClientRect(); peek.style.left = (e.clientX - r.left) + "px"; peek.style.top = (e.clientY - r.top) + "px"; });

  /* Scroll-linked: intro words and contact parallax */
  const contactBg = $(".contact-bg");
  function frame() {
    if (!document.body.classList.contains("in-project")) {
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
  let lastScroll = 0;
  function renderProject(slug) {
    const i = P.findIndex(p => p.slug === slug);
    if (i < 0) return closeProject();
    const p = P[i], n = P[(i + 1) % P.length];
    if (!document.body.classList.contains("in-project")) lastScroll = scrollY;
    view.innerHTML = `
      <div class="p-hero"><img src="${p.images[0]}" alt="${esc(p.title)}, ${esc(p.location)}"></div>
      <div class="p-head">
        <a class="p-back" href="#work">Back to all projects</a>
        <h1>${esc(p.title)}</h1>
        <dl class="p-meta">${[["Year", p.year], ["Location", p.location], ["Type of project", p.type], ["Capacity", p.capacity], ["Our role", p.role], ["Status", p.status], ["Software", p.software]].filter(r => r[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
        <div class="desc">${String(p.text).split(/\n\s*\n/).map(t => `<p>${esc(t)}</p>`).join("")}</div>
      </div>
      <div class="gallery">${p.images.slice(1).map((src, k) => `<button data-k="${k + 1}" aria-label="Open image ${k + 2} of ${p.images.length}"><img src="${src}" alt="${esc(p.title)}, view ${k + 2}" loading="lazy"></button>`).join("")}</div>
      ${p.plan ? `<figure class="p-plan"><img src="${p.plan}" alt="Site plan of ${esc(p.title)}" loading="lazy"><figcaption>Site plan</figcaption></figure>` : ""}
      <a class="p-next" href="#project-${n.slug}"><small>Next project</small><strong>${esc(n.title)}</strong></a>`;
    view.hidden = false;
    document.body.classList.add("in-project");
    document.title = `${p.title} | Avahî Studio`;
    scrollTo(0, 0);
    const h1 = $("h1", view); h1.setAttribute("tabindex", "-1"); h1.focus({ preventScroll: true });
    view.querySelectorAll(".gallery button").forEach(b => b.addEventListener("click", () => openLb(p.images, +b.dataset.k)));
    $(".p-hero img", view).addEventListener("click", () => openLb(p.images, 0));
  }
  function closeProject(target) {
    const wasOpen = document.body.classList.contains("in-project");
    if (wasOpen) { view.hidden = true; view.innerHTML = ""; document.body.classList.remove("in-project"); document.title = "Avahî Studio | Architecture and 3D visualization, Duhok"; }
    const el = target && document.getElementById(target);
    if (el) el.scrollIntoView({ behavior: wasOpen ? "instant" : "smooth" });
    else if (wasOpen) scrollTo(0, lastScroll);
  }
  function route() {
    const m = location.hash.match(/^#project-(.+)$/);
    if (m) renderProject(decodeURIComponent(m[1]));
    else closeProject(location.hash.slice(1));
  }
  addEventListener("hashchange", route);
  route();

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
  addEventListener("keydown", e => {
    if (lb.hidden) return;
    if (e.key === "Escape") closeLb();
    if (e.key === "ArrowRight") $(".lb-next", lb).click();
    if (e.key === "ArrowLeft") $(".lb-prev", lb).click();
    if (e.key === "Tab") { const f = [...lb.querySelectorAll("button")]; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
  });
}
