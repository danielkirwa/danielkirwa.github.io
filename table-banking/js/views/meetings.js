// List of the group's monthly meetings, and opening a new one (group lead).
import { auth, db, doc, collection, getDocs, query, orderBy, writeBatch, serverTimestamp } from "../firebase.js";
import { esc, kes, niceError, setBusy, toast, statusBadge } from "../util.js";

export async function renderMeetings(el, state, ctx) {
  const g = state.group;
  const isLead = state.member.roles.includes("lead");
  el.innerHTML = `<div class="text-muted">Loading meetings…</div>`;

  let meetings = [];
  try {
    const snap = await getDocs(query(collection(db, "groups", g.id, "meetings"), orderBy("date", "desc")));
    meetings = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    el.innerHTML = `<div class="alert alert-danger">${esc(niceError(err))}</div>`;
    return;
  }

  const open = meetings.find(m => m.status === "open");
  const closed = meetings.filter(m => m.status === "closed");
  const feesOwed = closed.filter(m => m.officeFeeStatus !== "paid").reduce((s, m) => s + (m.officeFee || 0), 0);
  const today = new Date().toISOString().slice(0, 10);

  el.innerHTML = `
  <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
    <div><h3 class="mb-0">Meetings</h3><div class="text-muted small">${esc(g.name)} · one meeting a month</div></div>
  </div>

  ${open ? `
    <div class="alert alert-primary d-flex justify-content-between align-items-center">
      <div><strong>Meeting open:</strong> ${esc(open.date)}. Record and verify payments, then close it.</div>
      <a class="btn btn-primary btn-sm" href="#/meeting/${esc(open.id)}">Go to meeting</a>
    </div>` : isLead ? `
    <div class="card mb-3"><div class="card-body">
      <h5>Open this month's meeting</h5>
      <form id="open-form" class="row g-2 align-items-end">
        <div class="col-sm-4"><label class="form-label small">Meeting date</label>
          <input class="form-control" type="date" name="date" value="${today}" required></div>
        <div class="col-sm-5"><label class="form-label small">Note (optional)</label>
          <input class="form-control" name="note" maxlength="200" placeholder="Venue, agenda…"></div>
        <div class="col-sm-3"><button class="btn btn-primary w-100" type="submit">Open meeting</button></div>
      </form>
    </div></div>` : `<div class="alert alert-light border">No meeting is open. The group lead opens each month's meeting.</div>`}

  ${feesOwed > 0 ? `<div class="alert alert-warning small">Office fees not yet confirmed as paid: <strong>${kes(feesOwed)}</strong>.</div>` : ""}

  <div class="card"><div class="card-body p-0">
    <div class="table-responsive"><table class="table mb-0">
      <thead class="table-light"><tr><th>Date</th><th>Status</th><th class="text-end">Collected</th><th class="text-end">Office fee</th><th>Fee status</th><th></th></tr></thead>
      <tbody>${meetings.length ? meetings.map(m => `
        <tr>
          <td>${esc(m.date)}</td>
          <td>${statusBadge(m.status)}</td>
          <td class="text-end">${m.totals ? kes(m.totals.total) : "–"}</td>
          <td class="text-end">${m.status === "closed" ? kes(m.officeFee) : "–"}</td>
          <td>${m.status === "closed" ? statusBadge(m.officeFeeStatus) : ""}</td>
          <td class="text-end"><a class="btn btn-sm btn-outline-primary" href="#/meeting/${esc(m.id)}">Open</a></td>
        </tr>`).join("") : `<tr><td colspan="6" class="text-center text-muted py-4">No meetings yet.</td></tr>`}
      </tbody>
    </table></div>
  </div></div>`;

  const form = el.querySelector("#open-form");
  if (form) form.addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(form);
    const date = String(f.get("date"));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return toast("Pick a date.", "warning");
    const month = date.slice(0, 7);
    if (meetings.some(m => m.date.slice(0, 7) === month) &&
        !confirm(`There is already a meeting in ${month}. Open another one anyway?`)) return;

    const btn = form.querySelector("button");
    setBusy(btn, true, "Opening…");
    try {
      const ref = doc(collection(db, "groups", g.id, "meetings"));
      const batch = writeBatch(db);
      batch.set(ref, {
        date, status: "open", note: String(f.get("note") || "").trim(),
        openedBy: auth.currentUser.uid, openedAt: serverTimestamp()
      });
      batch.update(doc(db, "groups", g.id), { openMeetingId: ref.id });
      await batch.commit();
      toast("Meeting opened.");
      location.hash = `/meeting/${ref.id}`;
      ctx.reload();
    } catch (err) {
      toast(niceError(err), "danger");
      setBusy(btn, false);
    }
  });
}
