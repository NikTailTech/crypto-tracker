import { NextResponse } from "next/server";
import {
  fetchKrakenPrices,
  KRAKEN_PRICE_ASSETS,
} from "@/lib/krakenPrices";
import {
  readPricesMulti,
  upsertPricesMulti,
  writeExchangeRates,
} from "@/lib/storage";
import type { PricesMultiMap } from "@/lib/priceTypes";

const KRAKEN_ASSET_SET = new Set<string>(KRAKEN_PRICE_ASSETS);

/**
 * POST /api/prices/refresh
 * Refresh Kraken quotes only for assets already registered in Prices.
 */
export async function POST() {
  try {
    const existing = await readPricesMulti();
    const registered = Object.keys(existing);

    if (registered.length === 0) {
      return NextResponse.json(
        {
          error:
            "Add at least one token in Prices before refreshing from Kraken.",
        },
        { status: 400 },
      );
    }

    const assetsToRefresh = registered.filter((asset) =>
      KRAKEN_ASSET_SET.has(asset),
    );

    if (assetsToRefresh.length === 0) {
      return NextResponse.json(
        {
          error:
            "None of your registered tokens are supported by Kraken refresh (BTC, ETH, ADA, USD). Add one of those first.",
        },
        { status: 400 },
      );
    }

    const refreshed = await fetchKrakenPrices();
    const filtered: PricesMultiMap = {};
    for (const asset of assetsToRefresh) {
      const quotes = refreshed.prices[asset];
      if (quotes) filtered[asset] = quotes;
    }

    await upsertPricesMulti(filtered);
    await writeExchangeRates(refreshed.exchangeRates);

    return NextResponse.json({
      ok: true,
      source: "kraken",
      updatedAt: refreshed.updatedAt,
      updatedAssets: Object.keys(filtered),
      prices: filtered,
      exchangeRates: refreshed.exchangeRates,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      {
        error:
          e instanceof Error ? e.message : "Failed to refresh prices from Kraken",
      },
      { status: 502 },
    );
  }
}
