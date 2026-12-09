/** Input limits and currencies, defined once for the form, the share-link parser and the exports. */
export const BUDGET_MIN = 500;
export const BUDGET_MAX = 10_000_000;
export const GUESTS_MIN = 1;
export const GUESTS_MAX = 5000;

export const CURRENCY_SYMBOLS: Record<string, string> = { INR: "₹", USD: "$", EUR: "€", GBP: "£" };
export const CURRENCIES = Object.keys(CURRENCY_SYMBOLS);

export const grouped = (n: number) => n.toLocaleString("en-US");
