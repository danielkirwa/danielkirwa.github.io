// Super Admin: platform fee settings, office fees from meetings, and member registration fees.
// Office fee = officeFeePercent of everything collected at a meeting, capped at officeFeeCap. No minimum.
import {
  auth, db, doc, getDoc, setDoc, updateDoc, collection, collectionGroup, getDocs, query, where, serverTimestamp
} from "../firebase.js";
import { esc, kes, niceError, setBusy, toast, statCard, statusBadge, sumEntries, officeFee, fmtDate } from "../util.js";
import { PLATFORM_DEFAULTS } from "../defaults.js";

export async function renderFees(el, state, ctx) {
  el.innerHTML = `<div class="text-muted">Loading fees…</div>`;
  let P, groups = {}, meetings = [], members = [];
  try {
    const [pSnap, gSnap, mtSnap, memSnap] = await Promise.all([
      getDoc(doc(db, "platform", "settings")),
      getDocs(collection(db, "groups")),
      getDocs(collectionGroup(db, "meetings")),
      getDocs(collectionGroup(db, "members"))
    ]);
    if (!pSnap.exists()) await setDoc(doc(db, "platform", "settings"), { ...PLATFORM_DEFAULTS });  // first visit
    P = { ...PLATFORM_DEFAULTS, ...(pSnap.exists() ? pSnap.data() : {}) };
    gSnap.docs.forEach(d => { groups[d.id] = { id: d.id, ...d.data() }; });
    meetings = mtSnap.docs.map(d => ({ id: d.id, gid: d.ref.parent.parent.id, ...d.data() }))
      .filter(m => m.status === "closed")
      .sort((a, b) => b.date.localeCompare(a.date));
    members = memSnap.docs.map(d => ({ gid: d.ref.parent.parent.id, ...d.data() }))
      .sort((a, b) => a.memberNumber.localeCompare(b.memberNumber));
  } catch (err) {
    el.innerHTML = `<div class="alert alert-danger">${esc(niceError(err))}</div>`;
    return;
  }

  const sumFee = st => meetings.filter(m => m.officeFeeStatus === st).reduce((s, m) => s + (m.officeFee || 0), 0);
  const regPaid = members.filter(m => m.feeStatus === "paid");
  const regPending = members.filter(m => m.feeStatus !== "paid");
  const regPaidTotal = regPaid.reduce((s, m) => s + (m.registrationFee ?? 0), 0);
  const regPendingTotal = regPending.reduce((s, m) => s + (m.registrationFee ?? P.registrationFee), 0);
  const gname = gid => esc(groups[gid]?.name || gid);
  const toReview = meetings.filter(m => m.officeFeeStatus === "reported");

  el.innerHTML = `
  <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
    <div><h3 class="mb-0">Fees &amp; payments</h3><div class="text-muted small">Super Admin · money paid to the office</div></div>
    <a class="btn btn-outline-secondary btn-sm" href="#/admin">All groups</a>
  </div>

  <div class="row g-3 mb-4">
    ${statCard("Office fees received", kes(sumFee("paid")), "confirmed", true)}
    ${statCard("Waiting for you", kes(sumFee("reported")), `${toReview.length} to confirm`)}
    ${statCard("Office fees unpaid", kes(sumFee("unpaid") + sumFee("rejected")))}
    ${statCard("Registration fees", kes(regPaidTotal), `${kes(regPendingTotal)} pending`)}
  </div>

  <div class="card mb-4"><div class="card-body">
    <h5>Fee settings</h5>
    <p class="small text-muted">Registration fee changes apply to new invites only. Office fee changes apply to meetings closed after you save.</p>
    <form id="p-form" class="row g-3" novalidate>
      <div class="col-md-4"><label class="form-label small">Registration fee per member (KSh)</label>
        <input class="form-control" type="number" name="registrationFee" min="0" step="50" value="${P.registrationFee}"></div>
      <div class="col-md-4"><label class="form-label small">Office fee (% of each meeting's collections)</label>
        <input class="form-control" type="number" name="officeFeePercent" min="0" max="10" step="0.1" value="${P.officeFeePercent}"></div>
      <div class="col-md-4"><label class="form-label small">Office fee cap per meeting (KSh)</label>
        <input class="form-control" type="number" name="officeFeeCap" min="0" step="100" value="${P.officeFeeCap}"></div>
      <div class="col-md-4"><label class="form-label small">Office M-Pesa paybill / till</label>
        <input class="form-control" name="paybill" maxlength="12" value="${esc(P.paybill)}"></div>
      <div class="col-md-4"><label class="form-label small">Name shown to payers</label>
        <input class="form-control" name="paybillName" maxlength="40" value="${esc(P.paybillName)}"></div>
      <div class="col-md-4"><label class="form-label small">ID card cost (KSh, for your reports)</label>
        <input class="form-control" type="number" name="cardCost" min="0" step="10" value="${P.cardCost}"></div>
      <div class="col-12"><button class="btn btn-primary" type="submit">Save fee settings</button></div>
    </form>
  </div></div>

  <div class="card mb-4"><div class="card-body p-0">
    <div class="px-3 pt-3"><h5>Office fees by meeting</h5></div>
    <div class="table-responsive"><table class="table mb-0 small">
      <thead class="table-light"><tr><th>Group</th><th>Meeting</th><th class="text-end">Collected</th><th class="text-end">Fee</th><th>Status</th><th>M-Pesa code</th><th></th></tr></thead>
      <tbody>${meetings.length ? meetings.map(m => `
        <tr>
          <td>${gname(m.gid)}<div class="text-muted">${esc(groups[m.gid]?.code || "")}</div></td>
          <td>${esc(m.date)}</td>
          <td class="text-end">${kes(m.totals?.total)}</td>
          <td class="text-end">${kes(m.officeFee)}<div class="text-muted">${m.officeFeePercent}% · cap ${kes(m.officeFeeCap)}</div></td>
          <td>${statusBadge(m.officeFeeStatus)}</td>
          <td>${esc(m.officeFeeRef || "")}</td>
          <td class="text-end text-nowrap">
            <button class="btn btn-sm btn-outline-secondary" data-check="${esc(m.gid)}/${esc(m.id)}">Check</button>
            ${m.officeFeeStatus === "reported" ? `
              <button class="btn btn-sm btn-success" data-confirm="${esc(m.gid)}/${esc(m.id)}">Confirm</button>
              <button class="btn btn-sm btn-outline-danger" data-rejectfee="${esc(m.gid)}/${esc(m.id)}">Reject</button>` : ""}
          </td>
        </tr>`).join("") : `<tr><td colspan="7" class="text-center text-muted py-4">No closed meetings yet.</td></tr>`}
      </tbody>
    </table></div>
  </div></div>

  <div class="card"><div class="card-body p-0">
    <div class="px-3 pt-3"><h5>Registration fees</h5></div>
    <div class="table-responsive"><table class="table mb-0 small">
      <thead class="table-light"><tr><th>Group</th><th>Member</th><th>Phone</th><th class="text-end">Fee</th><th>Status</th><th></th></tr></thead>
      <tbody>${members.length ? members.map(m => `
        <tr>
          <td>${gname(m.gid)}</td>
          <td>${esc(m.memberNumber)} · ${esc(m.fullName)}</td>
          <td>${esc(m.phone)}</td>
          <td class="text-end">${kes(m.registrationFee ?? P.registrationFee)}</td>
          <td>${statusBadge(m.feeStatus || "pending")}${m.feeRef ? `<div class="text-muted">${esc(m.feeRef)}</div>` : ""}</td>
          <td class="text-end text-nowrap">
            ${m.feeStatus === "paid"
              ? `<a class="btn btn-sm btn-outline-primary" href="#/card/${esc(m.gid)}/${esc(m.uid)}">ID card</a>
                 <button class="btn btn-sm btn-outline-secondary" data-unpay="${esc(m.gid)}/${esc(m.uid)}">Undo</button>`
              : `<button class="btn btn-sm btn-success" data-pay="${esc(m.gid)}/${esc(m.uid)}">Mark paid</button>`}
          </td>
        </tr>`).join("") : `<tr><td colspan="6" class="text-center text-muted py-4">No members yet.</td></tr>`}
      </tbody>
    </table></div>
  </div></div>`;

  // ---- save platform settings ----
  el.querySelector("#p-form").addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const next = {
      registrationFee: Math.round(Number(f.get("registrationFee"))),
      officeFeePercent: Number(f.get("officeFeePercent")),
      officeFeeCap: Math.round(Number(f.get("officeFeeCap"))),
      paybill: String(f.get("paybill") || "").trim(),
      paybillName: String(f.get("paybillName") || "").trim(),
      cardCost: Math.round(Number(f.get("cardCost")) || 0)
    };
    if (!(next.registrationFee >= 0) || !(next.officeFeePercent >= 0 && next.officeFeePercent <= 10) || !(next.officeFeeCap >= 0))
      return toast("Check the numbers: fee 0 or more, office fee 0–10%, cap 0 or more.", "warning");
    const btn = e.currentTarget.querySelector("button");
    setBusy(btn, true, "Saving…");
    try {
      await setDoc(doc(db, "platform", "settings"), { ...next, updatedAt: serverTimestamp(), updatedBy: auth.currentUser.uid });
      toast("Fee settings saved.");
      ctx.reload();
    } catch (err) {
      toast(niceError(err), "danger");
      setBusy(btn, false);
    }
  });

  const split = v => v.split("/");

  // ---- confirm / reject an office fee payment ----
  const feeAct = async (b, status) => {
    const [gid, mid] = split(b.dataset.confirm || b.dataset.rejectfee);
    setBusy(b, true, "");
    try {
      await updateDoc(doc(db, "groups", gid, "meetings", mid), {
        officeFeeStatus: status, officeFeeConfirmedBy: auth.currentUser.uid, officeFeeConfirmedAt: serverTimestamp()
      });
      toast(status === "paid" ? "Office fee confirmed." : "Marked as not received. The group will be asked to check.");
      ctx.reload();
    } catch (err) {
      toast(niceError(err), "danger");
      setBusy(b, false);
    }
  };
  el.querySelectorAll("[data-confirm]").forEach(b => b.onclick = () => feeAct(b, "paid"));
  el.querySelectorAll("[data-rejectfee]").forEach(b => b.onclick = () => {
    if (confirm("Mark this payment as not received? The group will see it was rejected and can report again.")) feeAct(b, "rejected");
  });

  // ---- recheck a meeting's fee against its verified entries ----
  el.querySelectorAll("[data-check]").forEach(b => b.onclick = async () => {
    const [gid, mid] = split(b.dataset.check);
    const m = meetings.find(x => x.id === mid && x.gid === gid);
    setBusy(b, true, "");
    try {
      const snap = await getDocs(query(collection(db, "groups", gid, "entries"), where("meetingId", "==", mid)));
      const t = sumEntries(snap.docs.map(d => d.data()));
      const fee = officeFee(t.total, m.officeFeePercent, m.officeFeeCap);
      if (t.total === m.totals?.total && fee === m.officeFee)
        toast(`Matches: ${kes(t.total)} collected, fee ${kes(fee)}.`);
      else
        toast(`Mismatch! Entries add up to ${kes(t.total)} (fee ${kes(fee)}), but the meeting says ${kes(m.totals?.total)} (fee ${kes(m.officeFee)}).`, "danger");
    } catch (err) {
      toast(niceError(err), "danger");
    } finally {
      setBusy(b, false);
    }
  });

  // ---- registration fee paid / undo ----
  el.querySelectorAll("[data-pay]").forEach(b => b.onclick = async () => {
    const [gid, uid] = split(b.dataset.pay);
    const ref = prompt("M-Pesa code for this registration fee:");
    if (ref === null) return;
    if (ref.trim().length < 6) return toast("Enter the M-Pesa code.", "warning");
    setBusy(b, true, "");
    try {
      const m = members.find(x => x.uid === uid && x.gid === gid);
      await updateDoc(doc(db, "groups", gid, "members", uid), {
        feeStatus: "paid", feeRef: ref.trim().toUpperCase(), feePaidAt: serverTimestamp(),
        feeConfirmedBy: auth.currentUser.uid, registrationFee: m.registrationFee ?? P.registrationFee
      });
      toast("Registration fee recorded. The member's ID card is now available.");
      ctx.reload();
    } catch (err) {
      toast(niceError(err), "danger");
      setBusy(b, false);
    }
  });
  el.querySelectorAll("[data-unpay]").forEach(b => b.onclick = async () => {
    if (!confirm("Set this member's registration fee back to pending?")) return;
    const [gid, uid] = split(b.dataset.unpay);
    setBusy(b, true, "");
    try {
      await updateDoc(doc(db, "groups", gid, "members", uid), { feeStatus: "pending" });
      ctx.reload();
    } catch (err) {
      toast(niceError(err), "danger");
      setBusy(b, false);
    }
  });
}
