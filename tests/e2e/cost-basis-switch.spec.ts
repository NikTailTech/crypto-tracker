import { expect, test } from "@playwright/test";
import {
  EXPECTED_GAINS,
  mockKrakenTicker,
  seedCostBasisScenario,
  truncateDb,
} from "./helpers";

test.describe("Cost-basis switch", () => {
  test.beforeEach(async ({ page, request }) => {
    await truncateDb();
    await seedCostBasisScenario(request);
    await mockKrakenTicker(page);
  });

  test("switching FIFO / LIFO / average cost changes realized gain on reports", async ({
    page,
  }) => {
    // Dashboard strategy table always shows all three (sanity check).
    await page.goto("/dashboard");
    await expect(
      page.getByTestId("dashboard-strategy-fifo-realized"),
    ).toContainText("150,00");
    await expect(
      page.getByTestId("dashboard-strategy-lifo-realized"),
    ).toContainText("50,00");
    await expect(
      page.getByTestId("dashboard-strategy-average_cost-realized"),
    ).toContainText("100,00");

    for (const [method, gain] of Object.entries(EXPECTED_GAINS) as [
      keyof typeof EXPECTED_GAINS,
      string,
    ][]) {
      await page.getByTestId("nav-settings").first().click();
      await page.getByTestId("settings-cost-basis-method").selectOption(method);
      await page.getByTestId("settings-save").click();
      await expect(page.getByTestId("settings-message")).toContainText(
        "Settings saved",
      );

      await page.getByTestId("nav-reports").first().click();
      await page.getByTestId("reports-year-select").selectOption("2024");
      await expect(page.getByTestId("reports-method")).toContainText(
        method === "average_cost" ? "average cost" : method,
        { ignoreCase: true },
      );

      // Single same-year lot disposal → short-term holds the full realized gain.
      await expect(page.getByTestId("reports-short-term")).toContainText(
        `${gain},00`,
      );
    }
  });
});

