// Super Admin: see every group, create groups (with their lead), suspend or reactivate.
// The Super Admin manages the platform only; there is no way here to touch group money.
import {
  auth, db, doc, getDoc, setDoc, collection, getDocs, query, where, orderBy, writeBatch, updateDoc, serverTimestamp
} from "../firebase.js";
import {
  esc, normEmail, isEmail, normPhone, isPhone, memberNumber, fmtDate, niceError, setBusy, toast,
  statCard, roleBadges
} from "../util.js";
import { DEFAULT_SETTINGS, PLATFORM_DEFAULTS } from "../defaults.js";

export async function renderAdmin(el, state, ctx) {
  el.innerHTML = `<div class="text-muted">Loading groups…</div>`;
  let groups = [];
  try {
    const snap = await getDocs(query(collection(db, "groups"), orderBy("createdAt", "desc")));
    groups = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    el.innerHTML = `<div class="alert alert-danger">${esc(niceError(err))}</div>`;
    return;
  }

  const active = groups.filter(g => g.status === "active").length;
  const seats = groups.reduce((s, g) => s + (g.seatsUsed || 0), 0);

  el.innerHTML = `
  <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
    <div><h3 class="mb-0">All groups</h3><div class="text-muted small">Super Admin</div></div>
    <div class="d-flex gap-2"><a class="btn btn-outline-primary" href="#/fees">Fees &amp; payments</a>
    <button class="btn btn-primary" id="btn-new">+ New group</button></div>
  </div>

  <div class="row g-3 mb-4">
    ${statCard("Groups", groups.length)}
    ${statCard("Active", active)}
    ${statCard("Suspended", groups.length - active)}
    ${statCard("Seats used", seats, "members + open invites")}
  </div>

  <div class="card mb-4 d-none" id="new-group-card"><div class="card-body">
    <h5>Create a group</h5>
    <p class="small text-muted">The lead gets an invite for seat 1. They sign up with this email and accept it.</p>
    <form id="new-group" class="row g-3" novalidate>
      <div class="col-md-6"><label class="form-label">Group name</label>
        <input class="form-control" name="name" required placeholder="Kibabii Business Owners"></div>
      <div class="col-md-3"><label class="form-label">Group code</label>
        <input class="form-control text-uppercase" name="code" required maxlength="8" placeholder="KBO001"></div>
      <div class="col-md-3"><label class="form-label">Location</label>
        <input class="form-control" name="location" placeholder="Bungoma"></div>
      <div class="col-md-4"><label class="form-label">Lead's full name</label>
        <input class="form-control" name="leadName" required></div>
      <div class="col-md-4"><label class="form-label">Lead's email</label>
        <input class="form-control" type="email" name="leadEmail" required></div>
      <div class="col-md-4"><label class="form-label">Lead's phone</label>
        <input class="form-control" name="leadPhone" required placeholder="07XX XXX XXX"></div>
      <div class="col-12 text-danger small" id="new-error"></div>
      <div class="col-12 d-flex gap-2">
        <button class="btn btn-primary" type="submit">Create group</button>
        <button class="btn btn-outline-secondary" type="button" id="btn-cancel">Cancel</button>
      </div>
    </form>
  </div></div>

  <div class="card"><div class="card-body p-0">
    <div class="table-responsive"><table class="table mb-0">
      <thead class="table-light"><tr>
        <th>Group</th><th>Code</th><th>Lead</th><th>Seats</th><th>Status</th><th>Created</th><th></th>
      </tr></thead>
      <tbody>
        ${groups.length ? groups.map(g => `
          <tr>
            <td><strong>${esc(g.name)}</strong><div class="small text-muted">${esc(g.location || "")}</div></td>
            <td>${esc(g.code)}</td>
            <td class="small">${esc(g.leadName || "")}<div class="text-muted">${esc(g.leadEmail)}</div></td>
            <td>${g.seatsUsed || 0} / ${g.maxMembers}</td>
            <td><span class="badge bg-${g.status === "active" ? "success" : "secondary"}">${esc(g.status)}</span></td>
            <td class="small">${fmtDate(g.createdAt)}</td>
            <td class="text-end text-nowrap">
              <button class="btn btn-sm btn-outline-primary" data-view="${esc(g.id)}">Members</button>
              <button class="btn btn-sm btn-outline-${g.status === "active" ? "danger" : "success"}"
                data-status="${esc(g.id)}" data-to="${g.status === "active" ? "suspended" : "active"}">
                ${g.status === "active" ? "Suspend" : "Reactivate"}</button>
            </td>
          </tr>
          <tr class="d-none" id="members-${esc(g.id)}"><td colspan="7" class="bg-light"></td></tr>`).join("")
        : `<tr><td colspan="7" class="text-center text-muted py-4">No groups yet. Create the first one.</td></tr>`}
      </tbody>
    </table></div>
  </div></div>`;

  // --- new group form ---
  const card = el.querySelector("#new-group-card");
  el.querySelector("#btn-new").onclick = () => card.classList.remove("d-none");
  el.querySelector("#btn-cancel").onclick = () => card.classList.add("d-none");

  const form = el.querySelector("#new-group");
  form.name.addEventListener("input", () => {
    if (form.code.dataset.touched) return;
    const initials = form.name.value.split(/\s+/).filter(Boolean).map(w => w[0]).join("").toUpperCase().slice(0, 4);
    form.code.value = initials ? initials + String(groups.length + 1).padStart(3, "0") : "";
  });
  form.code.addEventListener("input", () => { form.code.dataset.touched = "1"; });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const errEl = el.querySelector("#new-error");
    errEl.textContent = "";
    const f = new FormData(form);
    const name = String(f.get("name")).trim();
    const code = String(f.get("code")).trim().toUpperCase();
    const location = String(f.get("location") || "").trim();
    const leadName = String(f.get("leadName")).trim();
    const leadEmail = normEmail(f.get("leadEmail"));
    const leadPhone = normPhone(f.get("leadPhone"));

    if (name.length < 3) return (errEl.textContent = "Enter the group name.");
    if (!/^[A-Z0-9]{3,8}$/.test(code)) return (errEl.textContent = "Code: 3 to 8 letters or numbers.");
    if (groups.some(g => g.code === code)) return (errEl.textContent = "That code is already used.");
    if (leadName.length < 3) return (errEl.textContent = "Enter the lead's full name.");
    if (!isEmail(leadEmail)) return (errEl.textContent = "Enter the lead's email.");
    if (!isPhone(leadPhone)) return (errEl.textContent = "Enter the lead's Kenyan phone number.");

    const button = form.querySelector("button[type=submit]");
    setBusy(button, true, "Creating…");
    try {
      // Fee settings must exist before any invite (the rules check the invite's fee against them).
      const pRef = doc(db, "platform", "settings");
      let platform = (await getDoc(pRef)).data();
      if (!platform) { platform = { ...PLATFORM_DEFAULTS }; await setDoc(pRef, platform); }

      const groupRef = doc(collection(db, "groups"));
      const batch = writeBatch(db);
      batch.set(groupRef, {
        name, code, location,
        leadName, leadEmail,
        maxMembers: 20,
        seatsUsed: 1,
        nextMemberNo: 2,
        status: "active",
        ownership: "member_owned",
        settings: { ...DEFAULT_SETTINGS },
        createdAt: serverTimestamp(),
        createdBy: auth.currentUser.uid
      });
      batch.set(doc(db, "invites", leadEmail), {
        email: leadEmail,
        fullName: leadName,
        phone: leadPhone,
        groupId: groupRef.id,
        groupName: name,
        groupCode: code,
        roles: ["member", "lead"],
        memberNumber: memberNumber(code, 1),
        memberSeq: 1,
        invitedBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        registrationFee: platform.registrationFee
      });
      await batch.commit();
      toast(`Group created. Tell ${leadName} to sign up with ${leadEmail}.`);
      ctx.reload();
    } catch (err) {
      console.error(err);
      errEl.textContent = err.code === "permission-denied"
        ? "Could not create it. That email may already have a pending invite."
        : niceError(err);
      setBusy(button, false);
    }
  });

  // --- suspend / reactivate ---
  el.querySelectorAll("[data-status]").forEach(b => b.onclick = async () => {
    const to = b.dataset.to;
    if (to === "suspended" && !confirm("Suspend this group? Its members won't be able to use the app until you reactivate it.")) return;
    setBusy(b, true, "");
    try {
      await updateDoc(doc(db, "groups", b.dataset.status), { status: to, updatedAt: serverTimestamp() });
      toast(to === "active" ? "Group reactivated." : "Group suspended.");
      ctx.reload();
    } catch (err) {
      toast(niceError(err), "danger");
      setBusy(b, false);
    }
  });

  // --- view members and open invites of a group ---
  el.querySelectorAll("[data-view]").forEach(b => b.onclick = async () => {
    const row = el.querySelector(`#members-${CSS.escape(b.dataset.view)}`);
    if (!row.classList.contains("d-none")) return row.classList.add("d-none");
    row.classList.remove("d-none");
    const cell = row.firstElementChild;
    cell.innerHTML = `<span class="text-muted small">Loading…</span>`;
    try {
      const gid = b.dataset.view;
      const [mSnap, iSnap] = await Promise.all([
        getDocs(collection(db, "groups", gid, "members")),
        getDocs(query(collection(db, "invites"), where("groupId", "==", gid)))
      ]);
      const members = mSnap.docs.map(d => d.data()).sort((a, b) => a.memberNumber.localeCompare(b.memberNumber));
      const invites = iSnap.docs.map(d => d.data());
      cell.innerHTML = `
        <div class="small">
          ${members.map(m => `<div>${esc(m.memberNumber)} · ${esc(m.fullName)} · ${esc(m.email)} ${roleBadges(m.roles)}</div>`).join("")
            || "<div class='text-muted'>No one has joined yet.</div>"}
          ${invites.length ? `<div class="mt-2 text-muted">Waiting to join: ${invites.map(i => esc(i.email)).join(", ")}</div>` : ""}
        </div>`;
    } catch (err) {
      cell.innerHTML = `<span class="text-danger small">${esc(niceError(err))}</span>`;
    }
  });
}
