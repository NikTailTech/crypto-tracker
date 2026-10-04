import { NextResponse } from "next/server";
import { fetchKrakenPrices } from "@/lib/krakenPrices";
import { upsertPricesMulti, writeExchangeRates } from "@/lib/storage";

/**
 * POST /api/prices/refresh
 * Pull BTC, ETH, ADA, USD last prices from Kraken (CHF / EUR / USD) and upsert.
 */
export async function POST() {
  try {
    const refreshed = await fetchKrakenPrices();
    await upsertPricesMulti(refreshed.prices);
    await writeExchangeRates(refreshed.exchangeRates);

    return NextResponse.json({
      ok: true,
      source: "kraken",
      updatedAt: refreshed.updatedAt,
      prices: refreshed.prices,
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
