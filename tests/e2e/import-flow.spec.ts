import { expect, test } from "@playwright/test";
import {
  fixturePath,
  mockKrakenTicker,
  truncateDb,
} from "./helpers";

test.describe("Import flow", () => {
  test.beforeEach(async ({ page }) => {
    await truncateDb();
    await mockKrakenTicker(page);
  });

  test("uploads Kraken CSV and shows holdings on the dashboard", async ({
    page,
  }) => {
    await page.goto("/transactions");
    await page.getByTestId("transactions-import-input").setInputFiles(
      fixturePath("kraken-spot-valid.csv"),
    );

    await expect(page.getByTestId("transactions-import-message")).toContainText(
      /Imported \d+/,
    );
    await expect(page.getByTestId("transactions-table")).toContainText("BTC");
    await expect(page.getByTestId("transactions-table")).toContainText("ETH");

    await page.getByTestId("nav-dashboard").first().click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByTestId("dashboard-holdings-table")).toBeVisible();
    await expect(page.getByTestId("dashboard-holding-BTC")).toContainText("BTC");
    await expect(page.getByTestId("dashboard-holding-ETH")).toContainText("ETH");

    // Cost basis lives on the asset detail page.
    await page.goto("/assets/BTC");
    await expect(page.getByTestId("asset-balance")).toBeVisible();
    await expect(page.getByTestId("asset-cost-basis")).toBeVisible();
    await expect(page.getByTestId("asset-cost-basis")).not.toHaveText("—");
  });
});
