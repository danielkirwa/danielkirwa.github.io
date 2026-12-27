# Table Banking App: Phases 1–3 (foundation, meetings and fees, loans)

A member-owned table banking web app for small business groups. Plain HTML + JavaScript +
Firebase (Authentication and Cloud Firestore). There is no build step, so it runs on GitHub Pages
during development and can move to Firebase Hosting later without code changes.

## Upgrading to Phase 3 (loans)
1. Replace all files in your GitHub repo (keep your own `js/firebase-config.js`).
2. Firestore > **Rules**: paste the new `firestore.rules` and **Publish**. Loans are blocked until you do.
3. As group lead, open **Rules** and check the new loan settings: committee approvals needed (2),
   alert guarantor after (30 days), late penalty (5%), largest single loan (25%), long-term cap (40%).
   For a small test group, raise **Max single loan** and **Share of savings that can be lent** so test loans fit.
4. Hard-refresh the page (Ctrl+Shift+R).

## Recording payments at a meeting (one member at a time)
Pick a member (dropdown or the name buttons; ✓ = savings already recorded today). One form shows
**Savings** (pre-filled with their monthly commitment), **Booster** (with the live limit), a line for each
active **loan**, and **Fine** with a reason. One payment method and one M-Pesa code can cover all lines.
Save once: each line becomes its own payment for verification. If savings or booster were already
recorded today, the box starts empty and adding more needs the "extra" tick, so double entries can't
happen by accident. After saving, the form jumps to the next member who hasn't paid.

## What Phase 3 adds: loans

| Step | Who | What happens |
| --- | --- | --- |
| Apply | Member (**My loans**) | Picks short or long, amount, purpose and a guarantor. The app checks the limit: 3× eligible savings minus what they owe, the group's largest single loan, and (long-term) the long-term cap |
| Guarantee | The chosen guarantor | Accepts or declines. Guarantee = the part of the loan above the borrower's own savings. Accepting holds that much of the guarantor's capacity |
| Approve | Committee (**Lending**) | Each committee member approves once; never their own loan. After the set number of approvals (default 2) the loan joins the queue |
| Queue | Everyone | First approved, first paid. Members see their queue position |
| Payout | Treasurer or lead records it; a **different** official confirms | Only the first loan in the queue can be paid. If cash is short, pay part (borrower must agree): the rest stays first in the queue |
| Repay | At meetings | Pick the member; their active loans appear with buttons for this month's payment, the overdue amount, or **Clear whole loan**. Repayments count in the 1% office fee |
| Close meeting | Lead | Adds a **late penalty** (5% of the overdue amount) to every loan still overdue, updates each loan's balance, closes loans fully paid, refreshes members' limits and queue positions |

Rules decided for this group:
- Interest is flat and always charged in full. Clearing a loan early is allowed (pay everything left at once), but it does not reduce the interest.
- Payments cover the schedule first; penalties are added to the balance and must be paid before the loan closes.
- The guarantor sees an alert on their dashboard once the loan is 30 days overdue.
- Every loan setting (rates, months, caps, penalty, approvals) is adjustable in **Rules**. Changes apply to new loans only.

## Phase 3 test plan (use your Santorini group)
Before starting, as Alice in **Rules**: set *Max single loan* to 100% and *Share of savings that can be lent* to 100%, save.
1. **Member one** > My loans: apply short-term KSh 1,500, guarantor Member two. *Expected:* "Waiting for guarantor".
2. **Member two** > My loans: accept the guarantee (dashboard also shows the request).
3. **Committee One** > Lending: approve. **Committee Two**: approve. *Expected:* loan moves to the queue.
4. Committee One tries to approve Committee One's own loan (apply one as Committee One first): no buttons.
5. **Pesa** > Lending: record payout KSh 1,000 only, tick "borrower agreed". *Expected:* payout waiting for confirmation.
6. **Alice** confirms. *Expected:* active loan KSh 1,000 (repay 1,100) and a new queued loan of KSh 500 first in the queue.
7. Pesa tries to confirm his own payout: no button.
8. Open a meeting. Pick Member one, press **Clear whole loan** (KSh 1,100) on the loan line, add savings, save. Verify both, close.
   *Expected:* loan shows Repaid; office fee includes the 1,100.
9. Late penalty: in Firestore console, edit an active loan's `disbursedDate` to two months ago, then open and close a meeting
   without paying. *Expected:* close message lists a 5% penalty; borrower sees "days late"; after 30 days overdue the guarantor sees an alert.
10. A member tries to borrow above their limit: *Expected:* error with the limit shown.

## Upgrading from Phase 1 (do these in order)
1. Replace all the files in your GitHub repo with these ones (keep your own `js/firebase-config.js`).
2. Firestore > **Rules**: paste the new `firestore.rules` and **Publish**.
3. Sign in as Super Admin, open **Fees**, check the settings (KSh 1,000 registration, 1% office fee,
   KSh 3,000 cap), add your **M-Pesa paybill/till**, and press **Save fee settings**.
   Until the fee settings exist, nobody can send invites.
4. Invites sent before this upgrade have no fee attached: the lead cancels and re-sends them.
5. Members who joined in Phase 1 show "Reg. fee: pending"; mark them paid on the Fees page.
6. Each group lead sets **Rules > Savings year starts (month)** so the booster window (months 1–8) works.

## What Phase 2 adds

| Who | Can do |
| --- | --- |
| Group lead | Open the monthly meeting (one at a time), record payments, close the meeting when every payment is checked |
| Treasurer | Record payments; verify or reject payments someone else recorded; report the office fee payment |
| Committee member | Verify or reject payments someone else recorded |
| Member | See verified savings, booster and fines, payments waiting for checking, and a printable payment log; see the registration fee status and their ID card once paid |
| Super Admin | Set registration fee, office fee % and cap, paybill; confirm or reject office fee payments; **Check** any meeting's fee against its entries; mark registration fees paid; print ID cards |

**Money rules built in**
- Every payment starts as *pending*. Someone **other than the person who recorded it** (treasurer or committee) verifies or rejects it. Payments can never be edited or deleted: a mistake is rejected and recorded again.
- Only verified payments count toward balances, group totals and the office fee.
- Booster: only in months 1 to 8 of the savings year, only after that month's normal saving, and at most the group's limit (default two-thirds) of that month's saving.
- A meeting can only close when nothing is waiting for verification. After closing, nothing in it can change.
- **Office fee** = 1% of everything verified at the meeting (savings + booster + loan repayments + fines), rounded to the shilling, maximum KSh 3,000, no minimum. The security rules recheck this sum when the meeting closes, so the fee cannot be typed in by hand.
- The office fee is paid from group funds to your paybill (account = group code). The group reports the M-Pesa code; you confirm it.
- **Registration fee** is locked on each invite when it is sent; changing it later affects new invites only. Members can join before paying; their ID card appears once you mark the fee paid.
- Loan repayments will be recorded from the Loans screen in Phase 3; they already count in the fee formula.

## What Phase 1 does

| Who | Can do |
| --- | --- |
| Anyone | Create an account (name, phone, email, password), confirm email, sign in, reset password |
| Super Admin | See all groups; create a group together with its lead's invite; suspend or reactivate groups; view members and open invites |
| Group lead | Invite members (max 20 seats, lead included); cancel invites; set roles (loan committee, treasurer); mark members inactive; edit group rules |
| Committee / treasurer | See the group screen and member list (read only) |
| Member | Accept an invite; see their dashboard (savings, limit, loans, dividends: KSh 0 until Phase 2); set monthly savings commitment; loan calculator; edit profile; read group rules |

Money (savings, loans, ledger, M-Pesa) starts in Phase 2.

## Files

```
index.html              page shell (Bootstrap from CDN)
css/style.css
js/firebase-config.js   <- paste your Firebase config here
js/firebase.js          Firebase SDK (from Google's CDN)
js/app.js               sign-in state + routing (#/admin, #/group, #/me, #/settings, #/profile)
js/defaults.js          default group rules (from the guide)
js/util.js              helpers
js/views/*.js           auth, join, admin, lead, member, settings, profile screens
firestore.rules         security rules: THIS is what protects the data
firebase.json           for Firebase CLI / Hosting later
```

## Setup (about 20 minutes)

### 1. Create the Firebase project
1. Go to https://console.firebase.google.com and click **Add project**. Google Analytics is optional.
2. **Build > Authentication > Get started > Sign-in method**: enable **Email/Password**.
3. **Build > Firestore Database > Create database**: choose a location (for Kenya, `europe-west1`
   or another nearby region), start in **production mode**.
4. **Project settings (gear) > General > Your apps > Web (`</>`)**: register an app (no Hosting needed yet).
   Copy the `firebaseConfig` values into `js/firebase-config.js`.

### 2. Publish the security rules
Firestore > **Rules** tab: delete what's there, paste the whole of `firestore.rules`, click **Publish**.
Without this step every read and write is blocked.

### 3. Put it on GitHub Pages
1. Create a GitHub repository (for example `table-banking`) and upload all these files, keeping folders.
2. Repository **Settings > Pages**: Source = *Deploy from a branch*, Branch = `main`, folder `/ (root)`. Save.
3. After a minute your site is at `https://<your-username>.github.io/table-banking/`.
4. Back in Firebase: **Authentication > Settings > Authorized domains > Add domain**:
   `<your-username>.github.io`. (Sign-in and email links fail without this.)

To test on your own computer instead: run `npx serve .` or `python -m http.server 8000` in this folder
and open `http://localhost:8000` (localhost is already authorized). Opening `index.html` by double-click
will not work, because browsers block JavaScript modules from `file://`.

### 4. Make yourself Super Admin
1. Open the site, **Create an account**, and confirm your email.
2. Firebase console > **Authentication > Users**: copy your **User UID**.
3. Firestore > **Start collection** `admins` > Document ID = your UID > add any field, e.g. `name` (string) = your name. Save.
4. Reload the site and sign in: you now see **All groups**.

Only the console can create Super Admins; the rules block it from the app.

### 5. Try the full flow
1. As Super Admin, **+ New group**: name, code (e.g. `KBO001`), lead's name, email and phone.
2. The lead creates an account with that same email, confirms it, and presses **Join the group**.
3. The lead invites members (and sets a treasurer and at least two loan committee members).
4. Each member signs up with their invited email, confirms it, and joins.

Use different browsers or a private window to be signed in as several people at once.

## How the data is organised

```
admins/{uid}                          Super Admins (console only)
users/{uid}                           fullName, phone, email, groupId (set once on joining)
invites/{email}                       groupId, roles, memberNumber, ...   (deleted when claimed)
groups/{groupId}                      name, code, status, maxMembers=20, seatsUsed, nextMemberNo, settings{...}
groups/{groupId}/members/{uid}        fullName, phone, email, memberNumber, roles[], status, savingsTarget,
                                      registrationFee, feeStatus (pending|paid), feeRef
groups/{groupId}/meetings/{id}        date, status (open|closed), totals{savings,booster,loan_repayment,fine,total},
                                      officeFee, officeFeePercent, officeFeeCap, officeFeeStatus (unpaid|reported|paid|rejected)
groups/{groupId}/entries/{id}         meetingId, memberId, type, amount (whole KSh), method, ref,
                                      status (pending|verified|rejected), recordedBy, verifiedBy
platform/settings                     registrationFee, officeFeePercent, officeFeeCap, paybill, paybillName
```

Key safety rules (enforced in `firestore.rules`, not just hidden buttons):
- A group can never go over 20 seats. Each invite takes a seat in the same write; cancelling frees it.
- Joining needs a **confirmed** email that matches the invite, so nobody can claim someone else's seat.
- Nobody can make themselves lead, add a second lead, or change their own roles through the app.
- One account belongs to one group.
- The Super Admin can suspend groups but has no write access to members or (later) money.
- Group members cannot see other groups; ordinary members see only their own record.

## Known limits
- Dividends, booster payout and year-end share-out are not built yet (Phase 4).
- Penalties are added once per meeting closed; opening two meetings in one month charges twice.
- Firestore allows 20 document lookups per batch: a single meeting close can safely charge penalties on about 15 loans at once.
- M-Pesa payments are entered by reference and checked by a person; automatic M-Pesa confirmation (Daraja) comes later.
- Removing a member who has joined is done by marking them inactive (no delete, by design).
- Rule changes by the lead are not yet voted on; Phase 2 adds a change log and member approval.
- Phone-number sign-in (SMS) is not included; email is cheaper and needs no billing.

## Phase 4 preview (next build)
Year-end: profit, 20% reserve, dividends (80% by average savings, 20% by participation points),
booster payout (principal + earned return, capped at 50%), member exits, and printable reports.

This version still runs entirely on the free Firebase plan with GitHub Pages: the security rules enforce
the money rules. Before real money goes in at scale, move the money writes to Firebase Cloud Functions
(needs the pay-as-you-go **Blaze** plan) and add automatic M-Pesa confirmation.
