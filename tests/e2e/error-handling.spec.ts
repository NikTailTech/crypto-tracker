import { expect, test } from "@playwright/test";
import {
  fixturePath,
  mockKrakenTicker,
  truncateDb,
} from "./helpers";

test.describe("Error handling", () => {
  test.beforeEach(async ({ page }) => {
    await truncateDb();
    await mockKrakenTicker(page);
  });

  test("invalid CSV shows an error and saves nothing", async ({
    page,
    request,
  }) => {
    await page.goto("/transactions");
    await page
      .getByTestId("transactions-import-input")
      .setInputFiles(fixturePath("invalid-import.csv"));

    await expect(page.getByTestId("transactions-import-message")).toBeVisible();
    await expect(page.getByTestId("transactions-import-message")).toContainText(
      /CSV must have|failed|error|columns/i,
    );

    const list = await request.get("/api/transactions");
    expect(list.ok()).toBeTruthy();
    const txs = (await list.json()) as unknown[];
    expect(txs).toHaveLength(0);

    await page.getByTestId("nav-dashboard").first().click();
    await expect(page.getByTestId("dashboard-holdings-table")).toHaveCount(0);
  });
});
