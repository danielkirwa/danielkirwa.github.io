// Loan maths shared by every screen. Pure functions: no Firebase, easy to test.
// Money is whole shillings. Dates are "YYYY-MM-DD" strings.
import { DEFAULT_SETTINGS } from "./defaults.js";

export const LOAN_STATUS = {
  pending_guarantor: "Waiting for guarantor",
  guarantor_declined: "Guarantor declined",
  pending_committee: "Waiting for committee",
  declined: "Declined",
  queued: "In the queue",
  payout_pending: "Payout being confirmed",
  active: "Active",
  repaid: "Repaid",
  cancelled: "Cancelled"
};

// Loans that still hold a guarantor's savings or count against the borrower's limit.
export const OPEN_STATUSES = ["pending_guarantor", "pending_committee", "queued", "payout_pending", "active"];

export function settingsOf(group) {
  return { ...DEFAULT_SETTINGS, ...(group?.settings || {}) };
}

export function localDate(d = new Date()) {
  const z = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

// Same day k months later; clamps to the month's last day (31 Jan + 1 month = 28/29 Feb).
export function addMonths(dateStr, k) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + k, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const z = n => String(n).padStart(2, "0");
  return `${first.getUTCFullYear()}-${z(first.getUTCMonth() + 1)}-${z(Math.min(d, last))}`;
}

export function daysBetween(a, b) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

// Terms for a new loan under the group's current rules. Flat interest, charged in full.
export function loanTerms(amount, type, s) {
  const P = Math.round(Number(amount) || 0);
  const interestRate = type === "short" ? s.shortTermInterest : s.longTermInterest;
  const months = type === "short" ? s.shortTermMonths : s.longTermMonths;
  const interest = Math.round(P * interestRate / 100);
  return { type, amount: P, interestRate, months, interest, totalDue: P + interest };
}

// Re-work interest for a loan whose amount changed (partial payout); the rate never changes.
export function retermed(loan, newAmount) {
  const interest = Math.round(newAmount * loan.interestRate / 100);
  return { amount: newAmount, interest, totalDue: newAmount + interest };
}

// Equal monthly instalments; the last one absorbs rounding so they add up exactly.
export function instalmentAmounts(totalDue, months) {
  if (months <= 1) return [totalDue];
  let regular = Math.ceil(totalDue / months);
  let last = totalDue - regular * (months - 1);
  if (last <= 0) { regular = Math.floor(totalDue / months); last = totalDue - regular * (months - 1); }
  return [...Array(months - 1).fill(regular), last];
}

export function schedule(loan) {
  if (!loan.disbursedDate) return [];
  return instalmentAmounts(loan.totalDue, loan.months)
    .map((amount, i) => ({ no: i + 1, due: addMonths(loan.disbursedDate, i + 1), amount }));
}

// Where a loan stands on a date.
//   paid       = verified repayments for this loan
//   penalties  = late penalties charged so far
// Payments cover the schedule first (interest share first, then principal); penalties are
// added to the balance and must be cleared before the loan closes.
export function loanPosition(loan, paid, penalties, asOf) {
  const sched = schedule(loan);
  const towardSchedule = Math.min(paid, loan.totalDue);
  let cum = 0, dueSoFar = 0, overdueSince = null, next = null;
  for (const inst of sched) {
    cum += inst.amount;
    if (inst.due <= asOf) dueSoFar = cum;
    if (cum > towardSchedule) {
      if (!next) next = { no: inst.no, due: inst.due, amount: cum - towardSchedule < inst.amount ? cum - towardSchedule : inst.amount };
      if (inst.due <= asOf && !overdueSince) overdueSince = inst.due;
    }
  }
  const overdue = Math.max(0, dueSoFar - towardSchedule);
  const outstanding = Math.max(0, loan.totalDue + penalties - paid);
  const interestPaid = Math.min(towardSchedule, loan.interest);
  const principalPaid = Math.min(towardSchedule - interestPaid, loan.amount);
  const penaltyPaid = Math.max(0, paid - loan.totalDue);
  return {
    paid, penalties, outstanding, overdue, overdueSince,
    daysOverdue: overdueSince ? daysBetween(overdueSince, asOf) : 0,
    next, payoff: outstanding,
    interestPaid, principalPaid, penaltyPaid,
    principalLeft: loan.amount - principalPaid
  };
}

export function latePenalty(overdue, s) {
  return overdue > 0 ? Math.round(overdue * s.latePenaltyPercentage / 100) : 0;
}

// Totals per loan from verified repayment entries and penalty charges.
export function paymentsByLoan(entries) {
  const m = {};
  for (const e of entries) if (e.type === "loan_repayment" && e.status === "verified" && e.loanId)
    m[e.loanId] = (m[e.loanId] || 0) + e.amount;
  return m;
}
export function penaltiesByLoan(charges) {
  const m = {};
  for (const c of charges) m[c.loanId] = (m[c.loanId] || 0) + c.amount;
  return m;
}

// The group's money picture, for officials (who can read every entry and loan).
export function groupFinance({ entries, loans, meetings, charges = [] }, s, asOf = localDate()) {
  const v = entries.filter(e => e.status === "verified");
  const sum = t => v.filter(e => e.type === t).reduce((a, e) => a + e.amount, 0);
  const savings = sum("savings"), booster = sum("booster"), repayments = sum("loan_repayment"), fines = sum("fine");
  const collections = savings + booster + repayments + fines;

  const paid = paymentsByLoan(entries), pens = penaltiesByLoan(charges);
  let disbursed = 0, loanBook = 0, longBook = 0, overdueTotal = 0, overdueCount = 0, interestCollected = 0, penaltiesCollected = 0;
  for (const l of loans) {
    if (l.status === "payout_pending") {          // money already handed over, waiting for the 2nd official
      disbursed += l.payout?.amount || 0;
      loanBook += l.payout?.amount || 0;
      if (l.type === "long") longBook += l.payout?.amount || 0;
    }
    if (l.status === "active" || l.status === "repaid") {
      disbursed += l.amount;
      const p = loanPosition(l, paid[l.id] || 0, pens[l.id] || 0, asOf);
      interestCollected += p.interestPaid;
      penaltiesCollected += p.penaltyPaid;
      if (l.status === "active") {
        loanBook += p.principalLeft;
        if (l.type === "long") longBook += p.principalLeft;
        if (p.overdue > 0) { overdueTotal += p.overdue; overdueCount += 1; }
      }
    }
  }
  const officeFees = meetings.filter(m => m.status === "closed").reduce((a, m) => a + (m.officeFee || 0), 0);
  const cash = collections - disbursed - officeFees;
  const pool = savings + booster;
  const lendable = Math.floor(pool * s.lendingPercentage / 100);
  const lendRoom = Math.max(0, lendable - loanBook);
  const maxSingle = Math.floor(lendable * s.maxSingleLoanPercentage / 100);
  const longRoom = Math.max(0, Math.floor(lendable * s.longTermPoolCapPercentage / 100) - longBook);
  return {
    savings, booster, repayments, fines, collections, disbursed, officeFees, cash,
    pool, lendable, loanBook, longBook, lendRoom, maxSingle, longRoom,
    overdueTotal, overdueCount, interestCollected, penaltiesCollected,
    payable: Math.max(0, Math.min(cash, lendRoom))
  };
}

// What one member may borrow now.
//   savings  = their verified savings (booster not included)
//   pledged  = their savings held as guarantees for other people's open loans
//   owed     = what they still owe on active loans + amounts of their loans still in progress
//   summary  = group.summary written at each meeting close (maxSingle, longRoom)
export function borrowingLimit({ savings, pledged, owed }, s, summary, type) {
  const eligible = Math.max(0, savings - pledged);
  const personal = Math.max(0, eligible * s.borrowingMultiplier - owed);
  let limit = personal;
  const reasons = [`${s.borrowingMultiplier}× eligible savings, minus what you owe: KSh ${personal.toLocaleString("en-KE")}`];
  if (summary) {
    if (summary.maxSingle < limit) { limit = summary.maxSingle; reasons.push(`group's largest single loan: KSh ${summary.maxSingle.toLocaleString("en-KE")}`); }
    if (type === "long" && summary.longRoom < limit) { limit = summary.longRoom; reasons.push(`room left for long-term loans: KSh ${summary.longRoom.toLocaleString("en-KE")}`); }
  }
  return { eligible, personal, limit: Math.max(0, Math.floor(limit)), reasons };
}

// Guarantee: the part of the loan not covered by the borrower's own eligible savings.
export function guaranteeNeeded(amount, borrowerEligible) {
  return Math.max(0, amount - borrowerEligible);
}

// How much more one member can guarantee.
export function guaranteeCapacity({ savings, pledged, owed }, s) {
  const eligible = Math.max(0, savings - pledged);
  return Math.max(0, eligible * s.borrowingMultiplier - owed);
}

// Split a guarantee in proportion when a loan is paid out in part.
export function splitGuarantee(guarantee, paidPart, fullAmount) {
  const first = Math.round(guarantee * paidPart / fullAmount);
  return [first, guarantee - first];
}

// Queue order: first approved, first paid (split remainders keep their original place).
export function queueOrder(loans) {
  return loans.filter(l => l.status === "queued" || l.status === "payout_pending")
    .sort((a, b) => (a.queuedAt?.seconds ?? 0) - (b.queuedAt?.seconds ?? 0)
      || (a.queuedAt?.nanoseconds ?? 0) - (b.queuedAt?.nanoseconds ?? 0));
}

// What members can read about the group's lending room (stored on the group doc).
export function buildSummary(fin, loans) {
  return {
    pool: fin.pool, lendable: fin.lendable, loanBook: fin.loanBook, longBook: fin.longBook,
    maxSingle: fin.maxSingle, longRoom: fin.longRoom, cash: fin.cash,
    queue: queueOrder(loans).map(l => l.id)
  };
}

// Per-loan summary that the borrower and the guarantor can read.
export function loanSummary(position, asOf) {
  return {
    paid: position.paid, outstanding: position.outstanding, overdue: position.overdue,
    overdueSince: position.overdueSince, daysOverdue: position.daysOverdue, penalties: position.penalties,
    nextDue: position.next ? position.next.due : null, nextAmount: position.next ? position.next.amount : 0, asOf
  };
}
