// Shared data layer for the public site and the admin page.
import { firebaseConfig } from "./firebase-config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
let fb = null;

export const firebaseEnabled = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

export async function getFirebase() {
  if (!firebaseEnabled) return null;
  if (fb) return fb;
  const [appMod, fsMod, authMod] = await Promise.all([
    import(SDK + "firebase-app.js"),
    import(SDK + "firebase-firestore.js"),
    import(SDK + "firebase-auth.js")
  ]);
  const app = appMod.initializeApp(firebaseConfig);
  fb = { app, db: fsMod.getFirestore(app), auth: authMod.getAuth(app), fs: fsMod, authMod };
  return fb;
}

export async function loadDefaults() {
  const res = await fetch("content.json", { cache: "no-store" });
  if (!res.ok) throw new Error("content.json could not be loaded");
  return res.json();
}

// Live content: Firestore document site/content, falling back to content.json.
export async function loadContent() {
  const defaults = await loadDefaults();
  try {
    const f = await getFirebase();
    if (!f) return defaults;
    const snap = await f.fs.getDoc(f.fs.doc(f.db, "site", "content"));
    if (snap.exists()) return { ...defaults, ...snap.data() };
  } catch (err) {
    console.warn("Using content.json because Firestore was unavailable:", err);
  }
  return defaults;
}

export async function saveContent(content) {
  const f = await getFirebase();
  if (!f) throw new Error("Firebase is not configured yet (see assets/js/firebase-config.js).");
  await f.fs.setDoc(f.fs.doc(f.db, "site", "content"), { ...content, updatedAt: new Date().toISOString() });
}

export async function sendMessage({ name, email, message }) {
  const f = await getFirebase();
  if (!f) return false;
  await f.fs.addDoc(f.fs.collection(f.db, "messages"), {
    name: String(name).slice(0, 120),
    email: String(email).slice(0, 200),
    message: String(message).slice(0, 4000),
    createdAt: f.fs.serverTimestamp()
  });
  return true;
}
