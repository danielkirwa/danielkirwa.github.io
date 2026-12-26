// One meeting: record payments, verify them (a second official), close the meeting,
// and pay the office fee (1% of everything collected, capped).
import {
  auth, db, doc, getDoc, collection, getDocs, query, where, addDoc, updateDoc, writeBatch, serverTimestamp
} from "../firebase.js";
import {
  esc, kes, niceError, setBusy, toast, statusBadge, sumEntries, officeFee, cycleMonth
} from "../util.js";
import { ENTRY_TYPES, PAY_METHODS, PLATFORM_DEFAULTS } from "../defaults.js";

export async function renderMeeting(el, state, ctx, meetingId) {
  const g = state.group;
  const me = auth.currentUser.uid;
  const roles = state.member.roles;
  const isLead = roles.includes("lead");
  const canRecord = roles.some(r => r === "lead" || r === "treasurer");
  const canVerify = roles.some(r => r === "treasurer" || r === "committee");
  const canPayFee = isLead || roles.includes("treasurer");
  const s = g.settings;
  const P = { ...PLATFORM_DEFAULTS, ...(state.platform || {}) };

  el.innerHTML = `<div class="text-muted">Loading meeting…</div>`;
  let meeting, entries = [], members = [];
  try {
    const [mSnap, eSnap, memSnap] = await Promise.all([
      getDoc(doc(db, "groups", g.id, "meetings", meetingId)),
      getDocs(query(collection(db, "groups", g.id, "entries"), where("meetingId", "==", meetingId))),
      getDocs(collection(db, "groups", g.id, "members"))
    ]);
    if (!mSnap.exists()) { el.innerHTML = `<div class="alert alert-warning">Meeting not found.</div>`; return; }
    meeting = { id: mSnap.id, ...mSnap.data() };
    entries = eSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.recordedAt?.seconds || 0) - (b.recordedAt?.seconds || 0));
    members = memSnap.docs.map(d => d.data()).filter(m => m.status === "active")
      .sort((a, b) => a.memberNumber.localeCompare(b.memberNumber));
  } catch (err) {
    el.innerHTML = `<div class="alert alert-danger">${esc(niceError(err))}</div>`;
    return;
  }

  const isOpen = meeting.status === "open";
  const totals = isOpen ? sumEntries(entries) : meeting.totals;
  const pending = entries.filter(e => e.status === "pending");
  const feePreview = officeFee(totals.total, P.officeFeePercent, P.officeFeeCap);
  const month = cycleMonth(s.cycleStart, meeting.date);
  const boosterOpen = s.boosterEnabled && month >= 1 && month <= s.boosterContributionMonths;

  const typeOptions = Object.entries(ENTRY_TYPES)
    .filter(([k]) => k !== "loan_repayment")                 // recorded from the Loans screen (next phase)
    .filter(([k]) => k !== "booster" || boosterOpen)
    .map(([k, v]) => `<option value="${k}">${v}</option>`).join("");

  el.innerHTML = `
  <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
    <div><h3 class="mb-0">Meeting ${esc(meeting.date)} ${statusBadge(meeting.status)}</h3>
      <div class="text-muted small">${esc(g.name)}${meeting.note ? " · " + esc(meeting.note) : ""}
        ${s.cycleStart ? ` · month ${month} of the savings year` : ""}</div></div>
    <a class="btn btn-outline-secondary btn-sm" href="#/meetings">All meetings</a>
  </div>

  <div class="row g-3 mb-3">
    <div class="col-lg-8">
      ${isOpen && canRecord ? `
      <div class="card mb-3"><div class="card-body">
        <h5>Record a payment</h5>
        <form id="entry-form" class="row g-2" novalidate>
          <div class="col-md-6"><label class="form-label small">Member</label>
            <select class="form-select" name="memberId" required><option value="">Choose…</option>
              ${members.map(m => `<option value="${esc(m.uid)}">${esc(m.memberNumber)} · ${esc(m.fullName)}</option>`).join("")}</select></div>
          <div class="col-md-3"><label class="form-label small">Type</label>
            <select class="form-select" name="type">${typeOptions}</select></div>
          <div class="col-md-3"><label class="form-label small">Amount (KSh)</label>
            <input class="form-control" type="number" name="amount" min="1" step="1" required></div>
          <div class="col-md-3"><label class="form-label small">Paid by</label>
            <select class="form-select" name="method">${Object.entries(PAY_METHODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
          <div class="col-md-4"><label class="form-label small">M-Pesa / bank ref</label>
            <input class="form-control text-uppercase" name="ref" maxlength="20" placeholder="Needed for M-Pesa and bank"></div>
          <div class="col-md-5"><label class="form-label small">Note</label>
            <input class="form-control" name="note" maxlength="120" placeholder="e.g. fine for lateness"></div>
          <div class="col-12 text-danger small" id="entry-error"></div>
          <div class="col-12"><button class="btn btn-primary" type="submit">Record</button>
            <span class="small text-muted ms-2">Another official (treasurer or committee) must verify it.</span></div>
        </form>
        ${!boosterOpen && s.boosterEnabled ? `<div class="small text-muted mt-2">Booster contributions are closed this month
          (allowed in months 1–${s.boosterContributionMonths}${s.cycleStart ? "" : "; set the savings-year start month in Rules"}).</div>` : ""}
        <div class="small text-muted mt-1">Loan repayments will be recorded from the Loans screen once loans are switched on; they will count here too.</div>
      </div></div>` : ""}

      <div class="card"><div class="card-body p-0">
        <div class="px-3 pt-3 d-flex justify-content-between"><h5>Payments at this meeting</h5>
          <span class="small text-muted">${entries.length} recorded · ${pending.length} waiting for verification</span></div>
        <div class="table-responsive"><table class="table mb-0 small">
          <thead class="table-light"><tr><th>Member</th><th>Type</th><th class="text-end">Amount</th><th>Paid by</th><th>Recorded by</th><th>Status</th><th></th></tr></thead>
          <tbody>${entries.length ? entries.map(e => {
            const mayVerify = isOpen && canVerify && e.status === "pending" && e.recordedBy !== me;
            return `<tr>
              <td>${esc(e.memberNumber)} · ${esc(e.memberName)}${e.note ? `<div class="text-muted">${esc(e.note)}</div>` : ""}</td>
              <td>${esc(ENTRY_TYPES[e.type] || e.type)}</td>
              <td class="text-end">${kes(e.amount)}</td>
              <td>${esc(PAY_METHODS[e.method] || e.method)}${e.ref ? `<div class="text-muted">${esc(e.ref)}</div>` : ""}</td>
              <td>${esc(e.recordedByName || "")}${e.verifiedByName ? `<div class="text-muted">checked: ${esc(e.verifiedByName)}</div>` : ""}</td>
              <td>${statusBadge(e.status)}${e.rejectReason ? `<div class="text-muted">${esc(e.rejectReason)}</div>` : ""}</td>
              <td class="text-end text-nowrap">${mayVerify ? `
                <button class="btn btn-sm btn-success" data-verify="${esc(e.id)}">Verify</button>
                <button class="btn btn-sm btn-outline-danger" data-reject="${esc(e.id)}">Reject</button>` : ""}</td>
            </tr>`;
          }).join("") : `<tr><td colspan="7" class="text-center text-muted py-4">Nothing recorded yet.</td></tr>`}</tbody>
        </table></div>
      </div></div>
    </div>

    <div class="col-lg-4">
      <div class="card mb-3"><div class="card-body">
        <h5>${isOpen ? "Verified so far" : "Meeting totals"}</h5>
        <div class="small">
          ${Object.entries(ENTRY_TYPES).map(([k, v]) => `<div class="d-flex justify-content-between"><span>${v}</span><span>${kes(totals[k] || 0)}</span></div>`).join("")}
          <hr class="my-2">
          <div class="d-flex justify-content-between fw-semibold"><span>Total collected</span><span>${kes(totals.total)}</span></div>
          <div class="d-flex justify-content-between mt-2"><span>Office fee (${isOpen ? P.officeFeePercent : meeting.officeFeePercent}%, max ${kes(isOpen ? P.officeFeeCap : meeting.officeFeeCap)})</span>
            <strong>${kes(isOpen ? feePreview : meeting.officeFee)}</strong></div>
        </div>
        ${isOpen && isLead ? `
          <button class="btn btn-primary w-100 mt-3" id="btn-close" ${pending.length ? "disabled" : ""}>Close meeting</button>
          ${pending.length ? `<div class="small text-muted mt-1">Verify or reject the ${pending.length} waiting payment${pending.length > 1 ? "s" : ""} first.</div>` : ""}` : ""}
      </div></div>

      ${!isOpen ? `
      <div class="card"><div class="card-body">
        <h5>Office fee ${statusBadge(meeting.officeFeeStatus)}</h5>
        ${meeting.officeFeeStatus === "paid" ? `<p class="small mb-0">Paid and confirmed. M-Pesa code ${esc(meeting.officeFeeRef || "")}.</p>` : ""}
        ${meeting.officeFeeStatus === "reported" ? `<p class="small mb-0">Payment reported (code ${esc(meeting.officeFeeRef)}). Waiting for the office to confirm.</p>` : ""}
        ${meeting.officeFeeStatus === "rejected" ? `<p class="small text-danger">The office could not match code ${esc(meeting.officeFeeRef)}. Check it and report again.</p>` : ""}
        ${["unpaid", "rejected"].includes(meeting.officeFeeStatus) ? `
          <p class="small">Pay <strong>${kes(meeting.officeFee)}</strong> by M-Pesa${P.paybill ? ` to paybill/till <strong>${esc(P.paybill)}</strong>${P.paybillName ? " (" + esc(P.paybillName) + ")" : ""}` : " to the office"},
            account <strong>${esc(g.code)}</strong>. Pay it from group funds; it is a group expense, not taken from any member's savings.</p>
          ${canPayFee ? `<form id="fee-form" class="d-flex gap-2">
            <input class="form-control text-uppercase" name="ref" maxlength="20" placeholder="M-Pesa code" required>
            <button class="btn btn-primary" type="submit">Report paid</button></form>` : ""}` : ""}
        ${meeting.officeFee === 0 ? `<p class="small text-muted mb-0">Nothing to pay for this meeting.</p>` : ""}
      </div></div>` : ""}
    </div>
  </div>`;

  // ---- record a payment ----
  const form = el.querySelector("#entry-form");
  if (form) form.addEventListener("submit", async e => {
    e.preventDefault();
    const errEl = el.querySelector("#entry-error");
    errEl.textContent = "";
    const f = new FormData(form);
    const member = members.find(m => m.uid === f.get("memberId"));
    const type = String(f.get("type"));
    const amount = Math.round(Number(f.get("amount")));
    const method = String(f.get("method"));
    const ref = String(f.get("ref") || "").trim().toUpperCase();
    const note = String(f.get("note") || "").trim();

    if (!member) return (errEl.textContent = "Choose the member.");
    if (!Number.isInteger(amount) || amount <= 0) return (errEl.textContent = "Enter the amount in whole shillings.");
    if (method !== "cash" && ref.length < 6) return (errEl.textContent = "Enter the M-Pesa or bank reference.");
    if (ref && entries.some(x => x.ref === ref && x.status !== "rejected"))
      return (errEl.textContent = "This reference is already recorded at this meeting.");

    if (type === "booster") {
      // Booster limit: a share (1/3 or 2/3) of the member's savings at this same meeting.
      const [num, den] = String(s.boosterLimit || "2/3").split("/").map(Number);
      const mine = entries.filter(x => x.memberId === member.uid && x.status !== "rejected");
      const saved = mine.filter(x => x.type === "savings").reduce((t, x) => t + x.amount, 0);
      const boosted = mine.filter(x => x.type === "booster").reduce((t, x) => t + x.amount, 0);
      const max = Math.floor(saved * num / den) - boosted;
      if (saved === 0) return (errEl.textContent = "Record this member's normal savings first. No savings, no booster.");
      if (amount > max) return (errEl.textContent = `Booster limit is ${s.boosterLimit} of this month's savings: at most ${kes(Math.max(0, max))} more.`);
    }

    const btn = form.querySelector("button[type=submit]");
    setBusy(btn, true, "Saving…");
    try {
      await addDoc(collection(db, "groups", g.id, "entries"), {
        meetingId, memberId: member.uid, memberName: member.fullName, memberNumber: member.memberNumber,
        type, amount, method, ref, note, status: "pending",
        recordedBy: me, recordedByName: state.member.fullName, recordedAt: serverTimestamp()
      });
      toast(`${ENTRY_TYPES[type]} of ${kes(amount)} recorded for ${member.fullName}.`);
      ctx.reload();
    } catch (err) {
      errEl.textContent = niceError(err);
      setBusy(btn, false);
    }
  });

  // ---- verify / reject ----
  const act = async (id, status, rejectReason) => {
    try {
      const data = { status, verifiedBy: me, verifiedByName: state.member.fullName, verifiedAt: serverTimestamp() };
      if (rejectReason) data.rejectReason = rejectReason;
      await updateDoc(doc(db, "groups", g.id, "entries", id), data);
      toast(status === "verified" ? "Verified." : "Rejected.");
      ctx.reload();
    } catch (err) {
      toast(niceError(err), "danger");
    }
  };
  el.querySelectorAll("[data-verify]").forEach(b => b.onclick = () => { setBusy(b, true, ""); act(b.dataset.verify, "verified"); });
  el.querySelectorAll("[data-reject]").forEach(b => b.onclick = () => {
    const reason = prompt("Why are you rejecting this payment? (e.g. wrong amount, money not received)");
    if (reason === null) return;
    setBusy(b, true, "");
    act(b.dataset.reject, "rejected", reason.trim().slice(0, 120) || "Rejected");
  });

  // ---- close the meeting ----
  const closeBtn = el.querySelector("#btn-close");
  if (closeBtn) closeBtn.onclick = async () => {
    const t = sumEntries(entries);
    const fee = officeFee(t.total, P.officeFeePercent, P.officeFeeCap);
    if (!confirm(`Close the meeting?\n\nTotal collected: ${kes(t.total)}\nOffice fee: ${kes(fee)}\n\nNo more payments can be recorded or changed after this.`)) return;
    setBusy(closeBtn, true, "Closing…");
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "groups", g.id, "meetings", meetingId), {
        status: "closed", closedBy: me, closedAt: serverTimestamp(),
        totals: { savings: t.savings, booster: t.booster, loan_repayment: t.loan_repayment, fine: t.fine, total: t.total, count: t.count },
        officeFee: fee, officeFeePercent: P.officeFeePercent, officeFeeCap: P.officeFeeCap,
        officeFeeStatus: fee === 0 ? "paid" : "unpaid"
      });
      batch.update(doc(db, "groups", g.id), { openMeetingId: null });
      await batch.commit();
      toast(`Meeting closed. Office fee: ${kes(fee)}.`);
      ctx.reload();
    } catch (err) {
      toast(niceError(err), "danger");
      setBusy(closeBtn, false);
    }
  };

  // ---- report office fee payment ----
  const feeForm = el.querySelector("#fee-form");
  if (feeForm) feeForm.addEventListener("submit", async e => {
    e.preventDefault();
    const ref = String(new FormData(feeForm).get("ref") || "").trim().toUpperCase();
    if (ref.length < 6) return toast("Enter the M-Pesa code.", "warning");
    const btn = feeForm.querySelector("button");
    setBusy(btn, true, "");
    try {
      await updateDoc(doc(db, "groups", g.id, "meetings", meetingId), {
        officeFeeStatus: "reported", officeFeeRef: ref, officeFeeReportedBy: me, officeFeeReportedAt: serverTimestamp()
      });
      toast("Payment reported. The office will confirm it.");
      ctx.reload();
    } catch (err) {
      toast(niceError(err), "danger");
      setBusy(btn, false);
    }
  });
}
