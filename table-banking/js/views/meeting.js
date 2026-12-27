// One meeting: record payments, verify them (a second official), close the meeting,
// and pay the office fee (1% of everything collected, capped).
import {
  auth, db, doc, getDoc, collection, getDocs, addDoc, updateDoc, writeBatch, serverTimestamp
} from "../firebase.js";
import {
  esc, kes, niceError, setBusy, toast, statusBadge, sumEntries, officeFee, cycleMonth
} from "../util.js";
import { ENTRY_TYPES, PAY_METHODS, PLATFORM_DEFAULTS } from "../defaults.js";
import {
  settingsOf, loanPosition, paymentsByLoan, penaltiesByLoan, latePenalty, loanSummary, groupFinance, buildSummary
} from "../loans.js";
import { loadGroupMoney } from "./lending.js";

export async function renderMeeting(el, state, ctx, meetingId) {
  const g = state.group;
  const me = auth.currentUser.uid;
  const roles = state.member.roles;
  const isLead = roles.includes("lead");
  const canRecord = roles.some(r => r === "lead" || r === "treasurer");
  const canVerify = roles.some(r => r === "treasurer" || r === "committee");
  const canPayFee = isLead || roles.includes("treasurer");
  const s = settingsOf(g);
  const P = { ...PLATFORM_DEFAULTS, ...(state.platform || {}) };

  el.innerHTML = `<div class="text-muted">Loading meeting…</div>`;
  let meeting, entries = [], members = [], money;
  try {
    const [mSnap, moneySnap, memSnap] = await Promise.all([
      getDoc(doc(db, "groups", g.id, "meetings", meetingId)),
      loadGroupMoney(g.id),
      getDocs(collection(db, "groups", g.id, "members"))
    ]);
    if (!mSnap.exists()) { el.innerHTML = `<div class="alert alert-warning">Meeting not found.</div>`; return; }
    meeting = { id: mSnap.id, ...mSnap.data() };
    money = moneySnap;
    entries = money.entries.filter(e => e.meetingId === meetingId)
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

  // Active loans, with what is still owed (counting repayments already recorded but not yet verified here).
  const paidByLoan = paymentsByLoan(money.entries), pensByLoan = penaltiesByLoan(money.charges);
  const pendingHere = {};
  for (const e of entries) if (e.type === "loan_repayment" && e.status === "pending") pendingHere[e.loanId] = (pendingHere[e.loanId] || 0) + e.amount;
  const activeLoans = money.loans.filter(l => l.status === "active").map(l => {
    const p = loanPosition(l, paidByLoan[l.id] || 0, pensByLoan[l.id] || 0, meeting.date);
    return { ...l, p, room: Math.max(0, p.outstanding - (pendingHere[l.id] || 0)) };
  });

  const liveHere = uid => entries.filter(e => e.memberId === uid && e.status !== "rejected");
  const sumHere = (uid, type) => liveHere(uid).filter(e => e.type === type).reduce((t, e) => t + e.amount, 0);
  const savedHere = uid => sumHere(uid, "savings") > 0;
  const [bNum, bDen] = String(s.boosterLimit || "2/3").split("/").map(Number);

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
        <h5>Record a member's payments</h5>
        <p class="small text-muted mb-2">Pick a member, fill in everything they are paying today, save once. Leave a box empty to skip it.</p>
        <select class="form-select mb-2" id="pick-member"><option value="">Choose a member…</option>
          ${members.map(m => `<option value="${esc(m.uid)}">${esc(m.memberNumber)} · ${esc(m.fullName)}${savedHere(m.uid) ? " ✓" : ""}</option>`).join("")}</select>
        <div class="d-flex flex-wrap gap-1 mb-3" id="paid-chips">
          ${members.map(m => `<button type="button" class="btn btn-sm ${savedHere(m.uid) ? "btn-success" : "btn-outline-secondary"}" data-pick="${esc(m.uid)}"
            title="${savedHere(m.uid) ? "Savings recorded" : "No savings yet"}">${savedHere(m.uid) ? "✓ " : ""}${esc(m.fullName.split(" ")[0])}</button>`).join("")}
        </div>
        <div id="member-panel"></div>
        ${!boosterOpen && s.boosterEnabled ? `<div class="small text-muted mt-2">Booster contributions are closed this month
          (allowed in months 1–${s.boosterContributionMonths}${s.cycleStart ? "" : "; set the savings-year start month in Rules"}).</div>` : ""}
        <div class="small text-muted mt-1">Each line is saved as its own payment, and another official (treasurer or committee) verifies each one.
          Everything on the table, loan repayments included, counts toward the ${P.officeFeePercent}% office fee.</div>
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

  // ---- record a member's payments (all types at once) ----
  const picker = el.querySelector("#pick-member");
  const panel = el.querySelector("#member-panel");
  const nextKey = `tb-next-${meetingId}`;

  const showMember = uid => {
    picker.value = uid || "";
    const m = members.find(x => x.uid === uid);
    if (!m) { panel.innerHTML = ""; return; }
    const saved = sumHere(uid, "savings"), boosted = sumHere(uid, "booster"), fined = sumHere(uid, "fine");
    const myLoans = activeLoans.filter(l => l.memberId === uid);
    const already = liveHere(uid);
    const ksh = v => `<div class="input-group input-group-sm"><span class="input-group-text">KSh</span>${v}</div>`;

    panel.innerHTML = `
    <form id="member-form" class="border rounded p-3 bg-light" novalidate>
      <div class="d-flex justify-content-between flex-wrap mb-2">
        <strong>${esc(m.memberNumber)} · ${esc(m.fullName)}</strong>
        <span class="small text-muted">Monthly commitment ${kes(m.savingsTarget)}</span>
      </div>
      ${already.length ? `<div class="alert alert-warning small py-2 mb-2"><strong>Already recorded today:</strong>
        ${already.map(e => `${esc(ENTRY_TYPES[e.type])} ${kes(e.amount)} (${esc(e.status)})`).join(" · ")}</div>`
        : `<div class="small text-muted mb-2">Nothing recorded for this member today.</div>`}

      <div class="row g-2 align-items-end">
        <div class="col-sm-6"><label class="form-label small mb-0">Savings</label>
          ${ksh(`<input class="form-control" type="number" min="0" step="1" name="savings" value="${saved ? "" : (Number(m.savingsTarget) || "")}">`)}
          ${saved ? `<div class="form-check small mt-1"><input class="form-check-input" type="checkbox" name="extraSavings" id="xs">
            <label class="form-check-label" for="xs">Extra savings on top of the ${kes(saved)} already recorded</label></div>` : ""}</div>
        ${boosterOpen ? `<div class="col-sm-6"><label class="form-label small mb-0">Booster <span class="text-muted" id="boost-max"></span></label>
          ${ksh(`<input class="form-control" type="number" min="0" step="1" name="booster">`)}
          ${boosted ? `<div class="form-check small mt-1"><input class="form-check-input" type="checkbox" name="extraBooster" id="xb">
            <label class="form-check-label" for="xb">Extra booster on top of the ${kes(boosted)} already recorded</label></div>` : ""}</div>` : ""}

        ${myLoans.map(l => {
          const next = l.p.next ? Math.min(l.p.next.amount, l.room) : 0;
          return `<div class="col-12"><label class="form-label small mb-0">Loan repayment: ${l.type === "short" ? "short" : "long"}-term ${kes(l.amount)}
              <span class="text-muted">· still owed ${kes(l.room)}${l.p.overdue ? ` · <span class="text-danger">overdue ${kes(l.p.overdue)}</span>` : ""}</span></label>
            <div class="d-flex gap-2 flex-wrap align-items-center">
              <div style="max-width:220px">${ksh(`<input class="form-control" type="number" min="0" step="1" name="loan_${esc(l.id)}" data-room="${l.room}">`)}</div>
              ${next ? `<button type="button" class="btn btn-sm btn-outline-primary" data-fill="loan_${esc(l.id)}" data-val="${next}">This month ${kes(next)}</button>` : ""}
              ${l.p.overdue && l.p.overdue !== next ? `<button type="button" class="btn btn-sm btn-outline-primary" data-fill="loan_${esc(l.id)}" data-val="${Math.min(l.p.overdue, l.room)}">Overdue ${kes(Math.min(l.p.overdue, l.room))}</button>` : ""}
              <button type="button" class="btn btn-sm btn-outline-success" data-fill="loan_${esc(l.id)}" data-val="${l.room}">Clear whole loan ${kes(l.room)}</button>
            </div></div>`; }).join("")}

        <div class="col-sm-4"><label class="form-label small mb-0">Fine${fined ? ` <span class="text-muted">(${kes(fined)} already)</span>` : ""}</label>
          ${ksh(`<input class="form-control" type="number" min="0" step="1" name="fine">`)}</div>
        <div class="col-sm-8"><label class="form-label small mb-0">Fine reason</label>
          <input class="form-control form-control-sm" name="fineReason" maxlength="100" placeholder="e.g. late for meeting"></div>

        <div class="col-sm-4"><label class="form-label small mb-0">Paid by</label>
          <select class="form-select form-select-sm" name="method">${Object.entries(PAY_METHODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
        <div class="col-sm-8"><label class="form-label small mb-0">M-Pesa / bank ref (one code can cover all lines)</label>
          <input class="form-control form-control-sm text-uppercase" name="ref" maxlength="20"></div>
      </div>

      <div class="d-flex justify-content-between align-items-center mt-3 flex-wrap gap-2">
        <div class="text-danger small" id="member-error"></div>
        <button class="btn btn-primary ms-auto" type="submit" id="member-save">Save</button>
      </div>
    </form>`;

    const f = panel.querySelector("#member-form");
    const num = name => Math.round(Number(f.elements[name]?.value) || 0);
    const loanFields = myLoans.map(l => `loan_${l.id}`);
    const update = () => {
      const total = num("savings") + num("booster") + num("fine") + loanFields.reduce((t, k) => t + num(k), 0);
      panel.querySelector("#member-save").textContent = total ? `Save ${kes(total)} for ${m.fullName.split(" ")[0]}` : "Save";
      const bm = panel.querySelector("#boost-max");
      if (bm) bm.textContent = `(up to ${kes(Math.max(0, Math.floor((saved + num("savings")) * bNum / bDen) - boosted))})`;
    };
    f.addEventListener("input", update);
    panel.querySelectorAll("[data-fill]").forEach(b => b.onclick = () => { f.elements[b.dataset.fill].value = b.dataset.val; update(); });
    update();

    f.addEventListener("submit", async e => {
      e.preventDefault();
      const errEl = panel.querySelector("#member-error");
      errEl.textContent = "";
      const method = f.elements.method.value;
      const ref = String(f.elements.ref.value || "").trim().toUpperCase();
      const lines = [];
      const add = (type, amount, extra = {}) => { if (amount > 0) lines.push({ type, amount, ...extra }); };

      for (const k of ["savings", "booster", "fine", ...loanFields]) {
        const v = Number(f.elements[k]?.value || 0);
        if (v && (!Number.isInteger(v) || v < 0)) return (errEl.textContent = "Amounts must be whole shillings.");
      }
      const sv = num("savings"), bv = num("booster"), fv = num("fine");
      if (sv && saved && !f.elements.extraSavings?.checked)
        return (errEl.textContent = `Savings of ${kes(saved)} are already recorded today. Tick "extra savings" if this is really a second payment.`);
      if (bv && boosted && !f.elements.extraBooster?.checked)
        return (errEl.textContent = `A booster of ${kes(boosted)} is already recorded today. Tick "extra booster" to add more.`);
      if (bv) {
        const max = Math.floor((saved + sv) * bNum / bDen) - boosted;
        if (saved + sv === 0) return (errEl.textContent = "No savings, no booster: enter this month's savings too.");
        if (bv > max) return (errEl.textContent = `Booster limit is ${s.boosterLimit} of this month's savings: at most ${kes(Math.max(0, max))}.`);
      }
      if (fv && !String(f.elements.fineReason.value || "").trim()) return (errEl.textContent = "Give a reason for the fine.");
      for (const l of myLoans) {
        const v = num(`loan_${l.id}`);
        if (v > l.room) return (errEl.textContent = `Loan repayment is more than is still owed (${kes(l.room)}).`);
      }

      add("savings", sv, saved ? { note: "extra savings" } : {});
      add("booster", bv, boosted ? { note: "extra booster" } : {});
      for (const l of myLoans) add("loan_repayment", num(`loan_${l.id}`), { loanId: l.id });
      add("fine", fv, { note: String(f.elements.fineReason.value || "").trim() });

      if (!lines.length) return (errEl.textContent = "Enter at least one amount.");
      if (method !== "cash" && ref.length < 6) return (errEl.textContent = "Enter the M-Pesa or bank reference.");
      if (ref && entries.some(x => x.ref === ref && x.status !== "rejected" && x.memberId !== m.uid))
        return (errEl.textContent = "This reference is already used for another member at this meeting.");

      const total = lines.reduce((t, x) => t + x.amount, 0);
      const btn = panel.querySelector("#member-save");
      setBusy(btn, true, "Saving…");
      try {
        const batch = writeBatch(db);
        for (const x of lines) {
          const entry = {
            meetingId, memberId: m.uid, memberName: m.fullName, memberNumber: m.memberNumber,
            type: x.type, amount: x.amount, method, ref, note: x.note || "", status: "pending",
            recordedBy: me, recordedByName: state.member.fullName, recordedAt: serverTimestamp()
          };
          if (x.loanId) entry.loanId = x.loanId;
          batch.set(doc(collection(db, "groups", g.id, "entries")), entry);
        }
        await batch.commit();
        toast(`${kes(total)} recorded for ${m.fullName} (${lines.map(x => ENTRY_TYPES[x.type]).join(", ")}).`);
        // Jump to the next member who has no savings recorded yet.
        const idx = members.findIndex(x => x.uid === m.uid);
        const next = [...members.slice(idx + 1), ...members.slice(0, idx)].find(x => !savedHere(x.uid) && x.uid !== m.uid);
        try { sessionStorage.setItem(nextKey, next ? next.uid : ""); } catch (_) {}
        ctx.reload();
      } catch (err) {
        errEl.textContent = niceError(err);
        setBusy(btn, false);
      }
    });
  };

  if (picker) {
    picker.addEventListener("change", () => showMember(picker.value));
    el.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => showMember(b.dataset.pick));
    let start = "";
    try { start = sessionStorage.getItem(nextKey) || ""; sessionStorage.removeItem(nextKey); } catch (_) {}
    if (start) showMember(start);
  }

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

    // Late penalties: for every active loan still overdue after today's verified payments.
    const penalties = [];
    for (const l of activeLoans) {
      const amt = latePenalty(l.p.overdue, s);
      if (amt > 0) penalties.push({ loan: l, amount: amt });
    }
    const penaltyText = penalties.length
      ? `\nLate penalties (${s.latePenaltyPercentage}% of overdue): ${penalties.map(x => `${x.loan.memberName} ${kes(x.amount)}`).join(", ")}`
      : "";
    if (!confirm(`Close the meeting?\n\nTotal collected: ${kes(t.total)}\nOffice fee: ${kes(fee)}${penaltyText}\n\nNo more payments can be recorded or changed after this.`)) return;
    setBusy(closeBtn, true, "Closing…");
    try {
      const batch = writeBatch(db);
      const newCharges = penalties.map(x => ({
        loanId: x.loan.id, memberId: x.loan.memberId, meetingId, type: "late_penalty",
        amount: x.amount, overdue: x.loan.p.overdue, percent: s.latePenaltyPercentage,
        createdAt: serverTimestamp(), createdBy: me
      }));
      for (const c of newCharges) batch.set(doc(db, "groups", g.id, "charges", `${meetingId}_${c.loanId}`), c);

      // Refresh each active loan's summary (the borrower and guarantor read it); close loans fully paid.
      const allCharges = [...money.charges, ...newCharges];
      const pens2 = penaltiesByLoan(allCharges);
      for (const l of activeLoans) {
        const p = loanPosition(l, paidByLoan[l.id] || 0, pens2[l.id] || 0, meeting.date);
        const upd = { summary: loanSummary(p, meeting.date) };
        if (p.outstanding === 0) { upd.status = "repaid"; upd.repaidAt = serverTimestamp(); }
        batch.update(doc(db, "groups", g.id, "loans", l.id), upd);
      }
      const closedMeetings = [...money.meetings.filter(m => m.id !== meetingId), { status: "closed", officeFee: fee }];
      const loansAfter = money.loans.map(l => {
        const p = activeLoans.find(a => a.id === l.id);
        return p && loanPosition(l, paidByLoan[l.id] || 0, pens2[l.id] || 0, meeting.date).outstanding === 0 ? { ...l, status: "repaid" } : l;
      });
      const fin = groupFinance({ entries: money.entries, loans: loansAfter, meetings: closedMeetings, charges: allCharges }, s, meeting.date);
      batch.update(doc(db, "groups", g.id, "meetings", meetingId), {
        status: "closed", closedBy: me, closedAt: serverTimestamp(),
        totals: { savings: t.savings, booster: t.booster, loan_repayment: t.loan_repayment, fine: t.fine, total: t.total, count: t.count },
        officeFee: fee, officeFeePercent: P.officeFeePercent, officeFeeCap: P.officeFeeCap,
        officeFeeStatus: fee === 0 ? "paid" : "unpaid"
      });
      batch.update(doc(db, "groups", g.id), { openMeetingId: null, summary: { ...buildSummary(fin, loansAfter), updatedAt: serverTimestamp() } });
      await batch.commit();
      toast(`Meeting closed. Office fee: ${kes(fee)}.${penalties.length ? ` ${penalties.length} late penalt${penalties.length > 1 ? "ies" : "y"} added.` : ""}`);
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
