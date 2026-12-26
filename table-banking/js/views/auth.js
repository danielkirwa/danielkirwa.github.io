// Sign in, create account, reset password, and verify email.
import {
  auth, db, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification,
  sendPasswordResetEmail, updateProfile, signOut, doc, setDoc, serverTimestamp
} from "../firebase.js";
import { esc, normEmail, isEmail, normPhone, isPhone, niceError, setBusy, toast } from "../util.js";

export function renderAuth(el, ctx, mode = "signin") {
  const titles = { signin: "Sign in", signup: "Create your account", reset: "Reset password" };
  el.innerHTML = `
  <div class="card auth-card shadow-sm"><div class="card-body p-4">
    <h4 class="mb-1">${titles[mode]}</h4>
    <p class="text-muted small mb-4">Member-owned savings and loans for small business groups.</p>
    <form id="auth-form" novalidate>
      ${mode === "signup" ? `
        <div class="mb-3"><label class="form-label">Full name</label>
          <input class="form-control" name="fullName" required autocomplete="name"></div>
        <div class="mb-3"><label class="form-label">Phone (M-Pesa number)</label>
          <input class="form-control" name="phone" required placeholder="07XX XXX XXX" autocomplete="tel"></div>` : ""}
      <div class="mb-3"><label class="form-label">Email</label>
        <input class="form-control" type="email" name="email" required autocomplete="email"></div>
      ${mode !== "reset" ? `
        <div class="mb-3"><label class="form-label">Password</label>
          <input class="form-control" type="password" name="password" required minlength="6"
            autocomplete="${mode === "signup" ? "new-password" : "current-password"}"></div>` : ""}
      <div class="text-danger small mb-2" id="auth-error"></div>
      <button class="btn btn-primary w-100" type="submit">${titles[mode]}</button>
    </form>
    <div class="mt-3 small text-center">
      ${mode !== "signin" ? `<a href="#" data-mode="signin">Back to sign in</a>` : `
        <a href="#" data-mode="signup">Create an account</a> ·
        <a href="#" data-mode="reset">Forgot password?</a>`}
    </div>
    ${mode === "signup" ? `<p class="small text-muted mt-3 mb-0">Use the same email your group lead invited.
      You'll get a link to confirm it before you can join.</p>` : ""}
  </div></div>`;

  el.querySelectorAll("[data-mode]").forEach(a =>
    a.addEventListener("click", e => { e.preventDefault(); renderAuth(el, ctx, a.dataset.mode); }));

  const form = el.querySelector("#auth-form");
  const errorEl = el.querySelector("#auth-error");
  form.addEventListener("submit", async e => {
    e.preventDefault();
    errorEl.textContent = "";
    const f = new FormData(form);
    const email = normEmail(f.get("email"));
    const password = f.get("password");
    const button = form.querySelector("button[type=submit]");

    if (!isEmail(email)) return (errorEl.textContent = "Enter a valid email.");

    try {
      setBusy(button, true);
      if (mode === "signin") {
        await signInWithEmailAndPassword(auth, email, password);
      } else if (mode === "reset") {
        await sendPasswordResetEmail(auth, email);
        toast("Password reset link sent. Check your email.");
        renderAuth(el, ctx, "signin");
      } else {
        const fullName = String(f.get("fullName") || "").trim();
        const phone = normPhone(f.get("phone"));
        if (fullName.length < 3) throw { message: "Enter your full name." };
        if (!isPhone(phone)) throw { message: "Enter a Kenyan phone number, e.g. 0712 345 678." };
        if (!password || password.length < 6) throw { message: "Password must be at least 6 characters." };

        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(cred.user, { displayName: fullName });
        await setDoc(doc(db, "users", cred.user.uid), {
          fullName, phone, email, createdAt: serverTimestamp()
        });
        await sendEmailVerification(cred.user);
        ctx.reload();
      }
    } catch (err) {
      errorEl.textContent = niceError(err);
    } finally {
      setBusy(button, false);
    }
  });
}

export function renderVerify(el, ctx) {
  const user = auth.currentUser;
  el.innerHTML = `
  <div class="card auth-card shadow-sm"><div class="card-body p-4">
    <h4>Confirm your email</h4>
    <p>We sent a link to <strong>${esc(user.email)}</strong>. Open it, then come back and press the button below.</p>
    <p class="small text-muted">Can't find it? Check your spam folder.</p>
    <button class="btn btn-primary w-100 mb-2" id="btn-verified">I've confirmed my email</button>
    <button class="btn btn-outline-secondary w-100 mb-2" id="btn-resend">Send the link again</button>
    <button class="btn btn-link w-100" id="btn-other">Use a different account</button>
  </div></div>`;

  el.querySelector("#btn-verified").onclick = async e => {
    setBusy(e.currentTarget, true, "Checking…");
    await user.reload();
    // A fresh token is needed so the security rules see email_verified = true.
    await user.getIdToken(true);
    setBusy(e.currentTarget, false);
    if (auth.currentUser.emailVerified) ctx.reload();
    else toast("Not confirmed yet. Open the link in your email first.", "warning");
  };
  el.querySelector("#btn-resend").onclick = async e => {
    try {
      setBusy(e.currentTarget, true, "Sending…");
      await sendEmailVerification(user);
      toast("Link sent again.");
    } catch (err) {
      toast(niceError(err), "danger");
    } finally {
      setBusy(e.currentTarget, false);
    }
  };
  el.querySelector("#btn-other").onclick = () => signOut(auth);
}
