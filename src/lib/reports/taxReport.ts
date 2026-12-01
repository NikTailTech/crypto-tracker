import { runCostBasis } from "@/lib/engine/costBasis";
import { convertTransactionToCurrency } from "@/lib/fx";
import { d, toDecimalString } from "@/lib/decimal";
import { formatDate } from "@/lib/format";
import type { ExchangeRatesMap } from "@/lib/storage";
import type {
  CostBasisMethod,
  RealizedEvent,
  Settings,
  Transaction,
} from "@/types";

export function escapeCsvValue(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function splitTermGains(
  events: RealizedEvent[],
  oneYearMs: number = 365.25 * 24 * 60 * 60 * 1000,
): { shortTerm: string; longTerm: string } {
  let shortTerm = d(0);
  let longTerm = d(0);
  for (const e of events) {
    const eventDate = new Date(e.date).getTime();
    for (const lot of e.sold_lots) {
      const gain = d(lot.realized_gain_loss);
      const acquiredAt = lot.date_acquired
        ? new Date(lot.date_acquired).getTime()
        : eventDate;
      if (eventDate - acquiredAt >= oneYearMs) {
        longTerm = longTerm.plus(gain);
      } else {
        shortTerm = shortTerm.plus(gain);
      }
    }
  }
  return {
    shortTerm: toDecimalString(shortTerm),
    longTerm: toDecimalString(longTerm),
  };
}

export interface TaxReportInput {
  transactions: Transaction[];
  settings: Pick<Settings, "cost_basis_method">;
  exchangeRates: ExchangeRatesMap;
  year: number;
  currency?: "CHF" | "USD" | "EUR";
}

export interface TaxReport {
  year: number;
  method: CostBasisMethod;
  events: RealizedEvent[];
  total_short_term_gain: string;
  total_long_term_gain: string;
  total_fees: string;
  total_realized_gain_loss: string;
  currency: string;
}

function pricesFromTransactions(
  transactions: Transaction[],
): Record<string, string> {
  const currentPrices: Record<string, string> = {};
  for (const tx of transactions) {
    if (tx.asset && tx.price_per_unit) {
      currentPrices[tx.asset] = tx.price_per_unit;
    }
  }
  return currentPrices;
}

/**
 * Build a yearly tax report from in-memory data (no DB / Next.js).
 */
export function buildTaxReport(input: TaxReportInput): TaxReport {
  const currency = input.currency ?? "CHF";
  const normalizedTransactions = input.transactions.map((tx) =>
    convertTransactionToCurrency(tx, currency, input.exchangeRates),
  );

  const result = runCostBasis(
    normalizedTransactions,
    input.settings.cost_basis_method,
    pricesFromTransactions(normalizedTransactions),
  );

  const eventsInYear = result.realized_events.filter(
    (e) => new Date(e.date).getFullYear() === input.year,
  );
  const termGains = splitTermGains(eventsInYear);

  return {
    year: input.year,
    method: input.settings.cost_basis_method,
    events: eventsInYear,
    total_short_term_gain: termGains.shortTerm,
    total_long_term_gain: termGains.longTerm,
    total_fees: result.total_fees_paid,
    total_realized_gain_loss: result.total_realized_gain_loss,
    currency,
  };
}

export function formatTaxReportCsv(report: TaxReport): string {
  const headers = [
    "Date",
    "Asset",
    "Amount",
    "Cost Basis",
    "Proceeds",
    "Realized Gain/Loss",
  ];
  const rows = report.events.map((e) =>
    [
      formatDate(e.date),
      e.asset,
      e.amount,
      e.cost_basis,
      e.proceeds,
      e.realized_gain_loss,
    ]
      .map((v) => escapeCsvValue(String(v)))
      .join(","),
  );
  return [headers.join(","), ...rows].join("\n");
}

export function formatTaxReportJson(report: TaxReport): string {
  return JSON.stringify(
    {
      year: report.year,
      method: report.method,
      currency: report.currency,
      events: report.events,
      total_realized_gain_loss: report.total_realized_gain_loss,
      total_fees_paid: report.total_fees,
    },
    null,
    2,
  );
}

/** Resolve report year from query param, injecting `now` for testability. */
export function resolveReportYear(
  yearParam: string | null,
  now: () => Date = () => new Date(),
): number | null {
  if (yearParam == null || yearParam === "") {
    return now().getFullYear();
  }
  const year = parseInt(yearParam, 10);
  return Number.isNaN(year) ? null : year;
}
