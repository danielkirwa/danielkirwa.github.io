// Small shared helpers.

// Escape text before putting it into HTML (stops names like "<script>" from running).
export function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

// Money is stored as whole shillings (integers). Display as "KSh 12,000".
export function kes(amount) {
  return "KSh " + Math.round(Number(amount) || 0).toLocaleString("en-KE");
}

export function normEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function isEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Kenyan phone in 2547XXXXXXXX / 2541XXXXXXXX form (what M-Pesa uses).
export function normPhone(phone) {
  let p = String(phone || "").replace(/[\s\-()+]/g, "");
  if (p.startsWith("0")) p = "254" + p.slice(1);
  if (/^[71]\d{8}$/.test(p)) p = "254" + p;
  return p;
}
export function isPhone(p) {
  return /^254[17]\d{8}$/.test(p);
}

export function memberNumber(groupCode, seq) {
  return `${groupCode}-${String(seq).padStart(3, "0")}`;
}

export function fmtDate(ts) {
  if (!ts) return "";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" });
}

export const ROLE_LABELS = {
  lead: "Group lead",
  committee: "Loan committee",
  treasurer: "Treasurer",
  member: "Member"
};

export function roleBadges(roles = []) {
  const order = ["lead", "treasurer", "committee", "member"];
  const colors = { lead: "success", treasurer: "primary", committee: "warning text-dark", member: "secondary" };
  return order.filter(r => roles.includes(r))
    .map(r => `<span class="badge bg-${colors[r]} role-badge">${ROLE_LABELS[r]}</span>`).join("");
}

export function toast(message, type = "success") {
  const box = document.getElementById("toasts");
  const el = document.createElement("div");
  el.className = `toast align-items-center text-bg-${type} border-0`;
  el.setAttribute("role", "status");
  el.innerHTML = `<div class="d-flex"><div class="toast-body">${esc(message)}</div>
    <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button></div>`;
  box.appendChild(el);
  const t = new bootstrap.Toast(el, { delay: 4000 });
  t.show();
  el.addEventListener("hidden.bs.toast", () => el.remove());
}

// Turn Firebase error codes into plain messages.
export function niceError(err) {
  const code = err?.code || "";
  const map = {
    "auth/invalid-credential": "Wrong email or password.",
    "auth/wrong-password": "Wrong email or password.",
    "auth/user-not-found": "No account with that email.",
    "auth/email-already-in-use": "An account with this email already exists. Sign in instead.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/invalid-email": "That email address is not valid.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
    "auth/network-request-failed": "No internet connection.",
    "permission-denied": "You are not allowed to do that (or the group is full or suspended)."
  };
  return map[code] || err?.message || "Something went wrong.";
}

export function setBusy(button, busy, label) {
  if (!button) return;
  if (busy) {
    button.dataset.label = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span>${label || "Working…"}`;
  } else {
    button.disabled = false;
    button.innerHTML = button.dataset.label || button.innerHTML;
  }
}

export function statCard(label, value, note = "", accent = false) {
  return `<div class="col-6 col-md-3"><div class="card stat-card h-100 ${accent ? "accent" : ""}"><div class="card-body">
    <div class="label">${esc(label)}</div><div class="value">${esc(value)}</div>
    ${note ? `<div class="phase-note">${esc(note)}</div>` : ""}</div></div></div>`;
}

// Office fee for one meeting: percent of everything collected, rounded to the shilling, capped. No minimum.
// Must match officeFeeOk() in firestore.rules.
export function officeFee(total, percent, cap) {
  const raw = Math.round(Number(total || 0) * Number(percent || 0) / 100);
  return Math.min(raw, Number(cap || 0));
}

// Sum verified entries by type.
export function sumEntries(entries) {
  const t = { savings: 0, booster: 0, loan_repayment: 0, fine: 0, total: 0, count: 0 };
  for (const e of entries) {
    if (e.status !== "verified") continue;
    t[e.type] = (t[e.type] || 0) + e.amount;
    t.total += e.amount;
    t.count += 1;
  }
  return t;
}

// Months since the savings year started (1 = first month). Used for the booster window.
export function cycleMonth(cycleStart, dateStr) {
  if (!cycleStart || !dateStr) return 1;
  const [sy, sm] = cycleStart.split("-").map(Number);
  const [y, m] = dateStr.split("-").map(Number);
  return (y - sy) * 12 + (m - sm) + 1;
}

export function statusBadge(status) {
  const c = { pending: "warning text-dark", verified: "success", rejected: "danger", paid: "success",
    unpaid: "secondary", reported: "info text-dark", open: "primary", closed: "secondary", active: "success", inactive: "secondary" };
  return `<span class="badge bg-${c[status] || "secondary"}">${esc(status)}</span>`;
}
