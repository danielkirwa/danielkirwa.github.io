// Member: apply for a loan, answer guarantee requests, follow my loans and pay them off.
import {
  auth, db, doc, collection, getDocs, query, where, addDoc, updateDoc, serverTimestamp
} from "../firebase.js";
import { esc, kes, niceError, setBusy, toast, fmtDate } from "../util.js";
import {
  LOAN_STATUS, OPEN_STATUSES, settingsOf, localDate, loanTerms, schedule, loanPosition,
  borrowingLimit, guaranteeNeeded, guaranteeCapacity, paymentsByLoan, penaltiesByLoan
} from "../loans.js";

const PLEDGED = ["pending_committee", "queued", "payout_pending", "active"];

// Everything about one member's borrowing position. Exported so the dashboard can reuse it.
export async function loadMyLending(gid, uid) {
  const col = name => collection(db, "groups", gid, name);
  const [myLoans, guaranteed, myEntries, myCharges] = await Promise.all([
    getDocs(query(col("loans"), where("memberId", "==", uid))),
    getDocs(query(col("loans"), where("guarantorId", "==", uid))),
    getDocs(query(col("entries"), where("memberId", "==", uid))),
    getDocs(query(col("charges"), where("memberId", "==", uid)))
  ]);
  const loans = myLoans.docs.map(d => ({ id: d.id, ...d.data() }));
  const guarantees = guaranteed.docs.map(d => ({ id: d.id, ...d.data() }));
  const entries = myEntries.docs.map(d => d.data());
  const charges = myCharges.docs.map(d => d.data());
  const paid = paymentsByLoan(entries), pens = penaltiesByLoan(charges);
  const today = localDate();

  for (const l of loans) if (l.status === "active" || l.status === "repaid")
    l.position = loanPosition(l, paid[l.id] || 0, pens[l.id] || 0, today);

  const savings = entries.filter(e => e.status === "verified" && e.type === "savings").reduce((a, e) => a + e.amount, 0);
  const pledged = guarantees.filter(l => PLEDGED.includes(l.status)).reduce((a, l) => a + (l.guaranteeAmount || 0), 0);
  const owed = loans.reduce((a, l) => {
    if (l.status === "active") return a + l.position.outstanding;
    if (OPEN_STATUSES.includes(l.status)) return a + l.amount;
    return a;
  }, 0);
  return { loans, guarantees, entries, savings, pledged, owed };
}

export async function renderLoans(el, state, ctx) {
  const g = state.group;
  const me = auth.currentUser.uid;
  const s = settingsOf(g);
  const summary = g.summary || null;

  el.innerHTML = `<div class="text-muted">Loading your loans…</div>`;
  let mine, members = [];
  try {
    const [data, mSnap] = await Promise.all([
      loadMyLending(g.id, me),
      getDocs(collection(db, "groups", g.id, "members"))
    ]);
    mine = data;
    members = mSnap.docs.map(d => d.data()).filter(m => m.status === "active" && m.uid !== me)
      .sort((a, b) => a.memberNumber.localeCompare(b.memberNumber));
  } catch (err) {
    el.innerHTML = `<div class="alert alert-danger">${esc(niceError(err))}</div>`;
    return;
  }

  const { loans, guarantees, savings, pledged, owed } = mine;
  const requests = guarantees.filter(l => l.status === "pending_guarantor");
  const alerts = guarantees.filter(l => l.status === "active" && (l.summary?.daysOverdue || 0) >= s.guarantorAlertDays);
  const capacity = guaranteeCapacity({ savings, pledged, owed }, s);
  const order = l => ({ active: 0, payout_pending: 1, queued: 2, pending_committee: 3, pending_guarantor: 4 }[l.status] ?? 9);
  loans.sort((a, b) => order(a) - order(b) || (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  const queuePos = id => { const i = (summary?.queue || []).indexOf(id); return i >= 0 ? i + 1 : null; };
  const lim0 = borrowingLimit({ savings, pledged, owed }, s, summary, "short");

  el.innerHTML = `
  <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
    <div><h3 class="mb-0">My loans</h3><div class="text-muted small">${esc(g.name)}</div></div>
  </div>

  ${alerts.map(l => `<div class="alert alert-danger small"><strong>Loan you guaranteed is overdue.</strong>
    ${esc(l.memberName)}'s loan is ${l.summary.daysOverdue} days late with ${kes(l.summary.overdue)} overdue.
    Your pledge of ${kes(l.guaranteeAmount)} covers it if it is not repaid. Please talk to ${esc(l.memberName.split(" ")[0])}.</div>`).join("")}

  ${requests.length ? `<div class="card mb-3 border-warning"><div class="card-body">
    <h5>Guarantee requests</h5>
    <p class="small text-muted">If the borrower does not repay, the group recovers the guaranteed amount from your savings.
      You can still guarantee up to <strong>${kes(capacity)}</strong>.</p>
    ${requests.map(l => `
      <div class="border rounded p-2 mb-2 small">
        <strong>${esc(l.memberName)}</strong> asks you to guarantee <strong>${kes(l.guaranteeAmount)}</strong>
        of a ${l.type === "short" ? "short-term" : "long-term"} loan of ${kes(l.amount)}${l.purpose ? ` for "${esc(l.purpose)}"` : ""}.
        <div class="mt-2 d-flex gap-2">
          <button class="btn btn-sm btn-success" data-accept="${esc(l.id)}" ${l.guaranteeAmount > capacity ? "disabled" : ""}>Accept</button>
          <button class="btn btn-sm btn-outline-danger" data-decline="${esc(l.id)}">Decline</button>
          ${l.guaranteeAmount > capacity ? `<span class="text-danger align-self-center">More than you can guarantee now.</span>` : ""}
        </div>
      </div>`).join("")}
  </div></div>` : ""}

  <div class="row g-3 mb-3">
    <div class="col-lg-5">
      <div class="card h-100"><div class="card-body">
        <h5>Apply for a loan</h5>
        <div class="small mb-3">
          <div class="d-flex justify-content-between"><span>My savings</span><strong>${kes(savings)}</strong></div>
          <div class="d-flex justify-content-between"><span>Held for loans I guarantee</span><strong>${kes(pledged)}</strong></div>
          <div class="d-flex justify-content-between"><span>Loans I owe or have applied for</span><strong>${kes(owed)}</strong></div>
          <div class="d-flex justify-content-between"><span>I can borrow up to</span><strong id="lim">${kes(lim0.limit)}</strong></div>
          <div class="text-muted" id="lim-why"></div>
        </div>
        <form id="apply-form" class="row g-2" novalidate>
          <div class="col-6"><label class="form-label small">Type</label>
            <select class="form-select" name="type">
              <option value="short">Short-term (${s.shortTermInterest}%, ${s.shortTermMonths} mo)</option>
              <option value="long">Long-term (${s.longTermInterest}%, ${s.longTermMonths} mo)</option></select></div>
          <div class="col-6"><label class="form-label small">Amount (KSh)</label>
            <input class="form-control" type="number" name="amount" min="100" step="100"></div>
          <div class="col-12"><label class="form-label small">What is it for?</label>
            <input class="form-control" name="purpose" maxlength="120" placeholder="e.g. restock the shop"></div>
          <div class="col-12"><label class="form-label small">Guarantor</label>
            <select class="form-select" name="guarantorId"><option value="">Choose a member…</option>
              ${members.map(m => `<option value="${esc(m.uid)}">${esc(m.memberNumber)} · ${esc(m.fullName)}</option>`).join("")}</select></div>
          <div class="col-12 small" id="apply-preview"></div>
          <div class="col-12 text-danger small" id="apply-error"></div>
          <div class="col-12"><button class="btn btn-primary w-100" type="submit">Send application</button></div>
        </form>
        ${!summary ? `<p class="small text-muted mt-2 mb-0">Group-wide limits apply once the next meeting is closed.</p>` : ""}
      </div></div>
    </div>

    <div class="col-lg-7">
      ${loans.length ? loans.map(l => loanCard(l, queuePos(l.id), s)).join("") :
        `<div class="card"><div class="card-body text-muted">You have no loans yet.</div></div>`}
    </div>
  </div>`;

  // ---- live preview of the application ----
  const form = el.querySelector("#apply-form");
  const preview = () => {
    const f = new FormData(form);
    const type = f.get("type"), amount = Math.round(Number(f.get("amount")) || 0);
    const lim = borrowingLimit({ savings, pledged, owed }, s, summary, type);
    el.querySelector("#lim").textContent = kes(lim.limit);
    el.querySelector("#lim-why").textContent = lim.reasons.slice(1).length ? "Limited by the " + lim.reasons.slice(1).join(" and ") : "";
    if (!amount) { el.querySelector("#apply-preview").innerHTML = ""; return; }
    const t = loanTerms(amount, type, s);
    const gNeed = guaranteeNeeded(amount, lim.eligible);
    el.querySelector("#apply-preview").innerHTML = `
      <div class="border rounded p-2 bg-light">
        Interest ${kes(t.interest)} · total to repay <strong>${kes(t.totalDue)}</strong>
        ${type === "long" ? ` · about ${kes(Math.ceil(t.totalDue / t.months))} a month for ${t.months} months` : ` · in one payment after ${t.months} month`}<br>
        Guarantor must cover <strong>${kes(gNeed)}</strong> (the part above your own savings).
      </div>`;
  };
  form.addEventListener("input", preview);
  preview();

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const errEl = el.querySelector("#apply-error");
    errEl.textContent = "";
    const f = new FormData(form);
    const type = String(f.get("type"));
    const amount = Math.round(Number(f.get("amount")) || 0);
    const guarantor = members.find(m => m.uid === f.get("guarantorId"));
    const lim = borrowingLimit({ savings, pledged, owed }, s, summary, type);

    if (amount < 100) return (errEl.textContent = "Enter an amount of at least KSh 100.");
    if (amount > lim.limit) return (errEl.textContent = `That is above what you can borrow now (${kes(lim.limit)}).`);
    if (!guarantor) return (errEl.textContent = "Choose a guarantor.");

    const btn = form.querySelector("button[type=submit]");
    setBusy(btn, true, "Sending…");
    try {
      await addDoc(collection(db, "groups", g.id, "loans"), {
        memberId: me, memberName: state.member.fullName, memberNumber: state.member.memberNumber,
        ...loanTerms(amount, type, s),
        purpose: String(f.get("purpose") || "").trim(),
        guarantorId: guarantor.uid, guarantorName: guarantor.fullName,
        guaranteeAmount: guaranteeNeeded(amount, lim.eligible),
        status: "pending_guarantor", approvals: [], approvalNames: [],
        createdAt: serverTimestamp()
      });
      toast(`Application sent. ${guarantor.fullName} needs to accept the guarantee.`);
      ctx.reload();
    } catch (err) {
      errEl.textContent = niceError(err);
      setBusy(btn, false);
    }
  });

  // ---- guarantor answers ----
  const answer = async (b, id, status) => {
    setBusy(b, true, "");
    try {
      await updateDoc(doc(db, "groups", g.id, "loans", id), { status, guarantorRespondedAt: serverTimestamp() });
      toast(status === "pending_committee" ? "Guarantee accepted. The loan goes to the committee." : "Guarantee declined.");
      ctx.reload();
    } catch (err) {
      toast(niceError(err), "danger");
      setBusy(b, false);
    }
  };
  el.querySelectorAll("[data-accept]").forEach(b => b.onclick = () => {
    const l = requests.find(x => x.id === b.dataset.accept);
    if (confirm(`Guarantee ${kes(l.guaranteeAmount)} for ${l.memberName}? This part of your savings is held until the loan is repaid.`))
      answer(b, l.id, "pending_committee");
  });
  el.querySelectorAll("[data-decline]").forEach(b => b.onclick = () => {
    if (confirm("Decline this guarantee request?")) answer(b, b.dataset.decline, "guarantor_declined");
  });

  // ---- borrower cancels ----
  el.querySelectorAll("[data-cancel-loan]").forEach(b => b.onclick = async () => {
    if (!confirm("Cancel this loan application?")) return;
    setBusy(b, true, "");
    try {
      await updateDoc(doc(db, "groups", g.id, "loans", b.dataset.cancelLoan), { status: "cancelled", cancelledAt: serverTimestamp() });
      toast("Application cancelled.");
      ctx.reload();
    } catch (err) {
      toast(niceError(err), "danger");
      setBusy(b, false);
    }
  });
}

function loanCard(l, pos, s) {
  const p = l.position;
  const head = `
    <div class="d-flex justify-content-between align-items-start">
      <div><strong>${l.type === "short" ? "Short-term" : "Long-term"} loan · ${kes(l.amount)}</strong>
        <div class="small text-muted">${l.purpose ? esc(l.purpose) + " · " : ""}applied ${fmtDate(l.createdAt)} · guarantor ${esc(l.guarantorName)}</div></div>
      <span class="badge bg-${l.status === "active" ? "success" : l.status === "repaid" ? "secondary" : ["declined", "guarantor_declined", "cancelled"].includes(l.status) ? "danger" : "warning text-dark"}">${esc(LOAN_STATUS[l.status] || l.status)}</span>
    </div>`;

  let body = "";
  if (["pending_guarantor", "pending_committee", "queued"].includes(l.status)) {
    body = `<div class="small mt-2">
      ${l.status === "pending_committee" ? `Committee approvals: ${l.approvals.length} of ${s.committeeApprovalsNeeded}.` : ""}
      ${l.status === "queued" ? `Approved. ${pos ? `Position in the queue: <strong>${pos}</strong>.` : "Waiting in the queue for cash."}` : ""}
      Total to repay ${kes(l.totalDue)}.
      <button class="btn btn-sm btn-link text-danger p-0 ms-2" data-cancel-loan="${esc(l.id)}">Cancel</button></div>`;
  }
  if (l.status === "declined") body = `<div class="small mt-2 text-danger">Reason: ${esc(l.declineReason || "")}</div>`;
  if (l.status === "payout_pending") body = `<div class="small mt-2">Payout of ${kes(l.payout?.amount)} is being confirmed by a second official.</div>`;

  if (p) {
    const sched = schedule(l);
    let cum = 0;
    body = `
      <div class="row small mt-2 g-2">
        <div class="col-6 col-md-3"><div class="text-muted">Still to pay</div><strong>${kes(p.outstanding)}</strong></div>
        <div class="col-6 col-md-3"><div class="text-muted">Paid</div><strong>${kes(p.paid)}</strong></div>
        <div class="col-6 col-md-3"><div class="text-muted">Overdue</div><strong class="${p.overdue ? "text-danger" : ""}">${kes(p.overdue)}</strong></div>
        <div class="col-6 col-md-3"><div class="text-muted">Late penalties</div><strong>${kes(p.penalties)}</strong></div>
      </div>
      ${l.status === "active" ? `
        <div class="alert alert-light border small mt-2 mb-2">
          ${p.next ? `Next payment: <strong>${kes(p.next.amount)}</strong> due ${esc(p.next.due)}${p.overdue ? ` <span class="text-danger">(${p.daysOverdue} days late)</span>` : ""}.<br>` : ""}
          <strong>Clear the whole loan now: ${kes(p.payoff)}</strong>. Pay it at a meeting and the loan closes.
          Interest is charged in full; clearing early does not reduce it.
        </div>` : `<div class="small text-success mt-2">Fully repaid.</div>`}
      <details class="small"><summary>Repayment schedule (${sched.length} payment${sched.length > 1 ? "s" : ""})</summary>
        <table class="table table-sm mt-2 mb-0"><thead><tr><th>#</th><th>Due</th><th class="text-end">Amount</th><th></th></tr></thead><tbody>
        ${sched.map(i => { cum += i.amount; const done = Math.min(p.paid, l.totalDue) >= cum;
          return `<tr><td>${i.no}</td><td>${esc(i.due)}</td><td class="text-end">${kes(i.amount)}</td>
            <td>${done ? '<span class="text-success">paid</span>' : (i.due < localDate() ? '<span class="text-danger">late</span>' : "")}</td></tr>`; }).join("")}
        </tbody></table></details>`;
  }
  return `<div class="card mb-2"><div class="card-body">${head}${body}</div></div>`;
}
