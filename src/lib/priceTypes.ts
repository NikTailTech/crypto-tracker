export type PriceCurrency = "CHF" | "USD" | "EUR";

/** Display / preference order: portfolio prefers CHF first. */
export const PRICE_CURRENCIES: PriceCurrency[] = ["CHF", "EUR", "USD"];

export interface PriceEntry {
  value: string;
  currency: PriceCurrency;
}

/** One preferred quote per asset (used by portfolio). */
export type PricesWithCurrencyMap = Record<string, PriceEntry>;

/** All quote currencies per asset. */
export type PricesMultiMap = Record<
  string,
  Partial<Record<PriceCurrency, string>>
>;

export function isPriceCurrency(value: unknown): value is PriceCurrency {
  return value === "CHF" || value === "USD" || value === "EUR";
}

/** Prefer CHF, then EUR, then USD for valuation. */
export function pickPreferredPriceEntry(
  byCurrency: Partial<Record<PriceCurrency, string>> | undefined,
): PriceEntry | null {
  if (!byCurrency) return null;
  for (const currency of PRICE_CURRENCIES) {
    const value = byCurrency[currency];
    if (value != null && value !== "") {
      return { value, currency };
    }
  }
  return null;
}
