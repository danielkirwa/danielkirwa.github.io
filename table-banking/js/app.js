// App entry: watches sign-in, loads who the user is, and shows the right screen.
import {
  configured, auth, db, onAuthStateChanged, signOut, doc, getDoc
} from "./firebase.js";
import { esc, normEmail } from "./util.js";
import { renderAuth, renderVerify } from "./views/auth.js";
import { renderJoin } from "./views/join.js";
import { renderAdmin } from "./views/admin.js";
import { renderLead } from "./views/lead.js";
import { renderMember } from "./views/member.js";
import { renderSettings } from "./views/settings.js";
import { renderProfile } from "./views/profile.js";
import { renderMeetings } from "./views/meetings.js";
import { renderMeeting } from "./views/meeting.js";
import { renderFees } from "./views/fees.js";
import { renderCard } from "./views/card.js";
import { renderLoans } from "./views/loans.js";
import { renderLending } from "./views/lending.js";

const appEl = document.getElementById("app");
const navLinks = document.getElementById("nav-links");
const navUser = document.getElementById("nav-user");

// Everything we know about the signed-in person.
export const state = {
  user: null,      // Firebase auth user
  profile: null,   // users/{uid}
  isAdmin: false,  // admins/{uid} exists
  group: null,     // groups/{groupId} (with id)
  member: null,    // groups/{groupId}/members/{uid}
  invite: null,    // invites/{email} if not yet in a group
  platform: null   // platform/settings: fees set by the Super Admin
};

const ctx = { reload: loadAndRender, go };

function go(route) {
  if (location.hash === "#" + route) render();
  else location.hash = route;
}

if (!configured) {
  appEl.innerHTML = `<div class="alert alert-warning auth-card">
    <h5>Firebase is not set up yet</h5>
    <p class="mb-0">Open <code>js/firebase-config.js</code> and paste your Firebase project's web config.
    The README explains each step.</p></div>`;
} else {
  onAuthStateChanged(auth, user => {
    state.user = user;
    loadAndRender();
  });
  window.addEventListener("hashchange", render);
}

async function loadAndRender() {
  const user = auth.currentUser;
  Object.assign(state, { user, profile: null, isAdmin: false, group: null, member: null, invite: null, platform: null });

  if (!user) return render();
  if (!user.emailVerified) return render();

  appEl.innerHTML = `<div class="text-center text-muted py-5">Loading your account…</div>`;
  try {
    const [adminSnap, profileSnap, platformSnap] = await Promise.all([
      getDoc(doc(db, "admins", user.uid)),
      getDoc(doc(db, "users", user.uid)),
      getDoc(doc(db, "platform", "settings"))
    ]);
    state.isAdmin = adminSnap.exists();
    state.platform = platformSnap.exists() ? platformSnap.data() : null;
    state.profile = profileSnap.exists() ? profileSnap.data() : null;

    const groupId = state.profile?.groupId;
    if (groupId) {
      const [groupSnap, memberSnap] = await Promise.all([
        getDoc(doc(db, "groups", groupId)),
        getDoc(doc(db, "groups", groupId, "members", user.uid))
      ]);
      if (groupSnap.exists()) state.group = { id: groupSnap.id, ...groupSnap.data() };
      if (memberSnap.exists()) state.member = memberSnap.data();
    } else {
      const inviteSnap = await getDoc(doc(db, "invites", normEmail(user.email)));
      if (inviteSnap.exists()) state.invite = inviteSnap.data();
    }
  } catch (err) {
    console.error(err);
    appEl.innerHTML = `<div class="alert alert-danger">Could not load your account: ${esc(err.message)}</div>`;
    return;
  }
  render();
}

function roles() { return state.member?.roles || []; }
function isLead() { return roles().includes("lead"); }
function isOfficial() { return roles().some(r => ["lead", "committee", "treasurer"].includes(r)); }

function defaultRoute() {
  if (state.isAdmin && !state.member) return "/admin";
  if (isLead()) return "/group";
  if (state.member) return "/me";
  if (state.isAdmin) return "/admin";
  return "/join";
}

function render() {
  renderNav();
  const user = state.user;
  if (!user) return renderAuth(appEl, ctx);
  if (!user.emailVerified) return renderVerify(appEl, ctx);

  let route = location.hash.replace(/^#/, "") || "/";
  if (route === "/") route = defaultRoute();

  const suspended = state.group && state.group.status !== "active";
  if (suspended && !state.isAdmin && route !== "/profile") {
    appEl.innerHTML = `<div class="alert alert-warning">Your group <strong>${esc(state.group.name)}</strong>
      is suspended. Contact the platform administrator.</div>`;
    return;
  }

  // Routes with an id: /meeting/<id>, /card, /card/<groupId>/<uid>
  const parts = route.split("/").filter(Boolean);
  if (parts[0] === "meeting" && parts[1])
    return isOfficial() ? renderMeeting(appEl, state, ctx, parts[1]) : go(defaultRoute());
  if (parts[0] === "card") {
    if (parts[1] && parts[2]) return (state.isAdmin || isOfficial()) ? renderCard(appEl, state, ctx, parts[1], parts[2]) : go(defaultRoute());
    return state.member ? renderCard(appEl, state, ctx) : go(defaultRoute());
  }

  switch (route) {
    case "/meetings":
      return isOfficial() ? renderMeetings(appEl, state, ctx) : go(defaultRoute());
    case "/loans":
      return state.member ? renderLoans(appEl, state, ctx) : go(defaultRoute());
    case "/lending":
      return isOfficial() ? renderLending(appEl, state, ctx) : go(defaultRoute());
    case "/fees":
      return state.isAdmin ? renderFees(appEl, state, ctx) : go(defaultRoute());
    case "/admin":
      return state.isAdmin ? renderAdmin(appEl, state, ctx) : go(defaultRoute());
    case "/group":
      return isOfficial() ? renderLead(appEl, state, ctx) : go(defaultRoute());
    case "/me":
      return state.member ? renderMember(appEl, state, ctx) : go(defaultRoute());
    case "/settings":
      return state.group ? renderSettings(appEl, state, ctx) : go(defaultRoute());
    case "/profile":
      return renderProfile(appEl, state, ctx);
    case "/join":
      return state.member ? go(defaultRoute()) : renderJoin(appEl, state, ctx);
    default:
      return go(defaultRoute());
  }
}

function renderNav() {
  const user = state.user;
  if (!user || !user.emailVerified) {
    navLinks.innerHTML = "";
    navUser.innerHTML = "";
    return;
  }
  const route = location.hash.replace(/^#/, "") || defaultRoute();
  const link = (r, label) =>
    `<a class="nav-link ${route === r ? "active" : ""}" href="#${r}">${label}</a>`;

  let links = "";
  if (state.isAdmin) links += link("/admin", "All groups") + link("/fees", "Fees");
  if (isOfficial()) links += link("/group", "My group") + link("/meetings", "Meetings") + link("/lending", "Lending");
  if (state.member) links += link("/me", "My account") + link("/loans", "My loans");
  if (state.group) links += link("/settings", "Rules");
  navLinks.innerHTML = links;

  const name = state.member?.fullName || state.profile?.fullName || user.email;
  navUser.innerHTML = `
    <a class="small text-decoration-none d-none d-sm-inline" href="#/profile">${esc(name)}</a>
    <button class="btn btn-sm btn-outline-secondary" id="btn-signout">Sign out</button>`;
  document.getElementById("btn-signout").onclick = () => signOut(auth).then(() => { location.hash = ""; });
}
