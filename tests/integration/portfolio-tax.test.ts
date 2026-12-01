import { describe, expect, it } from "vitest";
import { GET as getPortfolio } from "@/app/api/portfolio/route";
import { GET as getTax } from "@/app/api/reports/tax/route";
import { GET as exportTax } from "@/app/api/reports/export/route";
import { PUT as putSettings } from "@/app/api/settings/route";
import { createTransaction, writeSettings } from "@/lib/storage";
import { truncateTransactions } from "./db";
import { sampleBuy } from "./helpers";

async function seedTrades(prefix: string) {
  await createTransaction(
    sampleBuy({
      id: `${prefix}-buy`,
      date: "2024-01-01T00:00:00.000Z",
      amount: "1",
      price_per_unit: "100",
      total_value: "100",
      fee: "2",
    }),
  );
  await createTransaction(
    sampleBuy({
      id: `${prefix}-sell`,
      type: "sell",
      date: "2024-06-01T00:00:00.000Z",
      amount: "1",
      price_per_unit: "180",
      total_value: "180",
    }),
  );
}

describe("portfolio and tax report from stored data", () => {
  it("computes portfolio for each cost-basis method", async () => {
    for (const method of ["fifo", "lifo", "average_cost"] as const) {
      await writeSettings({
        default_currency: "CHF",
        cost_basis_method: method,
        wallets: [],
        exchanges: [],
        theme: "dark",
        platform_color: "green",
      });
      await seedTrades(`pf-${method}`);

      const res = await getPortfolio(
        new Request("http://localhost/api/portfolio?prices=BTC:180"),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        summary: {
          by_strategy: Record<string, { total_realized_gain_loss: string }>;
          realized_profit: string;
        };
        currency: string;
      };
      expect(body.currency).toBe("CHF");
      expect(body.summary.by_strategy[method]).toBeDefined();
      expect(body.summary.realized_profit).toBe("78");
      await truncateTransactions();
    }
  });

  it("builds tax report and CSV export for each cost-basis method", async () => {
    for (const method of ["fifo", "lifo", "average_cost"] as const) {
      await seedTrades(`tax-${method}`);

      const settingsRes = await putSettings(
        new Request("http://localhost/api/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            default_currency: "CHF",
            cost_basis_method: method,
            wallets: [],
            exchanges: [],
            theme: "dark",
            platform_color: "green",
          }),
        }),
      );
      expect(settingsRes.status).toBe(200);

      const tax = await getTax(
        new Request("http://localhost/api/reports/tax?year=2024"),
      );
      expect(tax.status).toBe(200);
      const report = (await tax.json()) as {
        year: number;
        method: string;
        events: unknown[];
        total_fees: string;
      };
      expect(report.year).toBe(2024);
      expect(report.method).toBe(method);
      expect(report.events).toHaveLength(1);
      expect(report.total_fees).toBe("2");

      const csv = await exportTax(
        new Request(
          "http://localhost/api/reports/export?year=2024&format=csv",
        ),
      );
      expect(csv.status).toBe(200);
      expect(csv.headers.get("Content-Type")).toContain("text/csv");
      expect(await csv.text()).toContain("Realized Gain/Loss");
      await truncateTransactions();
    }
  });
});
