(() => {
  const P = window.PROJECTS;
  const $ = (s, r = document) => r.querySelector(s);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isResidential = p => p.type === "Residential";
  const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* Hero: renders reveal behind a sweeping section line */
  const heroPicks = ["supermarket", "jewelry-shop", "library-caf-outdoor-seating", "living-area-prime-view-towers", "master-bedroom-private-villa"];
  const heroSet = heroPicks.map(s => P.find(p => p.slug === s)).filter(Boolean);
  const frame = $("#heroFrame"), cap = $("#heroCap");
  const cut = document.createElement("div"); cut.className = "cut"; frame.appendChild(cut);
  let hi = 0, current = null;
  function showHero(i) {
    const p = heroSet[i];
    const img = new Image();
    img.src = p.images[0];
    img.alt = `${p.title}, ${p.location}`;
    img.decoding = "async";
    img.onload = () => {
      frame.insertBefore(img, cut);
      requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add("in")));
      cut.classList.remove("go"); void cut.offsetWidth; cut.classList.add("go");
      cap.innerHTML = `<a href="#project-${p.slug}">${esc(p.title)}</a>, ${esc(p.location)}`;
      const old = current; current = img;
      if (old) setTimeout(() => old.remove(), 1500);
    };
  }
  setTimeout(() => showHero(0), reduce ? 0 : 450);
  if (!reduce) setInterval(() => { if (!document.body.classList.contains("in-project") && !document.hidden) { hi = (hi + 1) % heroSet.length; showHero(hi); } }, 6500);

  /* Index */
  const list = $("#index");
  list.innerHTML = P.map(p => `<li data-type="${isResidential(p) ? "Residential" : "Commercial"}">
    <a href="#project-${p.slug}" data-img="${p.images[0]}">
      <img class="thumb" src="${p.images[0]}" alt="" loading="lazy">
      <h3>${esc(p.title)}</h3><span class="loc">${esc(p.location)}</span><span class="typ">${esc(p.type)}</span>
    </a></li>`).join("");

  document.querySelectorAll(".filters button").forEach(b => b.addEventListener("click", () => {
    document.querySelectorAll(".filters button").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
    const f = b.dataset.f;
    list.querySelectorAll("li").forEach(li => li.hidden = f !== "all" && li.dataset.type !== f);
  }));

  /* Cursor-following preview (fine pointers only) */
  const prev = $("#preview"), pimg = $("img", prev);
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    let x = 0, y = 0, tx = 0, ty = 0, raf = null;
    const loop = () => { x += (tx - x) * .18; y += (ty - y) * .18; prev.style.left = x + "px"; prev.style.top = y + "px"; raf = requestAnimationFrame(loop); };
    list.addEventListener("mousemove", e => { tx = e.clientX + 200; ty = e.clientY; if (!raf) { x = tx; y = ty; loop(); } });
    list.addEventListener("mouseover", e => { const a = e.target.closest("a"); if (a) { pimg.src = a.dataset.img; prev.classList.add("on"); } });
    list.addEventListener("mouseleave", () => { prev.classList.remove("on"); cancelAnimationFrame(raf); raf = null; });
  }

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
    document.title = `${p.title} | Gorgees Yohana`;
    scrollTo(0, 0);
    $("h1", view).setAttribute("tabindex", "-1"); $("h1", view).focus({ preventScroll: true });
    view.querySelectorAll(".gallery button").forEach(b => b.addEventListener("click", () => openLb(p.images, +b.dataset.k)));
    $(".p-hero img", view).addEventListener("click", () => openLb(p.images, 0));
  }
  function closeProject(target) {
    if (!document.body.classList.contains("in-project")) return;
    view.hidden = true; view.innerHTML = "";
    document.body.classList.remove("in-project");
    document.title = "Gorgees Yohana, Architect";
    const el = target && document.getElementById(target);
    if (el) el.scrollIntoView({ behavior: "instant" }); else scrollTo(0, lastScroll);
  }
  function route() {
    const h = location.hash;
    const m = h.match(/^#project-(.+)$/);
    if (m) renderProject(decodeURIComponent(m[1]));
    else closeProject(h.slice(1));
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
})();
