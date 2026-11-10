# Santorini POS

Wholesale & retail point-of-sale and shop management system for **Santorini Enterprise, Kibabii (Bungoma)**.

**This delivery: Milestone 1 (foundation) + Milestone 2 (products & inventory).**
Read `docs/DESIGN.md` for the full technical design and roadmap.

## What works now

| Area | Features |
|---|---|
| Login & roles | Owner (email) and cashiers (username). No public sign-up. Owner creates, edits, deactivates staff, resets passwords. Per-cashier permissions. |
| Products | Categories, SKU, unlimited pack sizes per product (carton of 6 / 12 / 24 …), retail / semi-wholesale / wholesale price **per pack size**, automatic wholesale thresholds, reorder level, active/inactive, eTIMS tax band field |
| Barcodes | Several barcodes per product (item + each carton), uniqueness enforced, generate in-store EAN-13 codes (`20…`), scan anywhere in Products to open or create |
| Stock | Stored in base units. Opening stock, goods received (multi-line, with buying price → weighted average cost), damaged, expired, returns, corrections, stock-take with difference report, full movement history |
| Owner views | Stock value at cost, margins per pack size, low-stock list, activity log of every change |
| Price checker | (Sell page) scan a product, pick pack + quantity + customer type, see which price applies — tests your scanner and pricing rules before checkout is built |

Security: the browser never writes to the database. Every change goes through a Cloud Function that checks the user's permissions, runs in a transaction and writes the audit log. Buying prices are in an owner-only collection.

## Project layout

```
shared/            Pricing, units, money, barcode, costing, date logic (+ tests). The ONE place to edit these.
functions/         Cloud Functions (Node.js 22)   functions/src/shared = copy of /shared
public/            Web app (HTML + Bootstrap + JS modules)   public/js/shared = copy of /shared
scripts/           sync-shared.mjs copies /shared into both places (runs automatically on deploy)
firestore.rules    Security rules        docs/DESIGN.md   Technical design
```

## One-time setup (about 30 minutes)

You need: Node.js 22, a Google account, a card for the Firebase Blaze plan (usage at this size should stay within the free allowance; set a budget alert).

1. **Install the Firebase CLI:** `npm install -g firebase-tools` then `firebase login`
2. **Create the project** at <https://console.firebase.google.com> → Add project (e.g. `santorini-pos`). Google Analytics not needed.
3. **Upgrade to Blaze:** bottom-left "Upgrade" → Blaze. Then Google Cloud console → Billing → Budgets → create a USD 10/month alert.
4. **Firestore:** Build → Firestore Database → Create database → **Production mode** → location **`africa-south1` (Johannesburg)**. ⚠️ The location cannot be changed later. If you choose another region, also change `REGION` in `functions/src/config.js` and `FUNCTIONS_REGION` in `public/js/firebase-config.js`.
5. **Authentication:** Build → Authentication → Get started → enable **Email/Password**. Then Users → **Add user** → the owner's email + a strong password.
6. **Web app config:** Project settings → General → Your apps → `</>` (Web) → register → copy the config object into `public/js/firebase-config.js`.
7. **Project id:** put your project id in `.firebaserc`.
8. **Owner email:** copy `functions/.env.example` to `functions/.env` and set `OWNER_EMAIL` to the email from step 5.
9. **Install and deploy:**
   ```bash
   cd functions && npm install && cd ..
   npm test                 # runs the pricing/units/costing tests
   firebase deploy
   ```
   The first functions deploy can take 5–10 minutes and may ask to enable some Google APIs — say yes.
10. **Open the site** (`https://<project-id>.web.app`), sign in with the owner email. The first sign-in makes that account the owner (works only once, only for `OWNER_EMAIL`).
11. Go to **Settings** → check business details → Save. Then **Categories** → **Products** → **Staff**.

## Run locally (optional, for development)

```bash
cd functions && npm install && cd ..
npm run serve            # starts Auth, Firestore, Functions and Hosting emulators
```
Open <http://localhost:5000>. On localhost the app automatically uses the emulators. In the emulator UI (<http://localhost:4000>) → Authentication → add the owner user with the `OWNER_EMAIL` address, then sign in.

## Entering products quickly

1. Products → **Add product** (or just **scan an unknown barcode** on the Products page — a new product form opens with that barcode filled in).
2. Base unit row: e.g. `Bottle`, retail 60, semi 57, wholesale 55.
3. Add a row per carton size: `Carton (12)` holds 12, prices per carton.
4. Scan the item barcode (pack = Bottle) and the carton barcode (pack = Carton).
5. Set "wholesale from" e.g. 24 bottles. Enter opening stock and buying price. Save — the form resets for the next product.

## Hardware

- **Barcode scanner:** USB scanners work as a keyboard; no setup. Set it to send **Enter** after each scan (default on most).
- **Receipt printer** (used from Milestone 3): 80mm USB thermal, ESC/POS, auto-cutter (e.g. Xprinter XP-80 series). Install its Windows driver and set it as the default printer.

## Next: Milestone 3 — checkout

Cart with scanning, automatic tier pricing (uses `shared/pricing.js`, already tested), discounts with limits, cash / M-Pesa (manual) / bank / split, sale numbers, 80mm receipts, voids with owner approval, daily summaries per cashier, profit captured per sale line.
