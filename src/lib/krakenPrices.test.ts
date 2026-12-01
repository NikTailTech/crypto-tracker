import { describe, expect, it, vi } from "vitest";
import {
  fetchKrakenPrices,
  mapKrakenTickerToPrices,
} from "@/lib/krakenPrices";

const tickerOk = {
  XBTCHF: { c: ["50000", "1"] as [string, string] },
  XXBTZEUR: { c: ["46000", "1"] as [string, string] },
  XXBTZUSD: { c: ["52000", "1"] as [string, string] },
  ETHCHF: { c: ["3000", "1"] as [string, string] },
  XETHZEUR: { c: ["2800", "1"] as [string, string] },
  XETHZUSD: { c: ["3100", "1"] as [string, string] },
  ADAEUR: { c: ["0.4", "1"] as [string, string] },
  ADAUSD: { c: ["0.45", "1"] as [string, string] },
  USDCHF: { c: ["0.9", "1"] as [string, string] },
  EURUSD: { c: ["1.1", "1"] as [string, string] },
};

describe("price refresh", () => {
  it("maps a successful ticker payload", () => {
    const mapped = mapKrakenTickerToPrices(tickerOk, "2024-01-01T00:00:00.000Z");
    expect(mapped.prices.BTC?.CHF).toBe("50000");
    expect(mapped.prices.ETH?.USD).toBe("3100");
    expect(mapped.exchangeRates["USD/CHF"]).toBe("0.9");
    expect(mapped.updatedAt).toBe("2024-01-01T00:00:00.000Z");
  });

  it("fetches successfully with injected fetch/now", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ error: [], result: tickerOk }),
    );
    const result = await fetchKrakenPrices({
      fetch: fetchMock as unknown as typeof fetch,
      now: () => new Date("2024-03-01T00:00:00.000Z"),
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result.updatedAt).toBe("2024-03-01T00:00:00.000Z");
    expect(result.prices.ADA?.EUR).toBe("0.4");
  });

  it("throws on HTTP API failure", async () => {
    const fetchMock = vi.fn(async () =>
      new Response("boom", { status: 500, statusText: "Server Error" }),
    );
    await expect(
      fetchKrakenPrices({ fetch: fetchMock as unknown as typeof fetch }),
    ).rejects.toThrow(/Kraken ticker HTTP 500/);
  });

  it("throws on rate limit (429)", async () => {
    const fetchMock = vi.fn(async () =>
      new Response("slow down", { status: 429, statusText: "Too Many Requests" }),
    );
    await expect(
      fetchKrakenPrices({ fetch: fetchMock as unknown as typeof fetch }),
    ).rejects.toThrow(/Kraken ticker HTTP 429/);
  });

  it("throws on fetch timeout / network error", async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error("AbortError: The operation was aborted");
    });
    await expect(
      fetchKrakenPrices({ fetch: fetchMock as unknown as typeof fetch }),
    ).rejects.toThrow(/AbortError/);
  });

  it("throws on Kraken error array in body", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ error: ["EGeneral:Invalid arguments"], result: {} }),
    );
    await expect(
      fetchKrakenPrices({ fetch: fetchMock as unknown as typeof fetch }),
    ).rejects.toThrow(/Kraken ticker error/);
  });

  it("throws on malformed response missing required pairs", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ error: [], result: { XBTCHF: { c: ["1", "1"] } } }),
    );
    await expect(
      fetchKrakenPrices({ fetch: fetchMock as unknown as typeof fetch }),
    ).rejects.toThrow(/Kraken did not return a price/);
  });

  it("throws when JSON body is not a ticker payload", async () => {
    const fetchMock = vi.fn(async () => Response.json(null));
    await expect(
      fetchKrakenPrices({ fetch: fetchMock as unknown as typeof fetch }),
    ).rejects.toThrow();
  });
});
