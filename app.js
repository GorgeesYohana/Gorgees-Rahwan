{
  const P = window.PROJECTS;
  const $ = (s, r = document) => r.querySelector(s);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const bySlug = s => P.find(p => p.slug === s);
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
  const load = src => new Promise(res => { const i = new Image(); i.onload = i.onerror = () => res(i); i.src = src; });

  /* 1. Hero: line drawing appears, then the render sweeps in behind a sand line */
  const heroSet = ["supermarket", "jewelry-shop", "library-caf-outdoor-seating", "living-area-prime-view-towers", "master-bedroom-private-villa"].map(bySlug).filter(Boolean);
  const frame = $("#heroFrame"), cap = $("#heroCap");
  const cut = document.createElement("div"); cut.className = "cut"; frame.appendChild(cut);
  let hi = 0, layers = [];
  async function showHero(i) {
    const p = heroSet[i];
    const [sk, rd] = await Promise.all([load(p.sketch), load(p.images[0])]);
    sk.className = "sk"; sk.alt = "";
    rd.className = "rd"; rd.alt = `${p.title}, ${p.location}`;
    frame.insertBefore(sk, cut); frame.insertBefore(rd, cut);
    cap.innerHTML = `<a href="#project-${p.slug}">${esc(p.title)}</a>, ${esc(p.location)}`;
    const old = layers; layers = [sk, rd];
    if (reduce) { sk.classList.add("in"); rd.classList.add("in"); old.forEach(o => o.remove()); return; }
    requestAnimationFrame(() => requestAnimationFrame(() => sk.classList.add("in")));
    setTimeout(() => { rd.classList.add("in"); cut.classList.remove("go"); void cut.offsetWidth; cut.classList.add("go"); }, 1300);
    setTimeout(() => old.forEach(o => o.remove()), 3200);
  }
  setTimeout(() => showHero(0), reduce ? 0 : 500);
  if (!reduce) setInterval(() => { if (!document.body.classList.contains("in-project") && !document.hidden && scrollY < innerHeight) { hi = (hi + 1) % heroSet.length; showHero(hi); } }, 8000);

  /* 2. Featured: each render opens out of the last while the screen holds still */
  const featSet = ["jewelry-shop", "living-area-prime-view-towers", "master-bedroom-private-villa", "verda-padel-club-reception"].map(bySlug).filter(Boolean);
  const feat = $("#featured"), featFigs = $("#featFigs"), featCount = $("#featCount");
  feat.style.setProperty("--n", featSet.length + 1);
  featFigs.innerHTML = featSet.map(p => `<figure><img src="${p.images[0]}" alt="${esc(p.title)}, ${esc(p.location)}" loading="lazy">
    <figcaption><a href="#project-${p.slug}"><h3>${esc(p.title.split(",")[0])}</h3><span>${esc(p.location)} · ${esc(p.type)}</span></a></figcaption></figure>`).join("");
  const figs = [...featFigs.children];

  /* 3. All projects: scrolling down walks the gallery sideways */
  const walk = $("#walk"), track = $("#track"), walkBar = $("#walkBar");
  track.innerHTML = P.map(p => `<a class="card" href="#project-${p.slug}">
      <div class="ph"><img src="${p.images[0]}" alt="" loading="lazy"><img class="sk" src="${p.sketch}" alt="" loading="lazy"></div>
      <h3>${esc(p.title)}</h3><p>${esc(p.location)} · ${esc(p.type)}</p></a>`).join("");
  const cards = [...track.children];
  const sizeWalk = () => walk.style.setProperty("--len", Math.max(0, track.scrollWidth - innerWidth) + "px");
  addEventListener("resize", sizeWalk); addEventListener("load", sizeWalk); sizeWalk();

  function frameLoop() {
    if (!document.body.classList.contains("in-project")) {
      const vh = innerHeight;
      const rf = feat.getBoundingClientRect();
      if (rf.bottom > 0 && rf.top < vh) {
        const seg = clamp(-rf.top / (rf.height - vh)) * figs.length;
        figs.forEach((f, i) => {
          const open = i === 0 ? 1 : clamp((seg - i + .3) / .4);
          f.style.setProperty("--i", (50 * (1 - open)).toFixed(2) + "%");
          f.style.setProperty("--z", (1.15 - .15 * open).toFixed(3));
          const nxt = i === figs.length - 1 ? 0 : clamp((seg - i - .7) / .4); const show = clamp((open - .9) * 10) * (1 - clamp(nxt * 6));
          f.style.setProperty("--o", show.toFixed(2));
          f.style.setProperty("--t", (40 * (1 - show)).toFixed(1) + "px");
        });
        featCount.textContent = `${Math.min(figs.length, Math.floor(seg + .3) + 1)} / ${figs.length}`;
      }
      const rw = walk.getBoundingClientRect();
      if (rw.bottom > 0 && rw.top < vh) {
        const pr = clamp(-rw.top / (rw.height - vh));
        track.style.transform = `translateX(${(-(track.scrollWidth - innerWidth) * pr).toFixed(1)}px)`;
        walkBar.style.setProperty("--pr", pr.toFixed(3));
        cards.forEach(cd => { const r = cd.getBoundingClientRect(); if (r.right < 0 || r.left > innerWidth) return; const off = (r.left + r.width / 2 - innerWidth / 2) / innerWidth; cd.style.setProperty("--px", (-off * 8).toFixed(2) + "%"); });
      }
    }
    requestAnimationFrame(frameLoop);
  }
  if (!reduce) requestAnimationFrame(frameLoop);
  else figs.forEach(f => { f.style.setProperty("--o", 1); f.style.setProperty("--t", "0px"); });

  /* Project pages */
  const view = $("#project");
  let lastScroll = 0;
  function renderProject(slug) {
    const i = P.findIndex(p => p.slug === slug);
    if (i < 0) return closeProject();
    const p = P[i], n = P[(i + 1) % P.length];
    if (!document.body.classList.contains("in-project")) lastScroll = scrollY;
    view.innerHTML = `
      <div class="p-hero"><img class="sk" src="${p.sketch}" alt=""><img class="rd" src="${p.images[0]}" alt="${esc(p.title)}, ${esc(p.location)}"><div class="cut"></div></div>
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
    document.title = `${p.title} | Gorgees Yohana`;
    scrollTo(0, 0);
    const h1 = $("h1", view); h1.setAttribute("tabindex", "-1"); h1.focus({ preventScroll: true });
    view.querySelectorAll(".gallery button").forEach(b => b.addEventListener("click", () => openLb(p.images, +b.dataset.k)));
    $(".p-hero .rd", view).addEventListener("click", () => openLb(p.images, 0));
  }
  function closeProject(target) {
    const wasOpen = document.body.classList.contains("in-project");
    if (wasOpen) { view.hidden = true; view.innerHTML = ""; document.body.classList.remove("in-project"); document.title = "Gorgees Yohana, Architect"; sizeWalk(); }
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
