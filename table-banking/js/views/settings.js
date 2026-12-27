// Group rules. Every member can read them; the group lead can change them.
// Changes apply to new loans only: each loan stores a copy of the terms it was given.
import { auth, db, doc, updateDoc, serverTimestamp } from "../firebase.js";
import { esc, niceError, setBusy, toast } from "../util.js";
import { DEFAULT_SETTINGS, SETTINGS_FIELDS } from "../defaults.js";

export function renderSettings(el, state, ctx) {
  const g = state.group;
  const isLead = state.member?.roles.includes("lead");
  const s = { ...DEFAULT_SETTINGS, ...g.settings };
  const dis = isLead ? "" : "disabled";

  const field = f => {
    if (f.section) return `<div class="col-12 mt-4"><h6 class="text-uppercase text-muted small mb-0">${esc(f.section)}</h6><hr class="mt-1"></div>`;
    const v = s[f.key];
    if (f.type === "checkbox") return `
      <div class="col-md-6"><div class="form-check form-switch mt-4">
        <input class="form-check-input" type="checkbox" name="${f.key}" id="f-${f.key}" ${v ? "checked" : ""} ${dis}>
        <label class="form-check-label" for="f-${f.key}">${esc(f.label)}</label></div></div>`;
    if (f.type === "select") return `
      <div class="col-md-6"><label class="form-label small">${esc(f.label)}</label>
        <select class="form-select" name="${f.key}" ${dis}>${f.options.map(([val, lab]) =>
          `<option value="${esc(val)}" ${v === val ? "selected" : ""}>${esc(lab)}</option>`).join("")}</select></div>`;
    if (f.type === "month") {
      // Two dropdowns instead of <input type="month">, which Firefox and Safari desktop don't support.
      const [vy, vm] = (v || "").split("-");
      const months = ["January", "February", "March", "April", "May", "June", "July", "August",
        "September", "October", "November", "December"];
      const thisYear = new Date().getFullYear();
      const years = [thisYear - 2, thisYear - 1, thisYear, thisYear + 1, thisYear + 2];
      return `
      <div class="col-md-6"><label class="form-label small">${esc(f.label)}</label>
        <div class="d-flex gap-2">
          <select class="form-select" name="${f.key}_m" ${dis}><option value="">Month…</option>
            ${months.map((name, i) => { const mm = String(i + 1).padStart(2, "0");
              return `<option value="${mm}" ${vm === mm ? "selected" : ""}>${name}</option>`; }).join("")}</select>
          <select class="form-select" name="${f.key}_y" ${dis}><option value="">Year…</option>
            ${years.map(y => `<option value="${y}" ${vy === String(y) ? "selected" : ""}>${y}</option>`).join("")}</select>
        </div>
        <div class="form-text">Booster contributions are allowed in the first months counted from here.</div></div>`;
    }
    const pairNote = f.pair ? `<div class="form-text">Participation share = 100 − this (now ${100 - v}%).</div>` : "";
    return `
      <div class="col-md-6"><label class="form-label small">${esc(f.label)}</label>
        <input class="form-control" type="number" name="${f.key}" value="${esc(v)}" min="${f.min}" max="${f.max ?? ""}" step="${f.step}" ${dis}>
        ${pairNote}</div>`;
  };

  el.innerHTML = `
  <div class="mb-3"><h3 class="mb-0">Group rules</h3>
    <div class="text-muted small">${esc(g.name)} · ${isLead ? "You can edit these. Agree changes with the group first." : "Only the group lead can change these."}</div></div>
  <div class="alert alert-info small">Rule changes apply to new loans only. A loan keeps the terms it was approved with.</div>
  <div class="card"><div class="card-body">
    <form id="settings-form" class="row g-3" novalidate>
      ${SETTINGS_FIELDS.map(field).join("")}
      ${isLead ? `<div class="col-12 text-danger small" id="settings-error"></div>
        <div class="col-12"><button class="btn btn-primary" type="submit">Save rules</button>
        <button class="btn btn-outline-secondary ms-2" type="button" id="btn-defaults">Reset to guide defaults</button></div>` : ""}
    </form>
  </div></div>`;

  if (!isLead) return;
  const form = el.querySelector("#settings-form");

  el.querySelector("#btn-defaults").onclick = () => {
    if (!confirm("Fill the form with the guide's default rules? Nothing is saved until you press Save.")) return;
    SETTINGS_FIELDS.filter(f => f.key).forEach(f => {
      const input = form.elements[f.key];
      if (f.type === "checkbox") input.checked = DEFAULT_SETTINGS[f.key];
      else if (f.type === "month") return; // keep the group's own start month
      else input.value = DEFAULT_SETTINGS[f.key];
    });
  };

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const errEl = el.querySelector("#settings-error");
    errEl.textContent = "";
    const next = { ...s };
    for (const f of SETTINGS_FIELDS.filter(x => x.key)) {
      const input = form.elements[f.key];
      if (f.type === "checkbox") next[f.key] = input.checked;
      else if (f.type === "select") next[f.key] = input.value;
      else if (f.type === "month") {
        const m = form.elements[f.key + "_m"].value, y = form.elements[f.key + "_y"].value;
        if ((m && !y) || (!m && y)) { errEl.textContent = "Choose both the month and the year the savings year starts."; return; }
        next[f.key] = m && y ? `${y}-${m}` : "";
      }
      else {
        const n = Number(input.value);
        if (!Number.isFinite(n) || n < f.min || (f.max !== undefined && n > f.max)) {
          errEl.textContent = `${f.label}: enter a number between ${f.min} and ${f.max ?? "any"}.`;
          return;
        }
        next[f.key] = n;
      }
    }
    next.participationDividendWeight = 100 - next.savingsDividendWeight;

    const btn = form.querySelector("button[type=submit]");
    setBusy(btn, true, "Saving…");
    try {
      await updateDoc(doc(db, "groups", g.id), {
        settings: next, updatedAt: serverTimestamp(), updatedBy: auth.currentUser.uid
      });
      toast("Rules saved.");
      ctx.reload();
    } catch (err) {
      errEl.textContent = niceError(err);
      setBusy(btn, false);
    }
  });
}
