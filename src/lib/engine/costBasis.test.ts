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
    fee_price_per_unit: partial.fee_price_per_unit,
  };
}

const sharedTrades: Transaction[] = [
  tx({
    id: "b1",
    date: "2024-01-01T00:00:00.000Z",
    amount: "1",
    price_per_unit: "100",
    total_value: "100",
  }),
  tx({
    id: "b2",
    date: "2024-02-01T00:00:00.000Z",
    amount: "1",
    price_per_unit: "200",
    total_value: "200",
  }),
  tx({
    id: "s1",
    date: "2024-03-01T00:00:00.000Z",
    type: "sell",
    amount: "1",
    price_per_unit: "250",
    total_value: "250",
  }),
];

describe("FIFO", () => {
  it("single buy then full sell", () => {
    const result = runCostBasis(
      [
        tx({ id: "buy", total_value: "100", amount: "1", price_per_unit: "100" }),
        tx({
          id: "sell",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          amount: "1",
          price_per_unit: "150",
          total_value: "150",
        }),
      ],
      "fifo",
      { BTC: "150" },
    );
    expect(result.realized_events).toHaveLength(1);
    expect(result.realized_events[0]?.realized_gain_loss).toBe("50");
    expect(result.unrealized_holdings).toHaveLength(0);
  });

  it("several buys then a partial sell uses oldest lot", () => {
    const result = runCostBasis(sharedTrades, "fifo", { BTC: "250" });
    expect(result.realized_events[0]?.cost_basis).toBe("100");
    expect(result.realized_events[0]?.realized_gain_loss).toBe("150");
    expect(result.unrealized_holdings[0]?.amount).toBe("1");
    expect(result.unrealized_holdings[0]?.cost_basis).toBe("200");
  });

  it("sell spanning multiple lots", () => {
    const result = runCostBasis(
      [
        ...sharedTrades.slice(0, 2),
        tx({
          id: "s-multi",
          type: "sell",
          date: "2024-03-01T00:00:00.000Z",
          amount: "1.5",
          price_per_unit: "250",
          total_value: "375",
        }),
      ],
      "fifo",
      { BTC: "250" },
    );
    const event = result.realized_events[0]!;
    expect(event.sold_lots).toHaveLength(2);
    expect(event.amount).toBe("1.5");
    expect(event.cost_basis).toBe("200"); // 100 + 0.5*200
    expect(result.unrealized_holdings[0]?.amount).toBe("0.5");
  });

  it("fees are included in acquisition cost", () => {
    const result = runCostBasis(
      [
        tx({
          id: "buy",
          amount: "1",
          total_value: "100",
          fee: "5",
          fee_asset: "CHF",
        }),
        tx({
          id: "sell",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          amount: "1",
          price_per_unit: "150",
          total_value: "150",
        }),
      ],
      "fifo",
      { BTC: "150" },
    );
    expect(result.realized_events[0]?.cost_basis).toBe("105");
    expect(result.realized_events[0]?.realized_gain_loss).toBe("45");
    expect(result.total_fees_paid).toBe("5");
  });

  it("converts crypto fees via fee_price_per_unit", () => {
    const result = runCostBasis(
      [
        tx({
          id: "buy",
          amount: "1",
          total_value: "100",
          fee: "0.01",
          fee_asset: "BNB",
          fee_price_per_unit: "500",
        }),
        tx({
          id: "sell",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          amount: "1",
          price_per_unit: "160",
          total_value: "160",
          fee: "1",
          fee_asset: "CHF",
        }),
      ],
      "fifo",
      { BTC: "160" },
    );
    // cost 100 + 5 fee; proceeds 160 - 1 disposal fee → gain 54
    expect(result.realized_events[0]?.cost_basis).toBe("105");
    expect(result.realized_events[0]?.realized_gain_loss).toBe("54");
  });

  it("skips Instant conversion quote disposals for P&L", () => {
    const result = runCostBasis(
      [
        tx({ id: "usd", asset: "USD", amount: "10", total_value: "8" }),
        tx({
          id: "dust",
          type: "sell",
          asset: "USD",
          amount: "10",
          price_per_unit: "1",
          total_value: "10",
          notes: "Instant conversion dust",
        }),
      ],
      "fifo",
      { USD: "1" },
    );
    expect(result.realized_events).toHaveLength(0);
  });

  it("selling more than owned flags unmatched_amount (does not throw)", () => {
    // Current behavior: realize against available lots and set unmatched_amount.
    const result = runCostBasis(
      [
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
      ],
      "fifo",
      { BTC: "150" },
    );
    expect(result.realized_events).toHaveLength(1);
    expect(result.realized_events[0]?.amount).toBe("2");
    expect(result.realized_events[0]?.unmatched_amount).toBe("1");
  });

  it("zero or negative quantities are skipped", () => {
    const result = runCostBasis(
      [
        tx({ id: "buy-zero", amount: "0", total_value: "0" }),
        tx({ id: "buy-neg", amount: "-1", total_value: "-100" }),
        tx({ id: "buy-ok", amount: "1", total_value: "100" }),
        tx({
          id: "sell-zero",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          amount: "0",
          total_value: "0",
        }),
      ],
      "fifo",
      { BTC: "100" },
    );
    expect(result.realized_events).toHaveLength(0);
    expect(result.unrealized_holdings).toHaveLength(1);
    expect(result.unrealized_holdings[0]?.amount).toBe("1");
  });

  it("preserves precision for 8-decimal amounts", () => {
    const result = runCostBasis(
      [
        tx({
          id: "buy",
          amount: "0.00000001",
          price_per_unit: "50000",
          total_value: "0.0005",
        }),
        tx({
          id: "sell",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          amount: "0.00000001",
          price_per_unit: "60000",
          total_value: "0.0006",
        }),
      ],
      "fifo",
      { BTC: "60000" },
    );
    expect(result.realized_events[0]?.amount).toBe("0.00000001");
    expect(result.realized_events[0]?.realized_gain_loss).toBe("0.0001");
  });
});

describe("LIFO", () => {
  it("single buy then full sell", () => {
    const result = runCostBasis(
      [
        tx({ id: "buy", total_value: "100" }),
        tx({
          id: "sell",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          price_per_unit: "150",
          total_value: "150",
        }),
      ],
      "lifo",
      { BTC: "150" },
    );
    expect(result.realized_events[0]?.realized_gain_loss).toBe("50");
  });

  it("several buys then a partial sell uses newest lot", () => {
    const result = runCostBasis(sharedTrades, "lifo", { BTC: "250" });
    expect(result.realized_events[0]?.cost_basis).toBe("200");
    expect(result.realized_events[0]?.realized_gain_loss).toBe("50");
    expect(result.unrealized_holdings[0]?.cost_basis).toBe("100");
  });

  it("sell spanning multiple lots", () => {
    const result = runCostBasis(
      [
        ...sharedTrades.slice(0, 2),
        tx({
          id: "s-multi",
          type: "sell",
          date: "2024-03-01T00:00:00.000Z",
          amount: "1.5",
          price_per_unit: "250",
          total_value: "375",
        }),
      ],
      "lifo",
      { BTC: "250" },
    );
    expect(result.realized_events[0]?.sold_lots).toHaveLength(2);
    // newest 1 @ 200 + 0.5 @ 100 = 250
    expect(result.realized_events[0]?.cost_basis).toBe("250");
  });

  it("fees are included in acquisition cost", () => {
    const result = runCostBasis(
      [
        tx({ id: "buy", total_value: "100", fee: "5" }),
        tx({
          id: "sell",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          price_per_unit: "150",
          total_value: "150",
        }),
      ],
      "lifo",
      { BTC: "150" },
    );
    expect(result.realized_events[0]?.cost_basis).toBe("105");
  });

  it("selling more than owned flags unmatched_amount", () => {
    const result = runCostBasis(
      [
        tx({ id: "buy", amount: "1", total_value: "100" }),
        tx({
          id: "sell",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          amount: "2",
          price_per_unit: "150",
          total_value: "300",
        }),
      ],
      "lifo",
      { BTC: "150" },
    );
    expect(result.realized_events[0]?.unmatched_amount).toBe("1");
  });

  it("zero quantities are skipped", () => {
    const result = runCostBasis(
      [tx({ id: "buy", amount: "0", total_value: "0" })],
      "lifo",
      { BTC: "1" },
    );
    expect(result.unrealized_holdings).toHaveLength(0);
  });

  it("preserves precision for small amounts", () => {
    const result = runCostBasis(
      [
        tx({
          id: "buy",
          amount: "0.12345678",
          price_per_unit: "10",
          total_value: "1.2345678",
        }),
        tx({
          id: "sell",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          amount: "0.12345678",
          price_per_unit: "12",
          total_value: "1.48148136",
        }),
      ],
      "lifo",
      { BTC: "12" },
    );
    expect(result.realized_events[0]?.amount).toBe("0.12345678");
  });
});

describe("average cost", () => {
  it("single buy then full sell", () => {
    const result = runCostBasis(
      [
        tx({ id: "buy", total_value: "100" }),
        tx({
          id: "sell",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          price_per_unit: "150",
          total_value: "150",
        }),
      ],
      "average_cost",
      { BTC: "150" },
    );
    expect(result.realized_events[0]?.realized_gain_loss).toBe("50");
  });

  it("several buys then a partial sell uses blended basis", () => {
    const result = runCostBasis(sharedTrades, "average_cost", { BTC: "250" });
    // avg cost = 150 for 1 unit sold at 250 → gain 100
    expect(result.realized_events[0]?.cost_basis).toBe("150");
    expect(result.realized_events[0]?.realized_gain_loss).toBe("100");
  });

  it("sell spanning multiple lots still uses average", () => {
    const result = runCostBasis(
      [
        ...sharedTrades.slice(0, 2),
        tx({
          id: "s-multi",
          type: "sell",
          date: "2024-03-01T00:00:00.000Z",
          amount: "1.5",
          price_per_unit: "250",
          total_value: "375",
        }),
      ],
      "average_cost",
      { BTC: "250" },
    );
    // avg 150 * 1.5 = 225
    expect(result.realized_events[0]?.cost_basis).toBe("225");
  });

  it("fees are included in acquisition cost", () => {
    const result = runCostBasis(
      [
        tx({ id: "buy", total_value: "100", fee: "10" }),
        tx({
          id: "sell",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          price_per_unit: "150",
          total_value: "150",
        }),
      ],
      "average_cost",
      { BTC: "150" },
    );
    expect(result.realized_events[0]?.cost_basis).toBe("110");
  });

  it("selling more than owned flags unmatched via partial fill", () => {
    const result = runCostBasis(
      [
        tx({ id: "buy", amount: "1", total_value: "100" }),
        tx({
          id: "sell",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          amount: "5",
          price_per_unit: "150",
          total_value: "750",
        }),
      ],
      "average_cost",
      { BTC: "150" },
    );
    expect(result.realized_events[0]?.amount).toBe("1");
    expect(result.realized_events[0]?.unmatched_amount).toBe("4");
  });

  it("zero quantities are skipped", () => {
    const result = runCostBasis(
      [tx({ id: "buy", amount: "0", total_value: "0" })],
      "average_cost",
      {},
    );
    expect(result.unrealized_holdings).toHaveLength(0);
  });

  it("sell with no open lots yields no realized event", () => {
    const result = runCostBasis(
      [
        tx({
          id: "sell-only",
          type: "sell",
          amount: "1",
          price_per_unit: "100",
          total_value: "100",
        }),
      ],
      "average_cost",
      { BTC: "100" },
    );
    expect(result.realized_events).toHaveLength(0);
  });

  it("preserves precision for small amounts", () => {
    const result = runCostBasis(
      [
        tx({
          id: "b1",
          amount: "0.00000003",
          total_value: "3",
          price_per_unit: "100000000",
        }),
        tx({
          id: "b2",
          date: "2024-01-02T00:00:00.000Z",
          amount: "0.00000001",
          total_value: "2",
          price_per_unit: "200000000",
        }),
        tx({
          id: "sell",
          type: "sell",
          date: "2024-02-01T00:00:00.000Z",
          amount: "0.00000002",
          price_per_unit: "150000000",
          total_value: "3",
        }),
      ],
      "average_cost",
      { BTC: "150000000" },
    );
    expect(result.realized_events[0]?.amount).toBe("0.00000002");
  });
});

describe("method comparison", () => {
  it("same trades produce different correct results across methods", () => {
    const fifo = runCostBasis(sharedTrades, "fifo", { BTC: "250" });
    const lifo = runCostBasis(sharedTrades, "lifo", { BTC: "250" });
    const avg = runCostBasis(sharedTrades, "average_cost", { BTC: "250" });

    expect(fifo.realized_events[0]?.realized_gain_loss).toBe("150");
    expect(lifo.realized_events[0]?.realized_gain_loss).toBe("50");
    expect(avg.realized_events[0]?.realized_gain_loss).toBe("100");

    expect(fifo.total_realized_gain_loss).not.toBe(lifo.total_realized_gain_loss);
    expect(lifo.total_realized_gain_loss).not.toBe(avg.total_realized_gain_loss);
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
