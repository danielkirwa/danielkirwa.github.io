import { loadContent, sendMessage } from "./data.js";

const ICONS = {
  github: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z"/></svg>',
  linkedin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z"/></svg>',
  codingal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z"/></svg>',
  whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 14.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1l-.9 1.2c-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.5.3-.5c.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5 2.5 1 3 .8 3.6.7.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.1-.3-.2-.6-.3ZM12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.3c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.3 8.3 0 1 1 12 20.3Z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
  external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
  teach: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10 12 5 2 10l10 5 10-5Z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/></svg>',
  code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 7-5 5 5 5M16 7l5 5-5 5"/></svg>',
  support: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>'
};
const STAT_EMOJI = ["🎬", "🧑‍🎓", "🌍", "⭐", "🚀", "🏆"];
const SKILL_EMOJI = { languages: "⌨️", "web & mobile": "📱", "data & systems": "🗄️", tools: "🛠️", teaching: "🧑‍🏫" };
const EDU_EMOJI = ["🎓", "📘", "🏫", "📗"];
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = (u) => (/^(https?:|mailto:|tel:|assets\/|\.\/|\/)/i.test(String(u || "").trim()) ? esc(u) : "");
const get = (o, p) => p.split(".").reduce((a, k) => (a ? a[k] : undefined), o);
const stagger = (i) => `style="--delay:${(i % 6) * 0.08}s"`;

function render(c) {
  const p = c.profile || {};
  $$("[data-bind]").forEach((el) => { el.textContent = get(c, el.dataset.bind) ?? ""; });
  $("#hero-img").src = p.photo || "";
  $("#about-img").src = p.aboutPhoto || p.photo || "";
  if (p.cvUrl) Object.assign($("#cv-link"), { href: p.cvUrl, hidden: false, target: "_blank", rel: "noopener" });

  $("#hero-socials").innerHTML = Object.entries(p.socials || {}).filter(([, u]) => safeUrl(u)).map(([k, u]) =>
    `<li><a href="${safeUrl(u)}" target="_blank" rel="noopener" aria-label="${esc(k)}">${ICONS[k] || ICONS.external}</a></li>`).join("");

  const stats = c.stats || [];
  $("#stats-grid").innerHTML = stats.map((s, i) =>
    `<div class="stat reveal" ${stagger(i)}><span class="ico">${STAT_EMOJI[i % STAT_EMOJI.length]}</span><strong data-count="${esc(s.value)}">${esc(s.value)}</strong><span>${esc(s.label)}</span></div>`).join("");
  const rating = stats.find((s) => /★/.test(s.value));
  if (rating) { $("#badge-value").textContent = rating.value; $("#badge-label").textContent = rating.label; }
  else $(".sticker-rating").hidden = true;

  const words = (c.skills || []).flatMap((g) => g.items || []);
  const half = words.map((w) => `<span>${esc(w)}</span>`).join("");
  $("#marquee").innerHTML = half + half;

  $("#about-text").innerHTML = String(p.about || "").split(/\n\s*\n/).filter(Boolean).map((t) => `<p>${esc(t)}</p>`).join("");
  $("#services").innerHTML = (c.services || []).map((s, i) =>
    `<div class="service reveal" ${stagger(i)}><div class="ico">${ICONS[s.icon] || ICONS.code}</div><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div>`).join("");

  $("#timeline").innerHTML = (c.experience || []).map((e, i) => `
    <li class="tl-item reveal" data-anim="${i % 2 ? "right" : "left"}" data-n="${String(i + 1).padStart(2, "0")}"><div class="tl-card">
      <span class="tl-period">${esc(e.period)}${e.location ? " · " + esc(e.location) : ""}</span>
      <h3>${esc(e.role)}</h3><div class="tl-org">${esc(e.org)}</div>
      ${(e.points || []).length ? `<ul>${e.points.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
    </div></li>`).join("");

  renderProjects(c.projects || []);

  $("#skills-list").innerHTML = (c.skills || []).map((g, i) => `
    <div class="skill-group reveal" ${stagger(i)}><h3><span>${SKILL_EMOJI[String(g.group).toLowerCase()] || "✨"}</span>${esc(g.group)}</h3>
    <div class="chips">${(g.items || []).map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div></div>`).join("");

  $("#edu-list").innerHTML = (c.education || []).map((e, i) => `
    <li class="edu-item reveal" ${stagger(i)}><span class="edu-ico">${EDU_EMOJI[i % EDU_EMOJI.length]}</span><div>
    <h3>${esc(e.degree)}</h3><div class="edu-school">${esc(e.school)}</div>
    <div class="edu-meta">${esc(e.period)}${e.note ? " · " + esc(e.note) : ""}</div></div></li>`).join("");

  $("#certs").innerHTML = (c.certifications || []).map((x, i) => `
    <li class="cert reveal" ${stagger(i)}><strong>${esc(x.name)}</strong><span>${esc(x.issuer)}${x.year ? " · " + esc(x.year) : ""}</span>
    ${safeUrl(x.link) ? `<br><a href="${safeUrl(x.link)}" target="_blank" rel="noopener">View certificate ↗</a>` : ""}</li>`).join("");

  const rows = [];
  if (p.email) rows.push(`<li><a href="mailto:${esc(p.email)}"><span class="ci">${ICONS.mail}</span>${esc(p.email)}</a></li>`);
  if (p.phone) rows.push(`<li><a href="tel:${esc(p.phone.replace(/\s/g, ""))}"><span class="ci">${ICONS.phone}</span>${esc(p.phone)}</a></li>`);
  if (p.whatsapp) rows.push(`<li><a href="https://wa.me/${esc(String(p.whatsapp).replace(/\D/g, ""))}" target="_blank" rel="noopener"><span class="ci">${ICONS.whatsapp}</span>Chat on WhatsApp</a></li>`);
  if (p.location) rows.push(`<li><span class="row"><span class="ci">${ICONS.pin}</span>${esc(p.location)}</span></li>`);
  $("#contact-list").innerHTML = rows.join("");

  typeRoles(p.roles || []);
  runTerminal(c);
  observe();
}

function renderProjects(projects) {
  const cats = ["All", ...new Set(projects.map((p) => p.category).filter(Boolean))];
  const filters = $("#filters"), grid = $("#project-grid");
  filters.innerHTML = cats.map((c, i) => `<button role="tab" aria-selected="${i === 0}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
  const links = (p) => `${safeUrl(p.link) ? `<a href="${safeUrl(p.link)}" target="_blank" rel="noopener">${ICONS.external} Live demo</a>` : ""}
    ${safeUrl(p.repo) ? `<a href="${safeUrl(p.repo)}" target="_blank" rel="noopener">${ICONS.github} Source code</a>` : ""}`;
  const draw = (cat) => {
    grid.innerHTML = projects.filter((p) => cat === "All" || p.category === cat).map((p, i) => `
      <article class="project" style="animation-delay:${i * 0.06}s">
        <div class="project-img">${p.image ? `<img src="${safeUrl(p.image)}" alt="${esc(p.title)} screenshot" loading="lazy">` : ""}
          ${p.category ? `<span class="project-cat">${esc(p.category)}</span>` : ""}
          <div class="project-overlay">${links(p)}</div></div>
        <div class="project-body"><h3>${esc(p.title)}</h3><p>${esc(p.description)}</p>
          <div class="tags">${(p.tech || []).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
          <div class="project-links">${links(p)}</div></div>
      </article>`).join("");
    if (!REDUCED && matchMedia("(hover: hover)").matches) $$(".project", grid).forEach(tilt);
  };
  filters.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $$("button", filters).forEach((x) => x.setAttribute("aria-selected", x === b));
    draw(b.dataset.cat);
  };
  draw("All");
}

function tilt(card) {
  card.addEventListener("pointermove", (e) => {
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    card.style.transform = `rotateY(${x * 10}deg) rotateX(${-y * 10}deg) translateY(-6px)`;
  });
  card.addEventListener("pointerleave", () => { card.style.transform = ""; });
}

let roleTimer;
function typeRoles(roles) {
  const el = $("#role"); clearTimeout(roleTimer);
  if (!roles.length) return;
  if (REDUCED) { el.textContent = roles.join(" · "); return; }
  let r = 0, i = 0, del = false;
  const tick = () => {
    const w = roles[r]; i += del ? -1 : 1; el.textContent = w.slice(0, i);
    let wait = del ? 40 : 80;
    if (!del && i === w.length) { del = true; wait = 1900; }
    else if (del && i === 0) { del = false; r = (r + 1) % roles.length; wait = 350; }
    roleTimer = setTimeout(tick, wait);
  };
  tick();
}

function runTerminal(c) {
  const p = c.profile || {}, s = c.stats || [];
  const script = [
    ["$ ", "whoami", p.name || ""],
    ["$ ", "./impact --codingal", s.slice(0, 3).map((x) => `${x.value} ${x.label}`).join("\n")],
    ["$ ", "echo $STATUS", p.availability || "Open to work"]
  ];
  const out = $("#terminal");
  if (REDUCED) { out.innerHTML = script.map(([pr, cmd, res]) => `<span class="p">${pr}</span>${esc(cmd)}\n<span class="o">${esc(res)}</span>`).join("\n") + "\n"; return; }
  let html = "", li = 0, ci = 0, phase = 0;
  const step = () => {
    if (li >= script.length) { out.innerHTML = html + `<span class="p">$ </span><span class="c"></span>`; return; }
    const [pr, cmd, res] = script[li];
    if (phase === 0) { html += `<span class="p">${pr}</span>`; phase = 1; }
    if (phase === 1) {
      if (ci < cmd.length) { html += esc(cmd[ci++]); out.innerHTML = html + `<span class="c"></span>`; return setTimeout(step, 55); }
      phase = 2; return setTimeout(step, 350);
    }
    html += `\n<span class="o">${esc(res)}</span>\n`; out.innerHTML = html;
    li++; ci = 0; phase = 0; setTimeout(step, 700);
  };
  setTimeout(step, 900);
}

function countUp(el) {
  const raw = el.dataset.count, m = raw.match(/^(\D*)([\d,.]+)(.*)$/);
  if (!m || REDUCED) return;
  const [, pre, num, post] = m, target = parseFloat(num.replace(/,/g, "")), decimals = (num.split(".")[1] || "").length;
  const commas = num.includes(","), t0 = performance.now(), dur = 1600;
  const fmt = (v) => { const s = v.toFixed(decimals); return commas ? Number(s).toLocaleString("en-US", { minimumFractionDigits: decimals }) : s; };
  const frame = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
    el.textContent = pre + fmt(target * e) + post;
    if (k < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

let io;
function observe() {
  io?.disconnect();
  if (!("IntersectionObserver" in window)) { $$(".reveal").forEach((e) => e.classList.add("in")); return; }
  io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (!en.isIntersecting) return;
    en.target.classList.add("in");
    const n = en.target.querySelector("[data-count]"); if (n) countUp(n);
    io.unobserve(en.target);
  }), { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
  $$(".reveal:not(.in)").forEach((e) => io.observe(e));
}

function floaters() {
  if (REDUCED) return;
  const glyphs = ["{ }", "</>", "( )", ";", "=>", "[ ]", "#", "if", "def", "&&", "++", "py", "{}"];
  const box = $("#floaters"), n = innerWidth < 760 ? 8 : 16;
  box.innerHTML = Array.from({ length: n }, (_, i) => {
    const r = (a, b) => (a + Math.random() * (b - a)).toFixed(1);
    return `<span class="floater" style="left:${r(2, 96)}%;top:${r(5, 90)}%;--s:${r(14, 30)}px;--d:${r(9, 18)}s;--x:${r(-50, 50)}px;--y:${r(-60, 60)}px;--rot:${r(-30, 30)}deg;animation-delay:-${r(0, 10)}s">${glyphs[i % glyphs.length]}</span>`;
  }).join("");
}

function chrome(content) {
  const nav = $("#nav"), bar = $("#progress"), top = $("#to-top"), fill = $("#tl-fill"), tl = $("#timeline-wrap");
  const para = $$("[data-speed]");
  let lastY = scrollY, ticking = false;
  const onScroll = () => {
    const y = scrollY, h = document.documentElement.scrollHeight - innerHeight;
    bar.style.setProperty("--p", h > 0 ? y / h : 0);
    nav.classList.toggle("scrolled", y > 30);
    nav.classList.toggle("hide", y > 500 && y > lastY && !$("#nav-links").classList.contains("open"));
    top.classList.toggle("show", y > innerHeight);
    const r = tl.getBoundingClientRect();
    fill.parentElement.style.setProperty("--tl", Math.max(0, Math.min(1, (innerHeight * 0.6 - r.top) / r.height)));
    if (!REDUCED && innerWidth >= 760) para.forEach((el) => {
      const sec = el.closest("section"), sr = sec.getBoundingClientRect();
      if (sr.bottom < 0 || sr.top > innerHeight) return;
      el.style.translate = `0 ${(-sr.top * parseFloat(el.dataset.speed)).toFixed(1)}px`;
    });
    lastY = y; ticking = false;
  };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener("resize", () => { if (innerWidth < 760) para.forEach((el) => { el.style.translate = ""; }); onScroll(); }); onScroll();

  const toggle = $(".nav-toggle"), links = $("#nav-links");
  toggle.onclick = () => { const o = links.classList.toggle("open"); toggle.setAttribute("aria-expanded", o); };
  links.addEventListener("click", (e) => { if (e.target.closest("a")) { links.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); } });

  const navIo = new IntersectionObserver((es) => es.forEach((en) => {
    if (en.isIntersecting) $$("a", links).forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id));
  }), { rootMargin: "-45% 0px -50% 0px" });
  $$("main section[id]").forEach((s) => navIo.observe(s));

  $("#year").textContent = new Date().getFullYear();

  const form = $("#contact-form"), note = $("#form-note");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    if (!d.name.trim() || !/^\S+@\S+\.\S+$/.test(d.email) || !d.message.trim()) {
      note.className = "form-note err"; note.textContent = "Please add your name, a valid email and a message."; return;
    }
    const btn = form.querySelector("button"); btn.disabled = true; note.className = "form-note"; note.textContent = "Sending…";
    try {
      if (await sendMessage(d)) {
        form.reset(); form.classList.remove("sent"); void form.offsetWidth; form.classList.add("sent");
        note.className = "form-note ok"; note.textContent = "Message sent! I'll get back to you soon.";
      } else {
        const to = content.profile?.email || "";
        location.href = `mailto:${to}?subject=${encodeURIComponent("Hello from " + d.name)}&body=${encodeURIComponent(d.message + "\n\n" + d.name + " <" + d.email + ">")}`;
        note.textContent = `Opening your email app… If nothing opens, email me at ${to}.`;
      }
    } catch (err) {
      console.error(err); note.className = "form-note err"; note.textContent = `That didn't go through. Please email me at ${content.profile?.email || ""}.`;
    } finally { btn.disabled = false; }
  });
}

floaters();
loadContent().then((c) => { render(c); chrome(c); })
  .catch((err) => { console.error(err); document.body.insertAdjacentHTML("afterbegin", '<p style="padding:1rem;background:#fee">Content failed to load.</p>'); });
