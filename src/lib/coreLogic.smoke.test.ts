import { describe, expect, it, vi } from "vitest";
import { runCostBasis } from "@/lib/engine/costBasis";
import { parseKrakenSpotTradesCsv, parseKrakenTime } from "@/lib/import/krakenCsv";
import {
  buildTaxReport,
  formatTaxReportCsv,
  formatTaxReportJson,
} from "@/lib/reports/taxReport";
import {
  fetchKrakenPrices,
  mapKrakenTickerToPrices,
} from "@/lib/krakenPrices";
import type { Transaction } from "@/types";

const buy: Transaction = {
  id: "tx-1",
  date: "2024-01-01T00:00:00.000Z",
  type: "buy",
  asset: "BTC",
  amount: "1",
  price_per_unit: "100",
  total_value: "100",
  fee: "0",
  fee_asset: "CHF",
  currency: "CHF",
  wallet: "Kraken",
  exchange: "Kraken",
  notes: "",
};

const sell: Transaction = {
  ...buy,
  id: "tx-2",
  date: "2024-06-01T00:00:00.000Z",
  type: "sell",
  price_per_unit: "150",
  total_value: "150",
};

describe("core logic modules (no Next.js)", () => {
  it("runs cost basis as a pure function", () => {
    const result = runCostBasis([buy, sell], "fifo", { BTC: "150" });
    expect(result.total_realized_gain_loss).toBe("50");
  });

  it("parses Kraken CSV and accepts an injected clock", () => {
    expect(
      parseKrakenTime("", () => new Date("2024-02-02T00:00:00.000Z")),
    ).toBe("2024-02-02T00:00:00.000Z");

    const { transactions, errors } = parseKrakenSpotTradesCsv([
      {
        txid: "T1",
        pair: "BTC/CHF",
        time: "2024-01-01 12:00:00",
        type: "buy",
        price: "100",
        cost: "100",
        fee: "0",
        vol: "1",
      },
    ]);
    expect(errors).toEqual([]);
    expect(transactions[0]?.asset).toBe("BTC");
  });

  it("builds tax report and export formats without routes", () => {
    const report = buildTaxReport({
      transactions: [buy, sell],
      settings: { cost_basis_method: "fifo" },
      exchangeRates: { "CHF/USD": "0.78", "USD/CHF": "1.28205128" },
      year: 2024,
    });
    expect(report.events).toHaveLength(1);
    expect(formatTaxReportCsv(report)).toContain("Realized Gain/Loss");
    expect(JSON.parse(formatTaxReportJson(report)).year).toBe(2024);
  });

  it("maps and fetches Kraken prices with injected fetch/now", async () => {
    const mapped = mapKrakenTickerToPrices(
      {
        XBTCHF: { c: ["50000", "1"] },
        XXBTZEUR: { c: ["46000", "1"] },
        XXBTZUSD: { c: ["52000", "1"] },
        ETHCHF: { c: ["3000", "1"] },
        XETHZEUR: { c: ["2800", "1"] },
        XETHZUSD: { c: ["3100", "1"] },
        ADAEUR: { c: ["0.4", "1"] },
        ADAUSD: { c: ["0.45", "1"] },
        USDCHF: { c: ["0.9", "1"] },
        EURUSD: { c: ["1.1", "1"] },
      },
      "2024-01-01T00:00:00.000Z",
    );
    expect(mapped.prices.BTC?.CHF).toBe("50000");

    const fetchMock = vi.fn(async () =>
      Response.json({
        error: [],
        result: {
          XBTCHF: { c: ["50000", "1"] },
          XXBTZEUR: { c: ["46000", "1"] },
          XXBTZUSD: { c: ["52000", "1"] },
          ETHCHF: { c: ["3000", "1"] },
          XETHZEUR: { c: ["2800", "1"] },
          XETHZUSD: { c: ["3100", "1"] },
          ADAEUR: { c: ["0.4", "1"] },
          ADAUSD: { c: ["0.45", "1"] },
          USDCHF: { c: ["0.9", "1"] },
          EURUSD: { c: ["1.1", "1"] },
        },
      }),
    );

    const refreshed = await fetchKrakenPrices({
      fetch: fetchMock as unknown as typeof fetch,
      now: () => new Date("2024-03-01T00:00:00.000Z"),
    });
    expect(refreshed.updatedAt).toBe("2024-03-01T00:00:00.000Z");
    expect(refreshed.prices.ETH?.USD).toBe("3100");
  });
});
