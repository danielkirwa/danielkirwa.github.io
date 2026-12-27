// Member dashboard: the member's own money picture. Savings, loans and dividends are
// placeholders (KSh 0) until Phase 2 adds contributions and the ledger.
import { auth, db, doc, updateDoc, collection, getDocs, query, where } from "../firebase.js";
import { esc, kes, niceError, setBusy, toast, statCard, roleBadges, fmtDate, statusBadge } from "../util.js";
import { ENTRY_TYPES, PAY_METHODS, PLATFORM_DEFAULTS } from "../defaults.js";
import { settingsOf, borrowingLimit } from "../loans.js";
import { loadMyLending } from "./loans.js";

// Flat-interest loan maths, matching the guide. Amounts in whole shillings.
export function loanQuote(principal, type, s) {
  const P = Math.round(Number(principal) || 0);
  if (type === "short") {
    const interest = Math.round(P * s.shortTermInterest / 100);
    return { interest, total: P + interest, months: s.shortTermMonths, instalments: [P + interest] };
  }
  const months = s.longTermMonths;
  const interest = Math.round(P * s.longTermInterest / 100);
  const total = P + interest;
  let regular = Math.ceil(total / months);
  let last = total - regular * (months - 1);     // last instalment absorbs rounding
  if (last <= 0) {                                // very small loans: round down instead
    regular = Math.floor(total / months);
    last = total - regular * (months - 1);
  }
  return { interest, total, months, regular, last };
}

export async function renderMember(el, state, ctx) {
  const g = state.group;
  const m = state.member;
  const s = settingsOf(g);
  const P = { ...PLATFORM_DEFAULTS, ...(state.platform || {}) };

  // My payments (only my own entries are readable by me).
  el.innerHTML = `<div class="text-muted">Loading your account…</div>`;
  let entries = [], lending;
  try {
    lending = await loadMyLending(g.id, auth.currentUser.uid);
    const snap = await getDocs(query(collection(db, "groups", g.id, "entries"), where("memberId", "==", auth.currentUser.uid)));
    entries = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.recordedAt?.seconds || 0) - (a.recordedAt?.seconds || 0));
  } catch (err) {
    el.innerHTML = `<div class="alert alert-danger">${esc(niceError(err))}</div>`;
    return;
  }
  const verified = entries.filter(e => e.status === "verified");
  const sum = t => verified.filter(e => e.type === t).reduce((x, e) => x + e.amount, 0);
  const savings = sum("savings"), booster = sum("booster"), finesPaid = sum("fine");
  const waiting = entries.filter(e => e.status === "pending").reduce((x, e) => x + e.amount, 0);

  // Dividends arrive in the next phase.
  const pledged = lending.pledged, loansOwed = lending.owed, dividends = 0;
  const lim = borrowingLimit({ savings, pledged, owed: loansOwed }, s, g.summary, "short");
  const overdueLoans = lending.loans.filter(l => l.status === "active" && l.position.overdue > 0);
  const guarantorAlerts = lending.guarantees.filter(l => l.status === "active" && (l.summary?.daysOverdue || 0) >= s.guarantorAlertDays);
  const guaranteeRequests = lending.guarantees.filter(l => l.status === "pending_guarantor");
  const feeStatus = m.feeStatus || "pending";
  const eligible = lim.eligible;
  const limit = lim.limit;

  el.innerHTML = `
  <div class="mb-3">
    <h3 class="mb-0">Hello, ${esc(m.fullName.split(" ")[0])}</h3>
    <div class="text-muted small">${esc(g.name)} · Member no. ${esc(m.memberNumber)} · ${roleBadges(m.roles)}</div>
  </div>

  <div class="row g-3 mb-4">
    ${statCard("My total savings", kes(savings), waiting ? `+ ${kes(waiting)} waiting for verification` : "verified", true)}
    ${statCard("Borrowing limit", kes(limit), `${s.borrowingMultiplier}× eligible savings`)}
    ${statCard("Loans owed", kes(loansOwed))}
    ${statCard("Dividends earned", kes(dividends))}
  </div>

  ${overdueLoans.map(l => `<div class="alert alert-danger small">Your loan of ${kes(l.amount)} is <strong>${l.position.daysOverdue} days late</strong>
    with ${kes(l.position.overdue)} overdue. A ${s.latePenaltyPercentage}% penalty is added at every meeting until it is paid.
    <a href="#/loans">See my loans</a></div>`).join("")}
  ${guaranteeRequests.length ? `<div class="alert alert-warning small">${guaranteeRequests.length} guarantee request${guaranteeRequests.length > 1 ? "s" : ""} waiting for you.
    <a href="#/loans">Answer now</a></div>` : ""}
  ${guarantorAlerts.map(l => `<div class="alert alert-danger small">A loan you guaranteed (${esc(l.memberName)}) is
    ${l.summary.daysOverdue} days overdue. <a href="#/loans">Details</a></div>`).join("")}

  ${feeStatus !== "paid" ? `<div class="alert alert-warning small">
    <strong>Registration fee pending: ${kes(m.registrationFee ?? P.registrationFee)}.</strong>
    Pay by M-Pesa${P.paybill ? ` to paybill/till <strong>${esc(P.paybill)}</strong>` : " to the office"}, account <strong>${esc(m.memberNumber)}</strong>.
    Your member ID card is issued once the office confirms it.</div>` : `
    <div class="alert alert-success small d-flex justify-content-between align-items-center">
      <span>Registration fee paid. Your member ID card is ready.</span>
      <a class="btn btn-sm btn-success" href="#/card">View my ID card</a></div>`}

  <div class="row g-3">
    <div class="col-lg-6">
      <div class="card h-100"><div class="card-body">
        <h5>My monthly savings commitment</h5>
        <p class="small text-muted">Savings are flexible, but the group plans its lending on what members commit.</p>
        <form id="target-form" class="d-flex gap-2 align-items-end">
          <div class="flex-grow-1"><label class="form-label small">KSh per month</label>
            <input class="form-control" type="number" min="0" step="50" name="target" value="${Number(m.savingsTarget) || 0}"></div>
          <button class="btn btn-primary" type="submit">Save</button>
        </form>
        <hr>
        <div class="small">
          <div class="d-flex justify-content-between"><span>Eligible savings</span><strong>${kes(eligible)}</strong></div>
          <div class="d-flex justify-content-between"><span>Pledged as guarantees</span><strong>${kes(pledged)}</strong></div>
          ${s.boosterEnabled ? `<div class="d-flex justify-content-between"><span>Booster fund</span><strong>${kes(booster)}</strong></div>` : ""}
          <div class="d-flex justify-content-between"><span>Fines paid</span><strong>${kes(finesPaid)}</strong></div>
          <div class="d-flex justify-content-between"><span>Joined</span><strong>${fmtDate(m.joinedAt)}</strong></div>
        </div>
      </div></div>
    </div>

    <div class="col-lg-6">
      <div class="card h-100"><div class="card-body">
        <h5>Loan calculator</h5>
        <p class="small text-muted">Uses your group's current rules. This does not apply for a loan.</p>
        <div class="row g-2 mb-2">
          <div class="col-7"><label class="form-label small">Amount (KSh)</label>
            <input class="form-control" type="number" min="0" step="500" id="calc-amount" value="10000"></div>
          <div class="col-5"><label class="form-label small">Type</label>
            <select class="form-select" id="calc-type">
              <option value="short">Short-term</option><option value="long">Long-term</option></select></div>
        </div>
        <div id="calc-out" class="small"></div>
      </div></div>
    </div>

    <div class="col-12">
      <div class="card"><div class="card-body p-0">
        <div class="px-3 pt-3 d-flex justify-content-between"><h5>My payment log</h5>
          <button class="btn btn-sm btn-outline-secondary" id="btn-print">Print statement</button></div>
        <div class="table-responsive"><table class="table mb-0 small">
          <thead class="table-light"><tr><th>Date</th><th>Type</th><th class="text-end">Amount</th><th>Paid by</th><th>Status</th></tr></thead>
          <tbody>${entries.length ? entries.map(e => `<tr>
            <td>${fmtDate(e.recordedAt)}</td>
            <td>${esc(ENTRY_TYPES[e.type] || e.type)}${e.note ? `<div class="text-muted">${esc(e.note)}</div>` : ""}</td>
            <td class="text-end">${kes(e.amount)}</td>
            <td>${esc(PAY_METHODS[e.method] || e.method)}${e.ref ? `<div class="text-muted">${esc(e.ref)}</div>` : ""}</td>
            <td>${statusBadge(e.status)}${e.rejectReason ? `<div class="text-muted">${esc(e.rejectReason)}</div>` : ""}</td>
          </tr>`).join("") : `<tr><td colspan="5" class="text-center text-muted py-4">No payments yet.</td></tr>`}</tbody>
        </table></div>
      </div></div>
    </div>

    <div class="col-12"><p class="small text-muted mb-0">Coming next: apply for loans and see your queue position,
      guarantee requests, repayment schedules, and dividend and booster payouts.</p></div>
  </div>`;

  el.querySelector("#btn-print").onclick = () => window.print();

  // Save monthly commitment
  el.querySelector("#target-form").addEventListener("submit", async e => {
    e.preventDefault();
    const target = Math.round(Number(new FormData(e.currentTarget).get("target")) || 0);
    if (target < 0) return toast("Enter 0 or more.", "warning");
    const btn = e.currentTarget.querySelector("button");
    setBusy(btn, true, "");
    try {
      await updateDoc(doc(db, "groups", g.id, "members", auth.currentUser.uid), { savingsTarget: target });
      toast("Commitment saved.");
      ctx.reload();
    } catch (err) {
      toast(niceError(err), "danger");
      setBusy(btn, false);
    }
  });

  // Loan calculator
  const amountEl = el.querySelector("#calc-amount");
  const typeEl = el.querySelector("#calc-type");
  const out = el.querySelector("#calc-out");
  const draw = () => {
    const P = Math.round(Number(amountEl.value) || 0);
    const q = loanQuote(P, typeEl.value, s);
    const row = (a, b) => `<div class="d-flex justify-content-between"><span>${a}</span><strong>${b}</strong></div>`;
    out.innerHTML = typeEl.value === "short"
      ? row("Interest", `${kes(q.interest)} (${s.shortTermInterest}% flat)`) +
        row("Repay in one payment", kes(q.total)) +
        row("Due after", `${q.months} month${q.months > 1 ? "s" : ""}`)
      : row("Interest, whole term", `${kes(q.interest)} (${s.longTermInterest}% flat)`) +
        row("Total to repay", kes(q.total)) +
        row(`Monthly, ${q.months - 1} months`, kes(q.regular)) +
        row(`Last month (${q.months})`, kes(q.last));
    if (P > limit) out.innerHTML += `<div class="text-muted mt-2">Above your current limit of ${kes(limit)}.</div>`;
  };
  amountEl.addEventListener("input", draw);
  typeEl.addEventListener("change", draw);
  draw();
}
