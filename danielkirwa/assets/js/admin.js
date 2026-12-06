import { firebaseEnabled, getFirebase, loadContent, loadDefaults, saveContent } from "./data.js";

// Field types: text, textarea, url, image, lines (one per line -> array), tags (comma separated -> array), select
const SCHEMA = {
  profile: {
    label: "Profile", type: "object",
    fields: [
      ["name", "Full name", "text"], ["shortName", "Logo text", "text", "Shown top-left, e.g. Daniel."],
      ["roles", "Rotating job titles", "lines", "One per line; they type out in the hero"],
      ["availability", "Availability badge", "text"], ["tagline", "Hero introduction", "textarea", "", true],
      ["about", "About me", "textarea", "Leave a blank line between paragraphs", true],
      ["location", "Location", "text"], ["email", "Email", "text"],
      ["phone", "Phone", "text"], ["whatsapp", "WhatsApp number", "text", "Digits only with country code, e.g. 254791958878"],
      ["photo", "Hero photo", "image", "Transparent PNG works best"], ["aboutPhoto", "About photo", "image"],
      ["cvUrl", "CV download link", "url", "e.g. a Google Drive share link, or assets/cv.pdf"],
      ["socials.github", "GitHub URL", "url"], ["socials.linkedin", "LinkedIn URL", "url"], ["socials.codingal", "Codingal profile URL", "url"]
    ]
  },
  stats: { label: "Stats", type: "list", title: (i) => `${i.value || ""} ${i.label || ""}`, fields: [["value", "Number", "text", "Include ★ to show it as the rating badge"], ["label", "Label", "text"]] },
  services: { label: "What I do", type: "list", title: (i) => i.title, fields: [["icon", "Icon", "select", "", false, ["teach", "code", "support"]], ["title", "Title", "text"], ["text", "Description", "textarea", "", true]] },
  experience: { label: "Experience", type: "list", title: (i) => `${i.role || "New role"} · ${i.org || ""}`, fields: [["role", "Role", "text"], ["org", "Organisation", "text"], ["period", "Period", "text", "e.g. Nov 2022 – Present"], ["location", "Location", "text"], ["points", "Highlights", "lines", "One per line", true]] },
  projects: { label: "Projects", type: "list", title: (i) => i.title || "New project", fields: [["title", "Title", "text"], ["category", "Category", "text", "Used for the filter buttons, e.g. Web, Desktop, Android"], ["description", "Description", "textarea", "", true], ["tech", "Technologies", "tags", "Comma separated"], ["image", "Screenshot", "image"], ["link", "Live demo URL", "url"], ["repo", "Source code URL", "url"]] },
  skills: { label: "Skills", type: "list", title: (i) => i.group || "New group", fields: [["group", "Group name", "text"], ["items", "Skills", "tags", "Comma separated", true]] },
  education: { label: "Education", type: "list", title: (i) => i.degree || "New entry", fields: [["degree", "Qualification", "text"], ["school", "Institution", "text"], ["period", "Period", "text"], ["note", "Note", "text"]] },
  certifications: { label: "Certifications", type: "list", title: (i) => i.name || "New certificate", fields: [["name", "Certificate", "text"], ["issuer", "Issuer", "text"], ["year", "Year", "text"], ["link", "Certificate link", "url"]] }
};

const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const getPath = (o, p) => p.split(".").reduce((a, k) => (a ? a[k] : undefined), o);
const setPath = (o, p, v) => { const ks = p.split("."); const last = ks.pop(); ks.reduce((a, k) => (a[k] ??= {}), o)[last] = v; };

let content = null;
let current = "profile";
let dirty = false;
const expanded = new Set();

function setDirty(v) {
  dirty = v;
  const s = $("#save-state");
  s.className = "save-state" + (v ? " dirty" : "");
  s.textContent = v ? "Unsaved changes" : s.textContent;
}

function toValue(type, raw) {
  if (type === "lines") return raw.split("\n").map((x) => x.trim()).filter(Boolean);
  if (type === "tags") return raw.split(",").map((x) => x.trim()).filter(Boolean);
  return raw;
}
function fromValue(type, v) {
  if (type === "lines") return (v || []).join("\n");
  if (type === "tags") return (v || []).join(", ");
  return v ?? "";
}

function fieldHtml([key, label, type, hint = "", full = false, options = []], value, id) {
  const val = esc(fromValue(type, value));
  const cls = "field" + (full || type === "textarea" || type === "lines" ? " full" : "");
  let input;
  if (type === "textarea" || type === "lines") input = `<textarea data-key="${key}" data-type="${type}" rows="${type === "lines" ? 4 : 5}">${val}</textarea>`;
  else if (type === "select") input = `<select data-key="${key}" data-type="${type}">${options.map((o) => `<option ${o === value ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  else if (type === "image") input = `<div class="img-field"><img src="${val}" alt="" onerror="this.style.visibility='hidden'" onload="this.style.visibility='visible'"><input data-key="${key}" data-type="${type}" value="${val}" placeholder="assets/img/… or https://…"></div>`;
  else input = `<input data-key="${key}" data-type="${type}" value="${val}" ${type === "url" ? 'inputmode="url"' : ""}>`;
  return `<label class="${cls}" for="${id}"><span>${esc(label)}</span>${input.replace("data-key", `id="${id}" data-key`)}${hint ? `<small>${esc(hint)}</small>` : ""}</label>`;
}

function renderTabs() {
  const tabs = Object.entries(SCHEMA).map(([k, s]) => {
    const n = s.type === "list" ? `<span class="count">${(content[k] || []).length}</span>` : "";
    return `<button data-tab="${k}" class="${k === current ? "active" : ""}">${s.label}${n}</button>`;
  });
  if (firebaseEnabled) tabs.push(`<button data-tab="messages" class="${current === "messages" ? "active" : ""}">Messages</button>`);
  $("#tabs").innerHTML = tabs.join("");
}

function renderPanel() {
  renderTabs();
  const panel = $("#panel");
  if (current === "messages") { $("#panel-title").textContent = "Messages"; return renderMessages(panel); }
  const s = SCHEMA[current];
  $("#panel-title").textContent = s.label;
  if (s.type === "object") {
    const obj = content[current] || {};
    panel.innerHTML = `<div class="card"><div class="grid" data-index="-1">${s.fields.map((f, n) => fieldHtml(f, getPath(obj, f[0]), `f-${n}`)).join("")}</div></div>`;
    return;
  }
  const list = content[current] || [];
  panel.innerHTML = list.map((item, i) => `
    <div class="card ${expanded.has(current + i) ? "" : "collapsed"}" data-card="${i}">
      <div class="item-head" data-toggle="${i}">
        <span class="num">${i + 1}</span><h3>${esc(s.title(item) || "Untitled")}</h3>
        <div class="item-tools">
          <button class="icon-btn" data-move="${i}" data-dir="-1" title="Move up" aria-label="Move up">↑</button>
          <button class="icon-btn" data-move="${i}" data-dir="1" title="Move down" aria-label="Move down">↓</button>
          <button class="icon-btn danger" data-del="${i}" title="Delete" aria-label="Delete">✕</button>
        </div>
      </div>
      <div class="item-body"><div class="grid" data-index="${i}">${s.fields.map((f, n) => fieldHtml(f, item[f[0]], `f-${i}-${n}`)).join("")}</div></div>
    </div>`).join("") + `<button class="add" id="add-item">+ Add ${s.label.toLowerCase().replace(/s$/, "")}</button>`;
}

async function renderMessages(panel) {
  panel.innerHTML = `<p class="empty">Loading messages…</p>`;
  try {
    const f = await getFirebase();
    const q = f.fs.query(f.fs.collection(f.db, "messages"), f.fs.orderBy("createdAt", "desc"));
    const snap = await f.fs.getDocs(q);
    if (snap.empty) { panel.innerHTML = `<p class="empty">No messages yet. They'll appear here when someone uses your contact form.</p>`; return; }
    panel.innerHTML = snap.docs.map((d) => {
      const m = d.data(); const when = m.createdAt?.toDate ? m.createdAt.toDate().toLocaleString() : "";
      return `<div class="card msg"><div class="msg-head"><div><strong>${esc(m.name)}</strong> · <a href="mailto:${esc(m.email)}">${esc(m.email)}</a></div>
        <div class="muted small">${esc(when)} <button class="icon-btn danger" data-delmsg="${d.id}" aria-label="Delete message">✕</button></div></div><p>${esc(m.message)}</p></div>`;
    }).join("");
  } catch (err) {
    panel.innerHTML = `<p class="empty">Couldn't load messages: ${esc(err.message)}</p>`;
  }
}

// Events
document.addEventListener("input", (e) => {
  const el = e.target.closest("[data-key]"); if (!el) return;
  const idx = Number(el.closest("[data-index]").dataset.index);
  const value = toValue(el.dataset.type, el.value);
  if (idx === -1) { content[current] ??= {}; setPath(content[current], el.dataset.key, value); }
  else {
    content[current][idx][el.dataset.key] = value;
    const h = el.closest(".card").querySelector(".item-head h3");
    h.textContent = SCHEMA[current].title(content[current][idx]) || "Untitled";
  }
  if (el.dataset.type === "image") { const img = el.parentElement.querySelector("img"); img.src = el.value; }
  setDirty(true);
});

document.addEventListener("click", async (e) => {
  const tab = e.target.closest("[data-tab]");
  if (tab) { current = tab.dataset.tab; renderPanel(); return; }

  const mv = e.target.closest("[data-move]");
  if (mv) {
    e.stopPropagation();
    const i = +mv.dataset.move, j = i + +mv.dataset.dir, list = content[current];
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    const a = expanded.has(current + i), b = expanded.has(current + j);
    expanded.delete(current + i); expanded.delete(current + j);
    if (a) expanded.add(current + j); if (b) expanded.add(current + i);
    setDirty(true); renderPanel(); return;
  }
  const del = e.target.closest("[data-del]");
  if (del) {
    e.stopPropagation();
    const i = +del.dataset.del;
    if (!confirm(`Delete "${SCHEMA[current].title(content[current][i]) || "this item"}"?`)) return;
    content[current].splice(i, 1); expanded.clear(); setDirty(true); renderPanel(); return;
  }
  const tog = e.target.closest("[data-toggle]");
  if (tog) {
    const key = current + tog.dataset.toggle;
    expanded.has(key) ? expanded.delete(key) : expanded.add(key);
    tog.closest(".card").classList.toggle("collapsed"); return;
  }
  if (e.target.id === "add-item") {
    const blank = {}; SCHEMA[current].fields.forEach(([k, , t, , , opts]) => { blank[k] = t === "lines" || t === "tags" ? [] : t === "select" ? opts[0] : ""; });
    content[current] ??= []; content[current].push(blank);
    expanded.add(current + (content[current].length - 1)); setDirty(true); renderPanel();
    $("#panel .card:last-of-type input, #panel .card:last-of-type select")?.focus(); return;
  }
  const dm = e.target.closest("[data-delmsg]");
  if (dm && confirm("Delete this message?")) {
    const f = await getFirebase(); await f.fs.deleteDoc(f.fs.doc(f.db, "messages", dm.dataset.delmsg)); renderPanel();
  }
});

$("#save").addEventListener("click", async () => {
  const btn = $("#save"), state = $("#save-state");
  if (!firebaseEnabled) { state.className = "save-state dirty"; state.textContent = "Connect Firebase to publish, or use Export JSON"; return; }
  btn.disabled = true; state.className = "save-state"; state.textContent = "Publishing…";
  try {
    const { updatedAt, ...clean } = content;
    await saveContent(clean);
    dirty = false; state.className = "save-state ok"; state.textContent = "Published ✓ Live on your site now";
  } catch (err) {
    console.error(err); state.className = "save-state dirty";
    state.textContent = /permission/i.test(err.message) ? "Not allowed: check your Firestore rules UID" : "Publish failed: " + err.message;
  } finally { btn.disabled = false; }
});

$("#export").addEventListener("click", () => {
  const { updatedAt, ...clean } = content;
  const blob = new Blob([JSON.stringify(clean, null, 2)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "content.json" });
  a.click(); URL.revokeObjectURL(a.href);
});

$("#import").addEventListener("change", async (e) => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data.profile) throw new Error("This doesn't look like a portfolio content file.");
    content = data; expanded.clear(); setDirty(true); renderPanel();
  } catch (err) { alert("Import failed: " + err.message); }
  e.target.value = "";
});

addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

async function showApp() {
  $("#login-view").hidden = true; $("#app-view").hidden = false;
  content = await loadContent();
  renderPanel();
}

async function boot() {
  if (!firebaseEnabled) {
    $("#setup-banner").hidden = false;
    content = await loadDefaults();
    $("#app-view").hidden = false; renderPanel(); return;
  }
  const f = await getFirebase();
  const { onAuthStateChanged, signInWithEmailAndPassword, signOut } = f.authMod;
  $("#signout").hidden = false;
  $("#signout").onclick = () => { if (!dirty || confirm("You have unpublished changes. Sign out anyway?")) signOut(f.auth); };
  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const { email, password } = Object.fromEntries(new FormData(e.target));
    $("#login-err").textContent = "";
    try { await signInWithEmailAndPassword(f.auth, email, password); }
    catch (err) { $("#login-err").textContent = "Sign-in failed. Check your email and password."; }
  });
  onAuthStateChanged(f.auth, (user) => {
    if (user) showApp();
    else { $("#app-view").hidden = true; $("#login-view").hidden = false; }
  });
}

boot().catch((err) => { console.error(err); document.body.innerHTML = `<p style="padding:2rem">Admin failed to load: ${esc(err.message)}</p>`; });
