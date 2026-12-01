import path from "node:path";
import pg from "pg";
import type { Page } from "@playwright/test";

export const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  "postgresql://crypto:crypto_dev_password@localhost:5432/crypto_tracker_test?schema=public";

export function fixturePath(name: string): string {
  return path.join(process.cwd(), "tests/fixtures", name);
}

export async function truncateDb(): Promise<void> {
  const pool = new pg.Pool({ connectionString: TEST_DB_URL });
  try {
    await pool.query(
      `TRUNCATE TABLE "transactions", "settings", "prices", "exchange_rates" RESTART IDENTITY CASCADE`,
    );
  } finally {
    await pool.end();
  }
}

/** Seed two buys + one sell so FIFO/LIFO/average differ. */
export async function seedCostBasisScenario(
  request: import("@playwright/test").APIRequestContext,
): Promise<void> {
  const base = {
    fee: "0",
    fee_asset: "CHF",
    currency: "CHF" as const,
    wallet: "Kraken",
    exchange: "Kraken",
    notes: "",
  };

  const txs = [
    {
      ...base,
      id: "e2e-buy-1",
      date: "2024-01-01T00:00:00.000Z",
      type: "buy",
      asset: "BTC",
      amount: "1",
      price_per_unit: "100",
      total_value: "100",
    },
    {
      ...base,
      id: "e2e-buy-2",
      date: "2024-02-01T00:00:00.000Z",
      type: "buy",
      asset: "BTC",
      amount: "1",
      price_per_unit: "200",
      total_value: "200",
    },
    {
      ...base,
      id: "e2e-sell-1",
      date: "2024-06-01T00:00:00.000Z",
      type: "sell",
      asset: "BTC",
      amount: "1",
      price_per_unit: "250",
      total_value: "250",
    },
  ];

  for (const tx of txs) {
    const res = await request.post("/api/transactions", { data: tx });
    if (!res.ok()) {
      throw new Error(`Failed to seed ${tx.id}: ${await res.text()}`);
    }
  }

  await request.put("/api/settings", {
    data: {
      default_currency: "CHF",
      cost_basis_method: "fifo",
      wallets: [],
      exchanges: [],
      theme: "dark",
      platform_color: "green",
    },
  });

  await request.put("/api/exchange-rates", {
    data: { "CHF/USD": "0.78", "USD/CHF": "1.28205128" },
  });
}

/** Never hit the live Kraken ticker during e2e. */
export async function mockKrakenTicker(page: Page): Promise<void> {
  await page.route("**/api.kraken.com/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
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
    });
  });
}

export const EXPECTED_GAINS = {
  fifo: "150",
  lifo: "50",
  average_cost: "100",
} as const;
