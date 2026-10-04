import { describe, expect, it } from "vitest";
import { runCostBasis } from "./costBasis";
import { computeChfCashInvested, computePortfolioSummary } from "./portfolio";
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

describe("runCostBasis", () => {
  it("records lot metadata and unmatched amount for oversized disposals", () => {
    const transactions: Transaction[] = [
      tx({ id: "buy-1", date: "2023-01-01T00:00:00.000Z", total_value: "100" }),
      tx({ id: "buy-2", date: "2024-01-01T00:00:00.000Z", total_value: "200" }),
      tx({
        id: "sell-1",
        date: "2025-02-01T00:00:00.000Z",
        type: "sell",
        amount: "3",
        price_per_unit: "150",
        total_value: "450",
      }),
    ];

    const result = runCostBasis(transactions, "fifo", { BTC: "150" });
    expect(result.realized_events).toHaveLength(1);
    const [event] = result.realized_events;

    expect(event.amount).toBe("2");
    expect(event.unmatched_amount).toBe("1");
    expect(event.sold_lots).toHaveLength(2);
    expect(event.sold_lots[0].date_acquired).toBe("2023-01-01T00:00:00.000Z");
    expect(event.sold_lots[1].date_acquired).toBe("2024-01-01T00:00:00.000Z");
    expect(event.sold_lots[0].source_transaction_id).toBe("buy-1");
    expect(event.sold_lots[1].source_transaction_id).toBe("buy-2");
  });

  it("does not realize P&L on USD quote-disposal bridge sells", () => {
    const transactions: Transaction[] = [
      tx({
        id: "usd-buy",
        asset: "USD",
        amount: "100",
        total_value: "80",
        price_per_unit: "0.8",
        currency: "CHF",
      }),
      tx({
        id: "ada-buy",
        asset: "ADA",
        amount: "400",
        total_value: "80",
        price_per_unit: "0.2",
        fee: "1",
        currency: "CHF",
      }),
      tx({
        id: "ada-buy-quote",
        type: "sell",
        asset: "USD",
        amount: "101",
        price_per_unit: "0.9",
        total_value: "90.9",
        notes: "Quote disposal for ada-buy (ADA/USD)",
      }),
    ];

    const result = runCostBasis(transactions, "fifo", {
      ADA: "0.25",
      USD: "0.85",
    });
    expect(result.realized_events).toHaveLength(0);
    expect(result.total_realized_gain_loss).toBe("0");
    expect(result.unrealized_holdings.map((h) => h.asset).sort()).toEqual([
      "ADA",
    ]);
  });
});

describe("CHF cash invested", () => {
  it("counts CHF-paid buys and only CHF fees", () => {
    const transactions: Transaction[] = [
      tx({
        id: "1",
        asset: "BTC",
        total_value: "200",
        fee: "0.00001",
        fee_asset: "BTC",
        fee_price_per_unit: "50000",
        currency: "CHF",
      }),
      tx({
        id: "2",
        asset: "USD",
        total_value: "100",
        fee: "0.2",
        fee_asset: "CHF",
        currency: "CHF",
      }),
      tx({
        id: "3",
        asset: "ADA",
        total_value: "100",
        fee: "1",
        currency: "USD",
      }),
    ];
    // BTC fee in BTC does not add CHF; USD/CHF fee 0.2 does → 200 + 100.2
    expect(computeChfCashInvested(transactions)).toBe("300.2");
  });

  it("prefers CHF deposits over trade spend for invested capital", () => {
    const transactions: Transaction[] = [
      tx({
        id: "dep",
        type: "transfer",
        asset: "CHF",
        amount: "500",
        total_value: "500",
        notes: "Kraken deposit",
        currency: "CHF",
      }),
      tx({
        id: "dep2",
        type: "transfer",
        asset: "CHF",
        amount: "500",
        total_value: "500",
        notes: "Kraken deposit",
        currency: "CHF",
      }),
      tx({
        id: "buy",
        asset: "BTC",
        total_value: "499",
        fee: "1",
        fee_asset: "CHF",
        currency: "CHF",
      }),
    ];
    expect(computeChfCashInvested(transactions)).toBe("1000");
  });

  it("uses cash-in override for invested metrics", () => {
    const transactions: Transaction[] = [
      tx({
        id: "btc",
        asset: "BTC",
        amount: "0.01",
        total_value: "500",
        currency: "CHF",
      }),
    ];
    const summary = computePortfolioSummary(
      transactions,
      { BTC: "60000" },
      { cashInvestedChf: "500" },
    );
    expect(summary.total_invested).toBe("500");
    expect(summary.net_total_invested).toBe("500");
    expect(summary.realized_profit).toBe("0");
  });
});
