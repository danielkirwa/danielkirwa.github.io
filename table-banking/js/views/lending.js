// Officials: the group's loan pipeline. Committee approves, the queue pays first-come-first-served,
// two different officials release each payout (part payouts allowed if the borrower agrees).
import {
  auth, db, doc, collection, getDocs, updateDoc, writeBatch, serverTimestamp, deleteField
} from "../firebase.js";
import { esc, kes, niceError, setBusy, toast, statCard, fmtDate } from "../util.js";
import { PAY_METHODS } from "../defaults.js";
import {
  LOAN_STATUS, settingsOf, localDate, loanPosition, groupFinance, paymentsByLoan, penaltiesByLoan,
  queueOrder, buildSummary, retermed, splitGuarantee
} from "../loans.js";

export async function loadGroupMoney(gid) {
  const col = name => collection(db, "groups", gid, name);
  const [l, e, m, c] = await Promise.all([getDocs(col("loans")), getDocs(col("entries")), getDocs(col("meetings")), getDocs(col("charges"))]);
  return {
    loans: l.docs.map(d => ({ id: d.id, ...d.data() })),
    entries: e.docs.map(d => ({ id: d.id, ...d.data() })),
    meetings: m.docs.map(d => ({ id: d.id, ...d.data() })),
    charges: c.docs.map(d => ({ id: d.id, ...d.data() }))
  };
}

export async function renderLending(el, state, ctx) {
  const g = state.group;
  const me = auth.currentUser.uid;
  const roles = state.member.roles;
  const isCommittee = roles.includes("committee");
  const canStartPayout = roles.includes("treasurer") || roles.includes("lead");
  const s = settingsOf(g);
  const today = localDate();

  el.innerHTML = `<div class="text-muted">Loading loans…</div>`;
  let data;
  try { data = await loadGroupMoney(g.id); }
  catch (err) { el.innerHTML = `<div class="alert alert-danger">${esc(niceError(err))}</div>`; return; }

  const { loans, entries, charges } = data;
  const fin = groupFinance(data, s, today);
  const paid = paymentsByLoan(entries), pens = penaltiesByLoan(charges);
  const committee = loans.filter(l => l.status === "pending_committee");
  const waitingGuarantor = loans.filter(l => l.status === "pending_guarantor");
  const queue = queueOrder(loans);
  const active = loans.filter(l => l.status === "active")
    .map(l => ({ ...l, p: loanPosition(l, paid[l.id] || 0, pens[l.id] || 0, today) }))
    .sort((a, b) => b.p.overdue - a.p.overdue);
  const history = loans.filter(l => ["repaid", "declined", "guarantor_declined", "cancelled"].includes(l.status));
  const firstQueued = queue.find(l => l.status === "queued");
  const busyPayout = queue.some(l => l.status === "payout_pending");

  el.innerHTML = `
  <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
    <div><h3 class="mb-0">Lending</h3><div class="text-muted small">${esc(g.name)} · loans are paid in the order they were approved</div></div>
    <button class="btn btn-outline-secondary btn-sm" id="btn-refresh">Update members' limits</button>
  </div>

  <div class="row g-3 mb-2">
    ${statCard("Cash in the group", kes(fin.cash), "collected − paid out − office fees", true)}
    ${statCard("Can pay out now", kes(fin.payable), `room to lend ${kes(fin.lendRoom)}`)}
    ${statCard("Loan book", kes(fin.loanBook), `long-term ${kes(fin.longBook)}`)}
    ${statCard("Overdue", kes(fin.overdueTotal), `${fin.overdueCount} loan${fin.overdueCount === 1 ? "" : "s"}`)}
  </div>
  <p class="small text-muted mb-4">Lendable = ${s.lendingPercentage}% of savings and booster (${kes(fin.pool)}) = ${kes(fin.lendable)} ·
    largest single loan ${kes(fin.maxSingle)} (${s.maxSingleLoanPercentage}%) · long-term room ${kes(fin.longRoom)} (${s.longTermPoolCapPercentage}% cap) ·
    interest collected ${kes(fin.interestCollected)} · penalties collected ${kes(fin.penaltiesCollected)}. Change these limits in Rules.</p>

  <div class="card mb-3"><div class="card-body">
    <h5>Waiting for the committee <span class="badge bg-secondary">${committee.length}</span></h5>
    ${committee.length ? committee.map(l => {
      const mine = l.memberId === me, voted = l.approvals.includes(me);
      return `<div class="border rounded p-2 mb-2 small">
        <strong>${esc(l.memberNumber)} · ${esc(l.memberName)}</strong>: ${l.type === "short" ? "short-term" : "long-term"} ${kes(l.amount)}
        (repay ${kes(l.totalDue)})${l.purpose ? ` for "${esc(l.purpose)}"` : ""}<br>
        Guarantor ${esc(l.guarantorName)} covers ${kes(l.guaranteeAmount)} · approvals ${l.approvals.length}/${s.committeeApprovalsNeeded}
        ${l.approvalNames?.length ? `(${l.approvalNames.map(esc).join(", ")})` : ""}
        ${isCommittee && !mine && !voted ? `<div class="mt-2 d-flex gap-2">
          <button class="btn btn-sm btn-success" data-approve="${esc(l.id)}">Approve</button>
          <button class="btn btn-sm btn-outline-danger" data-decline="${esc(l.id)}">Decline</button></div>` : ""}
        ${mine ? `<div class="text-muted mt-1">Your own loan: other committee members decide.</div>` : ""}
        ${voted ? `<div class="text-success mt-1">You approved this.</div>` : ""}
      </div>`; }).join("") : `<p class="small text-muted mb-0">Nothing to decide.</p>`}
    ${waitingGuarantor.length ? `<p class="small text-muted mb-0 mt-2">${waitingGuarantor.length} more waiting for their guarantor to accept.</p>` : ""}
  </div></div>

  <div class="card mb-3"><div class="card-body">
    <h5>Queue <span class="badge bg-secondary">${queue.length}</span></h5>
    ${queue.length ? `<ol class="small ps-3 mb-0">${queue.map(l => `
      <li class="mb-2">
        <strong>${esc(l.memberName)}</strong> · ${l.type === "short" ? "short" : "long"} ${kes(l.amount)} · approved ${fmtDate(l.queuedAt)}
        ${l.splitFrom ? `<span class="badge bg-light text-dark border">rest of a part payout</span>` : ""}
        ${l.status === "payout_pending" ? payoutPendingBlock(l, me) : ""}
        ${l === firstQueued && !busyPayout && canStartPayout && l.memberId !== me ? payoutForm(l, fin) : ""}
        ${l === firstQueued && l.memberId === me ? `<div class="text-muted">This is your own loan: another official pays it out.</div>` : ""}
      </li>`).join("")}</ol>` : `<p class="small text-muted mb-0">The queue is empty.</p>`}
  </div></div>

  <div class="card mb-3"><div class="card-body p-0">
    <div class="px-3 pt-3"><h5>Active loans <span class="badge bg-secondary">${active.length}</span></h5></div>
    <div class="table-responsive"><table class="table table-sm mb-0 small">
      <thead class="table-light"><tr><th>Borrower</th><th>Loan</th><th>Paid out</th><th class="text-end">Paid</th><th class="text-end">Still to pay</th><th class="text-end">Overdue</th><th>Next due</th></tr></thead>
      <tbody>${active.length ? active.map(l => `<tr class="${l.p.overdue ? "table-danger" : ""}">
        <td>${esc(l.memberNumber)} · ${esc(l.memberName)}<div class="text-muted">guarantor ${esc(l.guarantorName)}</div></td>
        <td>${l.type === "short" ? "Short" : "Long"} ${kes(l.amount)}<div class="text-muted">repay ${kes(l.totalDue)}</div></td>
        <td>${esc(l.disbursedDate)}</td>
        <td class="text-end">${kes(l.p.paid)}</td>
        <td class="text-end">${kes(l.p.outstanding)}${l.p.penalties ? `<div class="text-muted">incl. penalties ${kes(l.p.penalties)}</div>` : ""}</td>
        <td class="text-end">${l.p.overdue ? `${kes(l.p.overdue)}<div>${l.p.daysOverdue} days</div>` : "–"}</td>
        <td>${l.p.next ? `${esc(l.p.next.due)}<div class="text-muted">${kes(l.p.next.amount)}</div>` : "–"}</td>
      </tr>`).join("") : `<tr><td colspan="7" class="text-center text-muted py-3">No active loans.</td></tr>`}</tbody>
    </table></div>
  </div></div>

  ${history.length ? `<details class="small"><summary>Past loans and applications (${history.length})</summary>
    <ul class="mt-2">${history.map(l => `<li>${esc(l.memberName)} · ${kes(l.amount)} · ${esc(LOAN_STATUS[l.status])}
      ${l.declineReason ? ` – ${esc(l.declineReason)}` : ""}</li>`).join("")}</ul></details>` : ""}`;

  const refreshSummary = async () => {
    const fresh = await loadGroupMoney(g.id);
    const f2 = groupFinance(fresh, s, localDate());
    await updateDoc(doc(db, "groups", g.id), { summary: { ...buildSummary(f2, fresh.loans), updatedAt: serverTimestamp() } });
  };
  el.querySelector("#btn-refresh").onclick = async e => {
    setBusy(e.currentTarget, true, "Updating…");
    try { await refreshSummary(); toast("Members' limits and queue positions updated."); ctx.reload(); }
    catch (err) { toast(niceError(err), "danger"); setBusy(e.currentTarget, false); }
  };

  // ---- committee: approve / decline ----
  el.querySelectorAll("[data-approve]").forEach(b => b.onclick = async () => {
    const l = committee.find(x => x.id === b.dataset.approve);
    const approvals = [...l.approvals, me];
    const enough = approvals.length >= s.committeeApprovalsNeeded;
    if (!confirm(`Approve ${l.memberName}'s loan of ${kes(l.amount)}?${enough ? "\n\nThis is the last approval: the loan joins the queue." : ""}`)) return;
    setBusy(b, true, "");
    try {
      const upd = { approvals, approvalNames: [...(l.approvalNames || []), state.member.fullName] };
      if (enough) { upd.status = "queued"; upd.queuedAt = serverTimestamp(); }
      await updateDoc(doc(db, "groups", g.id, "loans", l.id), upd);
      if (enough) await refreshSummary();
      toast(enough ? "Approved: the loan is in the queue." : "Approval recorded.");
      ctx.reload();
    } catch (err) { toast(niceError(err), "danger"); setBusy(b, false); }
  });
  el.querySelectorAll("[data-decline]").forEach(b => b.onclick = async () => {
    const reason = prompt("Why is the committee declining this loan? The member will see this.");
    if (reason === null) return;
    if (reason.trim().length < 3) return toast("Give a short reason.", "warning");
    setBusy(b, true, "");
    try {
      await updateDoc(doc(db, "groups", g.id, "loans", b.dataset.decline), {
        status: "declined", declineReason: reason.trim().slice(0, 200), declinedBy: me, declinedAt: serverTimestamp()
      });
      toast("Loan declined.");
      ctx.reload();
    } catch (err) { toast(niceError(err), "danger"); setBusy(b, false); }
  });

  // ---- start payout (first in queue) ----
  const pf = el.querySelector("#payout-form");
  if (pf) {
    const amt = pf.querySelector("[name=amount]"), agreeRow = pf.querySelector("#part-row");
    const showPart = () => agreeRow.classList.toggle("d-none", Math.round(Number(amt.value)) >= firstQueued.amount);
    amt.addEventListener("input", showPart); showPart();
    pf.addEventListener("submit", async e => {
      e.preventDefault();
      const f = new FormData(pf);
      const amount = Math.round(Number(f.get("amount")));
      const method = String(f.get("method")), ref = String(f.get("ref") || "").trim().toUpperCase();
      if (!(amount > 0) || amount > firstQueued.amount) return toast(`Enter an amount between 1 and ${kes(firstQueued.amount)}.`, "warning");
      if (amount > fin.payable && !confirm(`That is more than the app thinks the group can pay out now (${kes(fin.payable)}). Continue anyway?`)) return;
      if (amount < firstQueued.amount && !f.get("agreed")) return toast("Tick that the borrower agreed to a part payout.", "warning");
      if (method !== "cash" && ref.length < 6) return toast("Enter the M-Pesa or bank reference.", "warning");
      const btn = pf.querySelector("button");
      setBusy(btn, true, "Saving…");
      try {
        await updateDoc(doc(db, "groups", g.id, "loans", firstQueued.id), {
          status: "payout_pending",
          payout: { amount, method, ref, by: me, byName: state.member.fullName, at: serverTimestamp(), part: amount < firstQueued.amount }
        });
        toast("Payout recorded. A second official must confirm it.");
        ctx.reload();
      } catch (err) { toast(niceError(err), "danger"); setBusy(btn, false); }
    });
  }

  // ---- second official confirms / rejects payout ----
  el.querySelectorAll("[data-confirm-payout]").forEach(b => b.onclick = async () => {
    const l = queue.find(x => x.id === b.dataset.confirmPayout);
    const P = l.payout.amount, part = P < l.amount;
    if (!confirm(`Confirm that ${kes(P)} was paid to ${l.memberName}${l.payout.ref ? ` (ref ${l.payout.ref})` : ""}?` +
      (part ? `\n\nThis is a part payout. The remaining ${kes(l.amount - P)} stays first in the queue.` : ""))) return;
    setBusy(b, true, "");
    try {
      const batch = writeBatch(db);
      const ref = doc(db, "groups", g.id, "loans", l.id);
      const t = retermed(l, P);
      const [g1, g2] = part ? splitGuarantee(l.guaranteeAmount, P, l.amount) : [l.guaranteeAmount, 0];
      batch.update(ref, {
        status: "active", ...t, guaranteeAmount: g1,
        disbursedDate: localDate(), disbursedAt: serverTimestamp(),
        payoutConfirmedBy: me, payoutConfirmedByName: state.member.fullName
      });
      if (part) {
        const rest = retermed(l, l.amount - P);
        batch.set(doc(collection(db, "groups", g.id, "loans")), {
          memberId: l.memberId, memberName: l.memberName, memberNumber: l.memberNumber,
          type: l.type, interestRate: l.interestRate, months: l.months, ...rest,
          purpose: l.purpose || "", guarantorId: l.guarantorId, guarantorName: l.guarantorName, guaranteeAmount: g2,
          status: "queued", approvals: l.approvals, approvalNames: l.approvalNames || [],
          queuedAt: l.queuedAt, splitFrom: l.id, createdAt: serverTimestamp()
        });
      }
      await batch.commit();
      await refreshSummary();
      toast(part ? `Part payout confirmed. ${kes(l.amount - P)} stays first in the queue.` : "Payout confirmed. The loan is active.");
      ctx.reload();
    } catch (err) { toast(niceError(err), "danger"); setBusy(b, false); }
  });
  el.querySelectorAll("[data-reject-payout]").forEach(b => b.onclick = async () => {
    const reason = prompt("Why are you rejecting this payout? (e.g. money not sent, wrong amount)");
    if (reason === null) return;
    setBusy(b, true, "");
    try {
      await updateDoc(doc(db, "groups", g.id, "loans", b.dataset.rejectPayout), {
        status: "queued", payout: deleteField(), payoutRejectedReason: reason.trim().slice(0, 200) || "Rejected"
      });
      toast("Payout rejected. The loan keeps its place in the queue.");
      ctx.reload();
    } catch (err) { toast(niceError(err), "danger"); setBusy(b, false); }
  });
}

function payoutForm(l, fin) {
  const suggested = Math.min(l.amount, Math.max(0, fin.payable)) || l.amount;
  return `
  <form id="payout-form" class="border rounded p-2 mt-2 bg-light" novalidate>
    <div class="fw-semibold mb-1">Pay out this loan (first in the queue)</div>
    ${l.payoutRejectedReason ? `<div class="text-danger mb-1">Last payout was rejected: ${esc(l.payoutRejectedReason)}</div>` : ""}
    <div class="row g-2">
      <div class="col-sm-4"><label class="form-label small">Amount paid (KSh)</label>
        <input class="form-control form-control-sm" type="number" name="amount" min="1" max="${l.amount}" value="${suggested}"></div>
      <div class="col-sm-3"><label class="form-label small">Paid by</label>
        <select class="form-select form-select-sm" name="method">${Object.entries(PAY_METHODS).map(([k, v]) => `<option value="${k}" ${k === "mpesa" ? "selected" : ""}>${v}</option>`).join("")}</select></div>
      <div class="col-sm-5"><label class="form-label small">M-Pesa / bank ref</label>
        <input class="form-control form-control-sm text-uppercase" name="ref" maxlength="20"></div>
      <div class="col-12 d-none" id="part-row"><div class="form-check">
        <input class="form-check-input" type="checkbox" name="agreed" id="agreed">
        <label class="form-check-label" for="agreed">The borrower agreed to take part now. The rest stays first in the queue.</label></div></div>
      <div class="col-12"><button class="btn btn-sm btn-primary" type="submit">Record payout</button>
        <span class="text-muted ms-2">A second official confirms it.</span></div>
    </div>
  </form>`;
}

function payoutPendingBlock(l, me) {
  const canConfirm = l.payout.by !== me && l.memberId !== me;
  return `<div class="border rounded p-2 mt-1 bg-light">
    ${esc(l.payout.byName)} recorded a payout of <strong>${kes(l.payout.amount)}</strong>
    by ${esc(PAY_METHODS[l.payout.method] || l.payout.method)}${l.payout.ref ? ` (${esc(l.payout.ref)})` : ""}
    ${l.payout.amount < l.amount ? ` · part payout, ${kes(l.amount - l.payout.amount)} will stay in the queue` : ""}.
    ${canConfirm ? `<div class="mt-1 d-flex gap-2">
      <button class="btn btn-sm btn-success" data-confirm-payout="${esc(l.id)}">Confirm payout</button>
      <button class="btn btn-sm btn-outline-danger" data-reject-payout="${esc(l.id)}">Reject</button></div>`
      : `<div class="text-muted">Waiting for a second official to confirm.</div>`}
  </div>`;
}
