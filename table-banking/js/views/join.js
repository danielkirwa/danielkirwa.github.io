// Shown to a signed-in person who is not in a group yet: accept an invite, or wait for one.
import { auth, db, doc, getDoc, setDoc, writeBatch, serverTimestamp } from "../firebase.js";
import { esc, normEmail, niceError, setBusy, roleBadges, toast } from "../util.js";

export function renderJoin(el, state, ctx) {
  const user = auth.currentUser;
  const inv = state.invite;

  if (!inv) {
    el.innerHTML = `
    <div class="card auth-card shadow-sm"><div class="card-body p-4">
      <h4>No group yet</h4>
      <p>Your account <strong>${esc(user.email)}</strong> is not in a table banking group.</p>
      <p class="text-muted">Ask your group lead to invite this exact email address, then press the button below.</p>
      <button class="btn btn-primary w-100" id="btn-check">Check for my invite</button>
    </div></div>`;
    el.querySelector("#btn-check").onclick = () => ctx.reload();
    return;
  }

  el.innerHTML = `
  <div class="card auth-card shadow-sm"><div class="card-body p-4">
    <h4>You're invited</h4>
    <p class="mb-1">Group: <strong>${esc(inv.groupName)}</strong> (${esc(inv.groupCode)})</p>
    <p class="mb-1">Your member number: <strong>${esc(inv.memberNumber)}</strong></p>
    <p>Your role: ${roleBadges(inv.roles)}</p>
    <div class="form-check mb-3">
      <input class="form-check-input" type="checkbox" id="agree">
      <label class="form-check-label small" for="agree">I agree to follow this group's rules and constitution,
        and I understand my savings and loans are recorded in this app.</label>
    </div>
    <button class="btn btn-primary w-100" id="btn-accept" disabled>Join the group</button>
  </div></div>`;

  const agree = el.querySelector("#agree");
  const btn = el.querySelector("#btn-accept");
  agree.onchange = () => { btn.disabled = !agree.checked; };

  btn.onclick = async () => {
    setBusy(btn, true, "Joining…");
    try {
      const email = normEmail(user.email);
      // Make sure the profile exists (normally created at sign-up).
      let profile = state.profile;
      if (!profile) {
        profile = { fullName: user.displayName || inv.fullName || email, phone: inv.phone || "", email, createdAt: serverTimestamp() };
        await setDoc(doc(db, "users", user.uid), profile);
      }

      // Suggested saving from the group's rules.
      let savingsTarget = 1000;
      const g = await getDoc(doc(db, "groups", inv.groupId));
      if (g.exists()) savingsTarget = g.data().settings?.defaultSavingsTarget ?? 1000;

      // One batch: create membership, link profile to group, use up the invite.
      const batch = writeBatch(db);
      batch.set(doc(db, "groups", inv.groupId, "members", user.uid), {
        uid: user.uid,
        fullName: profile.fullName,
        email,
        phone: profile.phone || inv.phone || "",
        memberNumber: inv.memberNumber,
        roles: inv.roles,
        status: "active",
        joinedAt: serverTimestamp(),
        savingsTarget
      });
      batch.update(doc(db, "users", user.uid), { groupId: inv.groupId });
      batch.delete(doc(db, "invites", email));
      await batch.commit();

      toast(`Welcome to ${inv.groupName}!`);
      location.hash = "";
      ctx.reload();
    } catch (err) {
      console.error(err);
      toast(niceError(err), "danger");
      setBusy(btn, false);
    }
  };
}
