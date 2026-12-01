import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
  mockKrakenTicker,
  seedCostBasisScenario,
  truncateDb,
} from "./helpers";


test.describe("Tax report export", () => {
  test.beforeEach(async ({ page, request }) => {
    await truncateDb();
    await seedCostBasisScenario(request);
    await mockKrakenTicker(page);
  });

  test("exports CSV and JSON for the selected year", async ({ page }) => {
    await page.goto("/reports");
    await page.getByTestId("reports-year-select").selectOption("2024");
    await expect(page.getByTestId("reports-method")).toContainText("fifo", {
      ignoreCase: true,
    });

    const csvDownloadPromise = page.waitForEvent("download");
    await page.getByTestId("reports-export-csv").click();
    const csvDownload = await csvDownloadPromise;
    expect(csvDownload.suggestedFilename()).toMatch(/taxable-events-2024\.csv/);
    const csvPath = await csvDownload.path();
    expect(csvPath).toBeTruthy();
    const csvText = readFileSync(csvPath!, "utf8");
    expect(csvText).toContain(
      "Date,Asset,Amount,Cost Basis,Proceeds,Realized Gain/Loss",
    );
    expect(csvText).toContain("BTC");
    expect(csvText).toContain("150");

    const jsonDownloadPromise = page.waitForEvent("download");
    await page.getByTestId("reports-export-json").click();
    const jsonDownload = await jsonDownloadPromise;
    expect(jsonDownload.suggestedFilename()).toMatch(/tax-report-2024\.json/);
    const jsonPath = await jsonDownload.path();
    expect(jsonPath).toBeTruthy();
    const jsonText = readFileSync(jsonPath!, "utf8");

    const parsed = JSON.parse(jsonText) as {
      year: number;
      method: string;
      events: unknown[];
      total_realized_gain_loss: string;
    };
    expect(parsed.year).toBe(2024);
    expect(parsed.method).toBe("fifo");
    expect(parsed.events).toHaveLength(1);
    expect(parsed.total_realized_gain_loss).toBe("150");
  });
});
