// The signed-in person's own profile: name, phone, password reset.
import { auth, db, doc, writeBatch, sendPasswordResetEmail, updateProfile } from "../firebase.js";
import { esc, normPhone, isPhone, niceError, setBusy, toast, roleBadges } from "../util.js";

export function renderProfile(el, state, ctx) {
  const user = auth.currentUser;
  const p = state.profile || {};
  const m = state.member;

  el.innerHTML = `
  <div class="card auth-card shadow-sm" style="max-width:520px"><div class="card-body p-4">
    <h4>My profile</h4>
    <div class="small text-muted mb-3">${esc(user.email)}${state.isAdmin ? " · Super Admin" : ""}</div>
    ${m ? `<p class="small mb-3">${esc(state.group?.name || "")} · Member no. ${esc(m.memberNumber)} · ${roleBadges(m.roles)}</p>` : ""}
    <form id="profile-form" novalidate>
      <div class="mb-3"><label class="form-label">Full name</label>
        <input class="form-control" name="fullName" value="${esc(m?.fullName || p.fullName || "")}" required></div>
      <div class="mb-3"><label class="form-label">Phone (M-Pesa number)</label>
        <input class="form-control" name="phone" value="${esc(m?.phone || p.phone || "")}" required></div>
      <div class="text-danger small mb-2" id="profile-error"></div>
      <button class="btn btn-primary" type="submit">Save</button>
      <button class="btn btn-outline-secondary ms-2" type="button" id="btn-reset">Change password</button>
    </form>
  </div></div>`;

  el.querySelector("#btn-reset").onclick = async e => {
    try {
      setBusy(e.currentTarget, true, "Sending…");
      await sendPasswordResetEmail(auth, user.email);
      toast("We emailed you a link to set a new password.");
    } catch (err) {
      toast(niceError(err), "danger");
    } finally {
      setBusy(e.currentTarget, false);
    }
  };

  el.querySelector("#profile-form").addEventListener("submit", async e => {
    e.preventDefault();
    const errEl = el.querySelector("#profile-error");
    errEl.textContent = "";
    const f = new FormData(e.currentTarget);
    const fullName = String(f.get("fullName")).trim();
    const phone = normPhone(f.get("phone"));
    if (fullName.length < 3) return (errEl.textContent = "Enter your full name.");
    if (!isPhone(phone)) return (errEl.textContent = "Enter a Kenyan phone number.");

    const btn = e.currentTarget.querySelector("button[type=submit]");
    setBusy(btn, true, "Saving…");
    try {
      const batch = writeBatch(db);
      if (state.profile) batch.update(doc(db, "users", user.uid), { fullName, phone });
      if (m) batch.update(doc(db, "groups", state.group.id, "members", user.uid), { fullName, phone });
      await batch.commit();
      await updateProfile(user, { displayName: fullName });
      toast("Profile saved.");
      ctx.reload();
    } catch (err) {
      errEl.textContent = niceError(err);
      setBusy(btn, false);
    }
  });
}
