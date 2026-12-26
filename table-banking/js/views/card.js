// Member ID card, issued once the registration fee is paid. Printable.
// The QR code holds only the group code and member number (nothing secret).
import { db, doc, getDoc } from "../firebase.js";
import { esc, niceError, fmtDate } from "../util.js";

export async function renderCard(el, state, ctx, gid, uid) {
  el.innerHTML = `<div class="text-muted">Loading card…</div>`;
  let m, g;
  try {
    if (gid && uid) {
      const [mSnap, gSnap] = await Promise.all([
        getDoc(doc(db, "groups", gid, "members", uid)), getDoc(doc(db, "groups", gid))
      ]);
      if (!mSnap.exists()) { el.innerHTML = `<div class="alert alert-warning">Member not found.</div>`; return; }
      m = mSnap.data(); g = gSnap.data();
    } else {
      m = state.member; g = state.group;
    }
  } catch (err) {
    el.innerHTML = `<div class="alert alert-danger">${esc(niceError(err))}</div>`;
    return;
  }

  if (m.feeStatus !== "paid") {
    el.innerHTML = `<div class="alert alert-warning auth-card">The ID card is issued after the registration fee is paid
      and confirmed by the office.</div>`;
    return;
  }

  const initials = m.fullName.split(/\s+/).filter(Boolean).map(w => w[0]).join("").slice(0, 2).toUpperCase();
  el.innerHTML = `
  <div class="text-center mb-3 no-print">
    <button class="btn btn-primary" id="btn-print-card">Print card</button>
    <a class="btn btn-outline-secondary ms-2" href="javascript:history.back()">Back</a>
  </div>
  <div class="id-card mx-auto">
    <div class="id-card-head">
      <div class="fw-semibold">TABLE BANKING</div>
      <div class="small">Member card</div>
    </div>
    <div class="id-card-body">
      <div class="id-photo">${esc(initials)}</div>
      <div class="flex-grow-1">
        <div class="id-name">${esc(m.fullName)}</div>
        <div class="id-row"><span>Member no.</span>${esc(m.memberNumber)}</div>
        <div class="id-row"><span>Group</span>${esc(g?.name || "")}</div>
        <div class="id-row"><span>Phone</span>${esc(m.phone)}</div>
        <div class="id-row"><span>Joined</span>${fmtDate(m.joinedAt)}</div>
      </div>
      <div id="qr" class="id-qr"></div>
    </div>
  </div>
  <p class="text-center small text-muted mt-3 no-print">Card size 85.6 × 54 mm. Stick a passport photo on the printed card over the initials.</p>`;

  // QR code (qrcode-generator, loaded in index.html).
  try {
    const qr = qrcode(0, "M");
    qr.addData(`TB|${g?.code || ""}|${m.memberNumber}`);
    qr.make();
    el.querySelector("#qr").innerHTML = qr.createSvgTag({ cellSize: 2, margin: 0, scalable: true });
  } catch (e) {
    el.querySelector("#qr").textContent = m.memberNumber;
  }
  el.querySelector("#btn-print-card").onclick = () => window.print();
}
