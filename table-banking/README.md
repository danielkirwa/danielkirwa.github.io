# Table Banking App: Phase 1 + 2 (Foundation, meetings and fees)

A member-owned table banking web app for small business groups. Plain HTML + JavaScript +
Firebase (Authentication and Cloud Firestore). There is no build step, so it runs on GitHub Pages
during development and can move to Firebase Hosting later without code changes.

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
- Loans, guarantees, the loan queue and dividends are not built yet (Phase 3).
- M-Pesa payments are entered by reference and checked by a person; automatic M-Pesa confirmation (Daraja) comes later.
- Removing a member who has joined is done by marking them inactive (no delete, by design).
- Rule changes by the lead are not yet voted on; Phase 2 adds a change log and member approval.
- Phone-number sign-in (SMS) is not included; email is cheaper and needs no billing.

## Phase 3 preview (next build)
Loans: apply, 3x limit check, guarantor requests, committee approval, first-in-first-out queue,
payout by two officials, repayment schedules, and repayments recorded at meetings (counted in the office fee).

This version still runs entirely on the free Firebase plan with GitHub Pages: the security rules enforce
the money rules. Before real money goes in at scale, move the money writes to Firebase Cloud Functions
(needs the pay-as-you-go **Blaze** plan) and add automatic M-Pesa confirmation.
