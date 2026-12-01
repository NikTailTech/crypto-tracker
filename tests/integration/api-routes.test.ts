import { describe, expect, it } from "vitest";
import {
  GET as listTransactions,
  POST as createTxRoute,
} from "@/app/api/transactions/route";
import {
  GET as getTx,
  DELETE as deleteTx,
  PATCH as patchTx,
} from "@/app/api/transactions/[id]/route";
import { GET as getSettings, PUT as putSettings } from "@/app/api/settings/route";
import { GET as getPrices, PUT as putPrices } from "@/app/api/prices/route";
import { sampleBuy } from "./helpers";

const params = (id: string) => ({ params: Promise.resolve({ id }) });

describe("API routes against real Postgres", () => {
  it("transactions: valid create, list, get, patch, delete", async () => {
    const payload = sampleBuy({ id: "api-tx-1" });
    const created = await createTxRoute(
      new Request("http://localhost/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    );
    expect(created.status).toBe(201);

    const list = await listTransactions();
    expect(list.status).toBe(200);
    const items = (await list.json()) as { id: string }[];
    expect(items.some((t) => t.id === "api-tx-1")).toBe(true);

    const one = await getTx(new Request("http://localhost/api/transactions/api-tx-1"), params("api-tx-1"));
    expect(one.status).toBe(200);

    const patched = await patchTx(
      new Request("http://localhost/api/transactions/api-tx-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: "updated" }),
      }),
      params("api-tx-1"),
    );
    expect(patched.status).toBe(200);
    expect(((await patched.json()) as { notes: string }).notes).toBe("updated");

    const deleted = await deleteTx(
      new Request("http://localhost/api/transactions/api-tx-1", {
        method: "DELETE",
      }),
      params("api-tx-1"),
    );
    expect(deleted.status).toBe(200);
  });

  it("transactions: invalid payload is rejected by Zod", async () => {
    const res = await createTxRoute(
      new Request("http://localhost/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "", type: "buy" }),
      }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/validation/i);
  });

  it("transactions: not-found cases", async () => {
    const missing = await getTx(
      new Request("http://localhost/api/transactions/missing"),
      params("missing"),
    );
    expect(missing.status).toBe(404);

    const deleted = await deleteTx(
      new Request("http://localhost/api/transactions/missing", {
        method: "DELETE",
      }),
      params("missing"),
    );
    expect(deleted.status).toBe(404);
  });

  it("settings: valid read/write and invalid write", async () => {
    const get = await getSettings();
    expect(get.status).toBe(200);

    const put = await putSettings(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          default_currency: "CHF",
          cost_basis_method: "lifo",
          wallets: ["a"],
          exchanges: ["b"],
          theme: "light",
          platform_color: "blue",
        }),
      }),
    );
    expect(put.status).toBe(200);

    const invalid = await putSettings(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cost_basis_method: "hifo" }),
      }),
    );
    expect(invalid.status).toBe(400);
  });

  it("prices: valid replace and invalid body", async () => {
    const put = await putPrices(
      new Request("http://localhost/api/prices", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          BTC: { CHF: "50000", EUR: "46000", USD: "52000" },
        }),
      }),
    );
    expect(put.status).toBe(200);

    const get = await getPrices();
    expect(get.status).toBe(200);
    const prices = (await get.json()) as { BTC?: { CHF?: string } };
    expect(prices.BTC?.CHF).toBe("50000");

    const invalid = await putPrices(
      new Request("http://localhost/api/prices", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify("nope"),
      }),
    );
    expect(invalid.status).toBe(400);
  });
});
