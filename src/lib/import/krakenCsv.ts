import type { Transaction, TransactionType } from "@/types";
import { normalizeDecimal } from "@/lib/import/csvShared";
import { d, toDecimalString } from "@/lib/decimal";

const KRAKEN_REQUIRED_HEADERS = ["txid", "pair", "time", "type", "price", "cost", "fee", "vol"] as const;

/** Fiat quotes we also hold as assets (e.g. USD bought with CHF then spent on ADA). */
const TRACKED_QUOTE_ASSETS = new Set(["USD", "EUR"]);

/** Fiat assets — fees on these pairs stay in the quote currency. */
const FIAT_ASSETS = new Set(["USD", "EUR", "CHF"]);

export function isKrakenSpotTradesCsv(headers: string[]): boolean {
  const set = new Set(headers.map((h) => h.toLowerCase().replace(/^"|"$/g, "").trim()));
  return KRAKEN_REQUIRED_HEADERS.every((h) => set.has(h));
}

/** Kraken trade times are UTC without a timezone suffix. */
export function parseKrakenTime(
  raw: string,
  now: () => Date = () => new Date(),
): string {
  const trimmed = raw.trim();
  if (!trimmed) return now().toISOString();
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const normalized = trimmed.replace(" ", "T");
  const date = new Date(hasZone ? normalized : `${normalized}Z`);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid Kraken time: ${raw}`);
  }
  return date.toISOString();
}

function parsePair(pair: string): { asset: string; quote: string } {
  const parts = pair.trim().split("/");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error(`Invalid pair: ${pair}`);
  }
  return { asset: parts[0].toUpperCase(), quote: parts[1].toUpperCase() };
}

function mapType(raw: string): TransactionType {
  const t = raw.trim().toLowerCase();
  if (t === "sell") return "sell";
  if (t === "buy") return "buy";
  return "buy";
}

function mapCurrency(quote: string): "CHF" | "USD" | "EUR" | undefined {
  const q = quote.toUpperCase();
  if (q === "CHF" || q === "USD" || q === "EUR") return q;
  return undefined;
}

export function quoteDisposalId(buyId: string): string {
  return `${buyId}-quote`;
}

/**
 * When buying crypto with a tracked quote asset (e.g. ADA/USD), also dispose that
 * quote so USD→ADA is not double-counted in invested capital.
 *
 * Quote spent is the trade `cost` only: Kraken trade fees on crypto pairs are
 * modeled as base-currency fees, so they do not consume extra USD/EUR.
 */
export function buildQuoteDisposal(buy: Transaction): Transaction | null {
  const quote = buy.currency;
  if (buy.type !== "buy") return null;
  if (!quote || !TRACKED_QUOTE_ASSETS.has(quote)) return null;
  if (buy.asset === quote) return null;

  const spent = toDecimalString(d(buy.total_value));
  return {
    id: quoteDisposalId(buy.id),
    date: buy.date,
    type: "sell",
    asset: quote,
    amount: spent,
    price_per_unit: "1",
    total_value: spent,
    fee: "0",
    fee_asset: quote,
    currency: quote === "USD" ? "USD" : undefined,
    wallet: buy.wallet || "Kraken",
    exchange: buy.exchange || "Kraken",
    notes: `Quote disposal for ${buy.id} (${buy.asset}/${quote})`,
  };
}

/** Add missing quote-disposal sells for buys paid in USD/EUR. */
export function ensureQuoteDisposals(
  transactions: Transaction[],
): Transaction[] {
  const ids = new Set(transactions.map((t) => t.id));
  const extra: Transaction[] = [];
  for (const tx of transactions) {
    const disposal = buildQuoteDisposal(tx);
    if (!disposal || ids.has(disposal.id)) continue;
    extra.push(disposal);
    ids.add(disposal.id);
  }
  return extra.length > 0 ? [...transactions, ...extra] : transactions;
}

export interface KrakenParseResult {
  transactions: Transaction[];
  errors: string[];
}

/**
 * Parse a Kraken spot trades CSV into app Transaction records.
 *
 * Kraken's trade export always shows `fee` in the quote currency, even when the
 * account preference deducts fees from the base asset. For crypto buys we store
 * the net base amount credited and record the fee in the base asset (with
 * fee_price_per_unit for quote-equivalent cost basis). Fiat buys (e.g. USD/CHF)
 * keep quote-currency fees and full volume.
 */
export function parseKrakenSpotTradesCsv(
  rows: Record<string, string>[],
): KrakenParseResult {
  const transactions: Transaction[] = [];
  const errors: string[] = [];

  rows.forEach((row, index) => {
    const rowNum = index + 2; // header is row 1
    try {
      const txid = (row.txid ?? "").trim();
      const pair = (row.pair ?? "").trim();
      const time = (row.time ?? "").trim();
      const typeRaw = (row.type ?? "").trim();
      if (!txid || !pair || !time || !typeRaw) {
        errors.push(`Row ${rowNum}: missing txid/pair/time/type`);
        return;
      }

      const { asset, quote } = parsePair(pair);
      const vol = d(normalizeDecimal(row.vol ?? "") || "0");
      const pricePerUnit = d(normalizeDecimal(row.price ?? "") || "0");
      const totalValue = normalizeDecimal(row.cost ?? "") || "0";
      const feeQuote = d(normalizeDecimal(row.fee ?? "") || "0");
      const currency = mapCurrency(quote);
      const type = mapType(typeRaw);

      const feeInBase =
        type === "buy" && !FIAT_ASSETS.has(asset) && pricePerUnit.gt(0) && feeQuote.gt(0);

      let amount = vol;
      let fee = feeQuote;
      let feeAsset = quote;
      let feePricePerUnit: string | undefined;

      if (feeInBase) {
        const feeBase = feeQuote.div(pricePerUnit);
        amount = vol.minus(feeBase);
        if (amount.lt(0)) amount = d(0);
        fee = feeBase;
        feeAsset = asset;
        feePricePerUnit = toDecimalString(pricePerUnit);
      }

      const tx: Transaction = {
        id: txid,
        date: parseKrakenTime(time),
        type,
        asset,
        amount: toDecimalString(amount),
        price_per_unit: toDecimalString(pricePerUnit),
        total_value: totalValue,
        fee: toDecimalString(fee),
        fee_asset: feeAsset,
        ...(feePricePerUnit ? { fee_price_per_unit: feePricePerUnit } : {}),
        ...(currency ? { currency } : {}),
        wallet: "Kraken",
        exchange: "Kraken",
        notes: "",
      };
      transactions.push(tx);

      const disposal = buildQuoteDisposal(tx);
      if (disposal) transactions.push(disposal);
    } catch (err) {
      errors.push(
        `Row ${rowNum}: ${err instanceof Error ? err.message : "Invalid row"}`,
      );
    }
  });

  return { transactions, errors };
}
