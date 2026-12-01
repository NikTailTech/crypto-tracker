import { describe, expect, it } from "vitest";
import { POST as importCsv } from "@/app/api/import/csv/route";
import { readTransactions } from "@/lib/storage";
import { loadFixture } from "./helpers";

async function postCsv(filename: string): Promise<Response> {
  const text = loadFixture(filename);
  const form = new FormData();
  form.append(
    "file",
    new File([text], filename, { type: "text/csv" }),
  );
  return importCsv(
    new Request("http://localhost/api/import/csv", {
      method: "POST",
      body: form,
    }),
  );
}

describe("Kraken CSV import (integration)", () => {
  it("imports spot trades through the real route and persists them", async () => {
    const res = await postCsv("kraken-spot-valid.csv");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      format: string;
      imported: number;
      errors: string[];
    };
    expect(body.format).toBe("kraken");
    expect(body.imported).toBeGreaterThanOrEqual(2);
    expect(body.errors).toEqual([]);

    const stored = await readTransactions();
    expect(stored.some((t) => t.id === "TVALID-1")).toBe(true);
    expect(stored.some((t) => t.asset === "BTC")).toBe(true);
    expect(stored.some((t) => t.asset === "ETH")).toBe(true);
  });

  it("re-importing the same file skips duplicates (documents current behavior)", async () => {
    // Current behavior: existing IDs are skipped with an error message; no duplicate rows.
    const first = await postCsv("kraken-spot-valid.csv");
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as { imported: number };
    const afterFirst = await readTransactions();

    const second = await postCsv("kraken-spot-valid.csv");
    expect(second.status).toBe(200);
    const secondBody = (await second.json()) as {
      imported: number;
      errors: string[];
    };
    expect(secondBody.imported).toBe(0);
    expect(secondBody.errors.some((e) => /already exists/i.test(e))).toBe(true);

    const afterSecond = await readTransactions();
    expect(afterSecond).toHaveLength(afterFirst.length);
    expect(firstBody.imported).toBeGreaterThan(0);
  });
});
