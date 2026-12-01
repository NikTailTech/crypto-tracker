import { describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import {
  createTransaction,
  deleteTransaction,
  getTransactionById,
  upsertPricesMulti,
  writePricesMulti,
} from "@/lib/storage";
import { sampleBuy } from "./helpers";

describe("database constraints", () => {
  it("enforces unique transaction ids on create", async () => {
    await createTransaction(sampleBuy({ id: "dup-1" }));
    await expect(createTransaction(sampleBuy({ id: "dup-1" }))).rejects.toThrow();
  });

  it("deletes a transaction without leaving a readable row", async () => {
    await createTransaction(sampleBuy({ id: "del-1" }));
    expect(await getTransactionById("del-1")).not.toBeNull();
    expect(await deleteTransaction("del-1")).toBe(true);
    expect(await getTransactionById("del-1")).toBeNull();
    expect(await deleteTransaction("del-1")).toBe(false);
  });

  it("enforces unique (asset, currency) on prices", async () => {
    await writePricesMulti({
      BTC: { CHF: "100", USD: "110" },
    });
    // Upsert same pair should succeed (update path).
    await upsertPricesMulti({ BTC: { CHF: "120" } });

    const db = getDb();
    const { Temporal } = await import("@/lib/temporal");
    await expect(
      db.orm.public.Price.create({
        asset: "BTC",
        currency: "CHF",
        value: "999" as never,
        updatedAt: Temporal.Now.instant(),
      }),
    ).rejects.toThrow();
  });
});

