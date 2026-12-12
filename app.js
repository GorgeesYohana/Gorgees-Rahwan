{
  const P = window.PROJECTS;
  const $ = (s, r = document) => r.querySelector(s);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const bySlug = s => P.find(p => p.slug === s);
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

  /* Hero: full-screen renders, slow drift and crossfade */
  const heroSet = ["verda-padel-club-reception", "jewelry-shop", "master-bedroom-private-villa", "library-caf-outdoor-seating", "villa-kitchen-dining", "sipsense-coffee-shop"].map(bySlug).filter(Boolean);
  const slides = $("#heroSlides"), nowT = $("#nowTitle"), nowP = $("#nowPlace"), nowBar = $("#nowBar");
  heroSet.forEach((p, i) => { const im = new Image(); im.src = p.images[0]; im.alt = ""; if (i > 0) im.loading = "lazy"; slides.appendChild(im); });
  const imgs = [...slides.children];
  let hi = -1;
  function nextHero() {
    hi = (hi + 1) % heroSet.length;
    imgs.forEach((im, i) => { if (i === hi) { im.classList.remove("on"); void im.offsetWidth; im.classList.add("on"); } else im.classList.remove("on"); });
    nowT.textContent = heroSet[hi].title; nowP.textContent = heroSet[hi].location;
    nowBar.classList.remove("run"); void nowBar.offsetWidth; if (!reduce) nowBar.classList.add("run");
  }
  nextHero();
  if (!reduce) setInterval(() => { if (!document.hidden && scrollY < innerHeight && !document.body.classList.contains("in-project")) nextHero(); }, 6000);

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
    more.setAttribute("aria-expanded", open); more.textContent = open ? "Show fewer projects" : "See all 18 projects";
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
        <div><a class="p-back" href="#work">Back to all projects</a><h1>${esc(p.title)}</h1><p class="desc">${esc(p.text)}</p></div>
        <dl class="p-meta">
          <div><dt>Location</dt><dd>${esc(p.location)}</dd></div>
          <div><dt>Type</dt><dd>${esc(p.type)}</dd></div>
          <div><dt>My role</dt><dd>${esc(p.role)}</dd></div>
          <div><dt>Software</dt><dd>${esc(p.software)}</dd></div>
        </dl>
      </div>
      <div class="gallery">${p.images.slice(1).map((src, k) => `<button data-k="${k + 1}" aria-label="Open image ${k + 2} of ${p.images.length}"><img src="${src}" alt="${esc(p.title)}, view ${k + 2}" loading="lazy"></button>`).join("")}</div>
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
