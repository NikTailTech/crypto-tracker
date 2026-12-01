import { describe, expect, it } from "vitest";
import {
  computeAssetAllocation,
  computePerformanceOverTime,
  computePortfolioSummary,
} from "./portfolio";
import type { Transaction } from "../../types";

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

describe("computeAssetAllocation", () => {
  it("returns empty when there is no value", () => {
    expect(computeAssetAllocation([], {})).toEqual([]);
  });

  it("splits holdings by current value percent", () => {
    const allocation = computeAssetAllocation(
      [
        tx({ id: "b1", asset: "BTC", amount: "1", total_value: "100" }),
        tx({
          id: "b2",
          asset: "ETH",
          amount: "2",
          total_value: "100",
          price_per_unit: "50",
        }),
      ],
      { BTC: "100", ETH: "50" },
    );
    expect(allocation).toHaveLength(2);
    const bySymbol = Object.fromEntries(allocation.map((a) => [a.symbol, a]));
    expect(bySymbol.BTC?.percent).toBe("50");
    expect(bySymbol.ETH?.percent).toBe("50");
  });
});

describe("computePerformanceOverTime", () => {
  it("builds points per day and a Now point with injected clock", () => {
    const points = computePerformanceOverTime(
      [
        tx({ id: "b1", date: "2024-01-01T00:00:00.000Z", amount: "1", total_value: "100" }),
        tx({
          id: "s1",
          type: "sell",
          date: "2024-01-02T00:00:00.000Z",
          amount: "0.5",
          price_per_unit: "120",
          total_value: "60",
        }),
      ],
      { BTC: "120" },
      { now: () => new Date("2024-01-10T00:00:00.000Z") },
    );
    expect(points[0]?.date).toBe("2024-01-01");
    expect(points.some((p) => p.label === "Now")).toBe(true);
    expect(points.at(-1)?.date).toBe("2024-01-10");
  });

  it("does not duplicate Now when today matches last trade day", () => {
    const points = computePerformanceOverTime(
      [tx({ id: "b1", date: "2024-01-05T12:00:00.000Z" })],
      { BTC: "100" },
      { now: () => new Date("2024-01-05T18:00:00.000Z") },
    );
    expect(points.filter((p) => p.label === "Now")).toHaveLength(0);
    expect(points).toHaveLength(1);
  });
});

describe("computePortfolioSummary", () => {
  it("computes ROI from cash invested override", () => {
    const summary = computePortfolioSummary(
      [tx({ id: "b1", amount: "1", total_value: "100" })],
      { BTC: "150" },
      { cashInvestedChf: "100" },
    );
    expect(summary.total_value).toBe("150");
    expect(summary.roi_percent).toBe("50");
    expect(summary.by_strategy.fifo).toBeDefined();
    expect(summary.by_strategy.lifo).toBeDefined();
    expect(summary.by_strategy.average_cost).toBeDefined();
  });

  it("falls back to positions cost when no cash override", () => {
    const summary = computePortfolioSummary(
      [tx({ id: "b1", amount: "1", total_value: "80" })],
      { BTC: "100" },
    );
    expect(summary.total_invested).toBe("80");
  });

  it("returns zero ROI when invested capital is zero", () => {
    const summary = computePortfolioSummary([], {});
    expect(summary.roi_percent).toBe("0");
    expect(summary.total_value).toBe("0");
  });
});
