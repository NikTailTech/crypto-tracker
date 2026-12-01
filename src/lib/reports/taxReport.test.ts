import { describe, expect, it } from "vitest";
import {
  buildTaxReport,
  escapeCsvValue,
  formatTaxReportCsv,
  formatTaxReportJson,
  resolveReportYear,
  splitTermGains,
} from "@/lib/reports/taxReport";
import type { RealizedEvent, Transaction } from "@/types";

function tx(partial: Partial<Transaction>): Transaction {
  return {
    id: partial.id ?? "id",
    date: partial.date ?? "2024-01-01T00:00:00.000Z",
    type: partial.type ?? "buy",
    asset: partial.asset ?? "BTC",
    amount: partial.amount ?? "1",
    price_per_unit: partial.price_per_unit ?? "100",
    total_value: partial.total_value ?? "100",
    fee: partial.fee ?? "0",
    fee_asset: partial.fee_asset ?? "CHF",
    wallet: partial.wallet ?? "",
    exchange: partial.exchange ?? "",
    notes: partial.notes ?? "",
    currency: partial.currency ?? "CHF",
  };
}

const trades: Transaction[] = [
  tx({
    id: "buy",
    date: "2023-01-01T00:00:00.000Z",
    amount: "1",
    total_value: "100",
    price_per_unit: "100",
    fee: "2",
  }),
  tx({
    id: "sell",
    type: "sell",
    date: "2024-06-15T00:00:00.000Z",
    amount: "1",
    total_value: "180",
    price_per_unit: "180",
  }),
];

describe("tax report export", () => {
  it("computes correct totals for a year with events", () => {
    const report = buildTaxReport({
      transactions: trades,
      settings: { cost_basis_method: "fifo" },
      exchangeRates: { "CHF/USD": "0.78", "USD/CHF": "1.28205128" },
      year: 2024,
    });
    expect(report.events).toHaveLength(1);
    expect(report.total_realized_gain_loss).toBe("78"); // 180 - (100+2)
    expect(report.total_fees).toBe("2");
    expect(report.total_short_term_gain).toBeDefined();
    expect(report.total_long_term_gain).toBeDefined();
  });

  it("returns empty events for a year with no disposals", () => {
    const report = buildTaxReport({
      transactions: trades,
      settings: { cost_basis_method: "fifo" },
      exchangeRates: { "CHF/USD": "0.78", "USD/CHF": "1.28205128" },
      year: 2020,
    });
    expect(report.events).toEqual([]);
    expect(formatTaxReportCsv(report)).toBe(
      "Date,Asset,Amount,Cost Basis,Proceeds,Realized Gain/Loss",
    );
  });

  it("formats CSV with correct columns and escaping", () => {
    const report = buildTaxReport({
      transactions: [
        tx({
          id: "buy",
          date: "2024-01-01T00:00:00.000Z",
          asset: 'BTC,"special"',
          amount: "1",
          total_value: "100",
        }),
        tx({
          id: "sell",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          asset: 'BTC,"special"',
          amount: "1",
          price_per_unit: "120",
          total_value: "120",
        }),
      ],
      settings: { cost_basis_method: "fifo" },
      exchangeRates: { "CHF/USD": "0.78", "USD/CHF": "1.28205128" },
      year: 2024,
    });
    const csv = formatTaxReportCsv(report);
    const [header, row] = csv.split("\n");
    expect(header).toBe(
      "Date,Asset,Amount,Cost Basis,Proceeds,Realized Gain/Loss",
    );
    expect(row).toContain(escapeCsvValue('BTC,"special"'));
  });

  it("produces valid JSON structure", () => {
    const report = buildTaxReport({
      transactions: trades,
      settings: { cost_basis_method: "fifo" },
      exchangeRates: { "CHF/USD": "0.78", "USD/CHF": "1.28205128" },
      year: 2024,
    });
    const parsed = JSON.parse(formatTaxReportJson(report));
    expect(parsed).toMatchObject({
      year: 2024,
      method: "fifo",
      currency: "CHF",
    });
    expect(Array.isArray(parsed.events)).toBe(true);
    expect(parsed).toHaveProperty("total_realized_gain_loss");
    expect(parsed).toHaveProperty("total_fees_paid");
  });

  it("escapes CSV values with commas, quotes, or newlines", () => {
    expect(escapeCsvValue("BTC")).toBe("BTC");
    expect(escapeCsvValue("A,B")).toBe('"A,B"');
    expect(escapeCsvValue('A"B')).toBe('"A""B"');
    expect(escapeCsvValue("A\nB")).toBe('"A\nB"');
  });

  it("classifies short vs long term gains by lot age", () => {
    const events: RealizedEvent[] = [
      {
        id: "sell-1",
        date: "2025-01-10T00:00:00.000Z",
        asset: "BTC",
        amount: "1",
        cost_basis: "100",
        proceeds: "150",
        realized_gain_loss: "50",
        method: "fifo",
        sold_lots: [
          {
            lot_id: "lot-old",
            amount_sold: "0.5",
            cost_basis_used: "40",
            proceeds: "75",
            realized_gain_loss: "35",
            date_acquired: "2023-12-01T00:00:00.000Z",
          },
          {
            lot_id: "lot-new",
            amount_sold: "0.5",
            cost_basis_used: "60",
            proceeds: "75",
            realized_gain_loss: "15",
            date_acquired: "2024-10-01T00:00:00.000Z",
          },
        ],
      },
    ];
    expect(splitTermGains(events)).toEqual({ longTerm: "35", shortTerm: "15" });
  });

  it("resolveReportYear uses injected now and rejects invalid years", () => {
    expect(resolveReportYear(null, () => new Date("2022-05-01T00:00:00Z"))).toBe(
      2022,
    );
    expect(resolveReportYear("", () => new Date("2021-01-01T00:00:00Z"))).toBe(
      2021,
    );
    expect(resolveReportYear("2024")).toBe(2024);
    expect(resolveReportYear("nope")).toBeNull();
  });
});
