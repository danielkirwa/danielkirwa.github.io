// Group screen for officials. The group lead can invite members (up to 20 seats),
// cancel invites, and set roles. Committee members and the treasurer can view.
import {
  auth, db, doc, collection, getDocs, query, where, updateDoc, runTransaction, serverTimestamp
} from "../firebase.js";
import {
  esc, kes, normEmail, isEmail, normPhone, isPhone, memberNumber, fmtDate, niceError, setBusy,
  toast, statCard, roleBadges, statusBadge
} from "../util.js";
import { PLATFORM_DEFAULTS } from "../defaults.js";

export async function renderLead(el, state, ctx) {
  const g = state.group;
  const isLead = state.member.roles.includes("lead");
  el.innerHTML = `<div class="text-muted">Loading group…</div>`;

  const P = { ...PLATFORM_DEFAULTS, ...(state.platform || {}) };
  let members = [], invites = [], entries = [];
  try {
    const [mSnap, iSnap, eSnap] = await Promise.all([
      getDocs(collection(db, "groups", g.id, "members")),
      isLead ? getDocs(query(collection(db, "invites"), where("groupId", "==", g.id))) : Promise.resolve({ docs: [] }),
      getDocs(query(collection(db, "groups", g.id, "entries"), where("status", "==", "verified")))
    ]);
    entries = eSnap.docs.map(d => d.data());
    members = mSnap.docs.map(d => d.data()).sort((a, b) => a.memberNumber.localeCompare(b.memberNumber));
    invites = iSnap.docs.map(d => d.data()).sort((a, b) => a.memberSeq - b.memberSeq);
  } catch (err) {
    el.innerHTML = `<div class="alert alert-danger">${esc(niceError(err))}</div>`;
    return;
  }

  const seatsLeft = g.maxMembers - g.seatsUsed;
  const active = members.filter(m => m.status === "active");
  const treasurers = active.filter(m => m.roles.includes("treasurer")).length;
  const committee = active.filter(m => m.roles.includes("committee")).length;
  const commitments = active.reduce((s, m) => s + (Number(m.savingsTarget) || 0), 0);
  const byMember = {};
  let groupSavings = 0, groupBooster = 0;
  for (const e of entries) {
    const b = (byMember[e.memberId] ||= { savings: 0, booster: 0 });
    if (e.type === "savings") { b.savings += e.amount; groupSavings += e.amount; }
    if (e.type === "booster") { b.booster += e.amount; groupBooster += e.amount; }
  }

  const setupWarnings = [];
  if (treasurers < 1) setupWarnings.push("Assign a treasurer (someone other than the lead) to verify cash and approve payouts.");
  if (committee < 2) setupWarnings.push("Assign at least two loan committee members so no one approves a loan alone.");

  el.innerHTML = `
  <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
    <div>
      <h3 class="mb-0">${esc(g.name)}</h3>
      <div class="text-muted small">Code ${esc(g.code)}${g.location ? " · " + esc(g.location) : ""} · ${isLead ? "You are the group lead" : "Official view"}</div>
    </div>
    <div class="d-flex gap-2">
      <a class="btn btn-outline-primary" href="#/meetings">${g.openMeetingId ? "Meeting open" : "Meetings"}</a>
      ${isLead ? `<button class="btn btn-primary" id="btn-invite" ${seatsLeft <= 0 ? "disabled" : ""}>+ Invite member</button>` : ""}
    </div>
  </div>

  ${isLead && setupWarnings.length ? `<div class="alert alert-warning small"><strong>Finish setting up:</strong>
    <ul class="mb-0">${setupWarnings.map(w => `<li>${esc(w)}</li>`).join("")}</ul></div>` : ""}

  <div class="row g-3 mb-4">
    ${statCard("Members", `${members.length} / ${g.maxMembers}`, `${seatsLeft} seat${seatsLeft === 1 ? "" : "s"} left`, true)}
    ${statCard("Waiting to join", invites.length, isLead ? "open invites" : "")}
    ${statCard("Monthly commitments", kes(commitments), "sum of members' targets")}
    ${statCard("Group savings", kes(groupSavings), g.settings.boosterEnabled ? `booster ${kes(groupBooster)}` : "verified")}
  </div>

  ${isLead ? `
  <div class="card mb-4 d-none" id="invite-card"><div class="card-body">
    <h5>Invite a member</h5>
    <p class="small text-muted">They sign up with this email, confirm it, and accept. The seat is held until then.
      Registration fee: <strong>${kes(P.registrationFee)}</strong>, paid by the member to the office.</p>
    <form id="invite-form" class="row g-3" novalidate>
      <div class="col-md-4"><label class="form-label">Full name</label><input class="form-control" name="fullName" required></div>
      <div class="col-md-4"><label class="form-label">Email</label><input class="form-control" type="email" name="email" required></div>
      <div class="col-md-4"><label class="form-label">Phone</label><input class="form-control" name="phone" required placeholder="07XX XXX XXX"></div>
      <div class="col-12">
        <span class="form-label d-block">Extra roles (optional)</span>
        <div class="form-check form-check-inline"><input class="form-check-input" type="checkbox" name="committee" id="r-com">
          <label class="form-check-label" for="r-com">Loan committee</label></div>
        <div class="form-check form-check-inline"><input class="form-check-input" type="checkbox" name="treasurer" id="r-tre">
          <label class="form-check-label" for="r-tre">Treasurer</label></div>
      </div>
      <div class="col-12 text-danger small" id="invite-error"></div>
      <div class="col-12 d-flex gap-2">
        <button class="btn btn-primary" type="submit">Send invite</button>
        <button class="btn btn-outline-secondary" type="button" id="btn-invite-cancel">Cancel</button>
      </div>
    </form>
  </div></div>` : ""}

  <div class="card mb-4"><div class="card-body p-0">
    <div class="px-3 pt-3"><h5>Members</h5></div>
    <div class="table-responsive"><table class="table mb-0">
      <thead class="table-light"><tr><th>No.</th><th>Name</th><th>Phone</th><th>Roles</th><th>Monthly target</th><th class="text-end">Savings</th><th>Reg. fee</th><th>Status</th>${isLead ? "<th></th>" : ""}</tr></thead>
      <tbody>${members.map(m => `
        <tr>
          <td class="small">${esc(m.memberNumber)}</td>
          <td>${esc(m.fullName)}<div class="small text-muted">${esc(m.email)}</div></td>
          <td class="small">${esc(m.phone)}</td>
          <td>${roleBadges(m.roles)}</td>
          <td>${kes(m.savingsTarget)}</td>
          <td class="text-end">${kes(byMember[m.uid]?.savings || 0)}${byMember[m.uid]?.booster ? `<div class="small text-muted">booster ${kes(byMember[m.uid].booster)}</div>` : ""}</td>
          <td>${statusBadge(m.feeStatus || "pending")}</td>
          <td><span class="badge bg-${m.status === "active" ? "success" : "secondary"}">${esc(m.status)}</span></td>
          ${isLead ? `<td class="text-end"><button class="btn btn-sm btn-outline-primary" data-edit="${esc(m.uid)}">Edit</button></td>` : ""}
        </tr>
        <tr class="d-none" id="edit-${esc(m.uid)}"><td colspan="9" class="bg-light"></td></tr>`).join("")}
      </tbody>
    </table></div>
  </div></div>

  ${isLead ? `
  <div class="card"><div class="card-body p-0">
    <div class="px-3 pt-3"><h5>Waiting to join</h5></div>
    ${invites.length ? `<div class="table-responsive"><table class="table mb-0">
      <thead class="table-light"><tr><th>No.</th><th>Name</th><th>Email</th><th>Roles</th><th>Invited</th><th></th></tr></thead>
      <tbody>${invites.map(i => `
        <tr>
          <td class="small">${esc(i.memberNumber)}</td><td>${esc(i.fullName)}</td><td class="small">${esc(i.email)}</td>
          <td>${roleBadges(i.roles)}</td><td class="small">${fmtDate(i.createdAt)}</td>
          <td class="text-end"><button class="btn btn-sm btn-outline-danger" data-cancel="${esc(i.email)}">Cancel</button></td>
        </tr>`).join("")}</tbody></table></div>`
      : `<p class="px-3 pb-3 text-muted small mb-0">No open invites.</p>`}
  </div></div>` : ""}`;

  if (!isLead) return;

  // --- invite form ---
  const card = el.querySelector("#invite-card");
  const inviteBtn = el.querySelector("#btn-invite");
  if (inviteBtn) inviteBtn.onclick = () => card.classList.remove("d-none");
  el.querySelector("#btn-invite-cancel").onclick = () => card.classList.add("d-none");

  const form = el.querySelector("#invite-form");
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const errEl = el.querySelector("#invite-error");
    errEl.textContent = "";
    const f = new FormData(form);
    const fullName = String(f.get("fullName")).trim();
    const email = normEmail(f.get("email"));
    const phone = normPhone(f.get("phone"));
    const roles = ["member"];
    if (f.get("committee")) roles.push("committee");
    if (f.get("treasurer")) roles.push("treasurer");

    if (fullName.length < 3) return (errEl.textContent = "Enter their full name.");
    if (!isEmail(email)) return (errEl.textContent = "Enter a valid email.");
    if (!isPhone(phone)) return (errEl.textContent = "Enter a Kenyan phone number.");
    if (members.some(m => m.email === email)) return (errEl.textContent = "This person is already a member.");

    const button = form.querySelector("button[type=submit]");
    setBusy(button, true, "Sending…");
    try {
      await runTransaction(db, async tx => {
        const groupRef = doc(db, "groups", g.id);
        const inviteRef = doc(db, "invites", email);
        const [gSnap, iSnap] = [await tx.get(groupRef), await tx.get(inviteRef)];
        const fresh = gSnap.data();
        if (iSnap.exists()) throw { message: "This email already has a pending invite (here or in another group)." };
        if (fresh.seatsUsed >= fresh.maxMembers) throw { message: "The group is full (20 seats)." };
        if (!state.platform) throw { message: "The office has not set the fees yet. Ask the Super Admin to open the Fees page once." };
        const seq = fresh.nextMemberNo;
        tx.set(inviteRef, {
          email, fullName, phone, roles,
          groupId: g.id, groupName: g.name, groupCode: g.code,
          memberNumber: memberNumber(g.code, seq), memberSeq: seq,
          invitedBy: auth.currentUser.uid, createdAt: serverTimestamp(),
          registrationFee: P.registrationFee
        });
        tx.update(groupRef, { seatsUsed: fresh.seatsUsed + 1, nextMemberNo: seq + 1, lastSeatChange: email });
      });
      toast(`Invite created. Ask ${fullName} to sign up with ${email}.`);
      ctx.reload();
    } catch (err) {
      console.error(err);
      errEl.textContent = err.code === "permission-denied"
        ? "Could not invite this email. It may already be invited to another group."
        : niceError(err);
      setBusy(button, false);
    }
  });

  // --- cancel an invite (frees the seat) ---
  el.querySelectorAll("[data-cancel]").forEach(b => b.onclick = async () => {
    const email = b.dataset.cancel;
    if (!confirm(`Cancel the invite for ${email}? Their seat becomes free.`)) return;
    setBusy(b, true, "");
    try {
      await runTransaction(db, async tx => {
        const groupRef = doc(db, "groups", g.id);
        const fresh = (await tx.get(groupRef)).data();
        tx.delete(doc(db, "invites", email));
        tx.update(groupRef, { seatsUsed: fresh.seatsUsed - 1, lastSeatChange: email });
      });
      toast("Invite cancelled.");
      ctx.reload();
    } catch (err) {
      toast(niceError(err), "danger");
      setBusy(b, false);
    }
  });

  // --- edit a member's roles and status ---
  el.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => {
    const m = members.find(x => x.uid === b.dataset.edit);
    const row = el.querySelector(`#edit-${CSS.escape(m.uid)}`);
    if (!row.classList.contains("d-none")) return row.classList.add("d-none");
    row.classList.remove("d-none");
    const isSelf = m.uid === auth.currentUser.uid;
    row.firstElementChild.innerHTML = `
      <form class="row g-2 align-items-end" data-form="${esc(m.uid)}">
        <div class="col-auto">
          <div class="form-check form-check-inline"><input class="form-check-input" type="checkbox" name="committee" id="c-${esc(m.uid)}" ${m.roles.includes("committee") ? "checked" : ""}>
            <label class="form-check-label" for="c-${esc(m.uid)}">Loan committee</label></div>
          <div class="form-check form-check-inline"><input class="form-check-input" type="checkbox" name="treasurer" id="t-${esc(m.uid)}" ${m.roles.includes("treasurer") ? "checked" : ""}>
            <label class="form-check-label" for="t-${esc(m.uid)}">Treasurer</label></div>
        </div>
        <div class="col-auto"><select class="form-select form-select-sm" name="status" ${isSelf ? "disabled" : ""}>
          <option value="active" ${m.status === "active" ? "selected" : ""}>Active</option>
          <option value="inactive" ${m.status === "inactive" ? "selected" : ""}>Inactive</option></select></div>
        <div class="col-auto"><button class="btn btn-sm btn-primary" type="submit">Save</button></div>
        ${isSelf ? `<div class="col-12 small text-muted">As lead, you can't change your own status. Avoid also being treasurer: the treasurer checks the lead's entries.</div>` : ""}
      </form>`;
    row.querySelector("form").addEventListener("submit", async e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const roles = m.roles.filter(r => r === "member" || r === "lead");
      if (f.get("committee")) roles.push("committee");
      if (f.get("treasurer")) roles.push("treasurer");
      const status = isSelf ? m.status : f.get("status");
      const btn = e.currentTarget.querySelector("button");
      setBusy(btn, true, "");
      try {
        await updateDoc(doc(db, "groups", g.id, "members", m.uid), { roles, status });
        toast("Member updated.");
        ctx.reload();
      } catch (err) {
        toast(niceError(err), "danger");
        setBusy(btn, false);
      }
    });
  });
}
