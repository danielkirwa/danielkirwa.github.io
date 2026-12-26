// Default rules for every new group, taken from the Table Banking App Guide.
// The group lead can change them later on the Settings screen.
export const DEFAULT_SETTINGS = {
  currency: "KES",
  savingsMode: "flexible",
  defaultSavingsTarget: 1000,       // KSh per month, each member can set their own

  borrowingMultiplier: 3,           // loan limit = 3 x eligible savings
  shortTermInterest: 10,            // % flat, once
  shortTermMonths: 1,
  longTermInterest: 12,             // % flat for the whole term
  longTermMonths: 18,
  longTermInterestMethod: "flat",
  longTermPoolCapPercentage: 40,    // max share of lendable cash in long-term loans
  maxSingleLoanPercentage: 25,      // no single loan above 25% of lendable cash

  lendingPercentage: 70,            // share of savings that can be lent
  reservePercentage: 20,            // share of net profit kept before dividends
  creditLossProvisionPercentage: 2,

  savingsDividendWeight: 80,        // dividends: 80% by average savings
  participationDividendWeight: 20,  //            20% by participation points

  boosterEnabled: true,
  boosterLimit: "2/3",              // of that month's normal saving
  boosterContributionMonths: 8,
  boosterTargetReturn: 50,          // %, a capped target, never guaranteed
  boosterPayout: "year_end",
  boosterLending: "short_term",

  latePenaltyPercentage: 5,         // % of overdue amount per month
  defaultRecoveryMonths: 3
};

// Labels and limits for the Settings form.
export const SETTINGS_FIELDS = [
  { section: "Savings" },
  { key: "defaultSavingsTarget", label: "Suggested monthly saving (KSh)", type: "number", min: 0, step: 50 },

  { section: "Loans" },
  { key: "borrowingMultiplier", label: "Borrowing limit (× eligible savings)", type: "number", min: 1, max: 5, step: 0.5 },
  { key: "shortTermInterest", label: "Short-term interest (% flat)", type: "number", min: 0, max: 30, step: 0.5 },
  { key: "shortTermMonths", label: "Short-term term (months)", type: "number", min: 1, max: 6, step: 1 },
  { key: "longTermInterest", label: "Long-term interest (% flat, whole term)", type: "number", min: 0, max: 60, step: 0.5 },
  { key: "longTermMonths", label: "Long-term term (months)", type: "number", min: 2, max: 36, step: 1 },
  { key: "longTermPoolCapPercentage", label: "Max share of cash in long-term loans (%)", type: "number", min: 0, max: 100, step: 5 },
  { key: "maxSingleLoanPercentage", label: "Max single loan (% of lendable cash)", type: "number", min: 1, max: 100, step: 1 },
  { key: "lendingPercentage", label: "Share of savings that can be lent (%)", type: "number", min: 0, max: 100, step: 5 },
  { key: "latePenaltyPercentage", label: "Late penalty (% of overdue per month)", type: "number", min: 0, max: 20, step: 0.5 },

  { section: "Profit and dividends" },
  { key: "reservePercentage", label: "Reserve kept from net profit (%)", type: "number", min: 0, max: 100, step: 5 },
  { key: "creditLossProvisionPercentage", label: "Credit-loss provision (% of loan book)", type: "number", min: 0, max: 20, step: 0.5 },
  { key: "savingsDividendWeight", label: "Dividend share by savings (%)", type: "number", min: 0, max: 100, step: 5, pair: "participationDividendWeight" },

  { section: "Booster fund" },
  { key: "boosterEnabled", label: "Booster fund on", type: "checkbox" },
  { key: "boosterLimit", label: "Booster limit (of that month's normal saving)", type: "select", options: [["1/3", "One-third"], ["2/3", "Two-thirds"]] },
  { key: "boosterContributionMonths", label: "Booster contribution months", type: "number", min: 1, max: 12, step: 1 },
  { key: "boosterTargetReturn", label: "Booster target return (%, capped)", type: "number", min: 0, max: 100, step: 5 }
];
