import { d, roundDecimalPlaces, toDecimalString } from "@/lib/decimal";
import type { PriceCurrency } from "@/lib/priceTypes";
import type { PricesMultiMap } from "@/lib/priceTypes";

const KRAKEN_TICKER_URL = "https://api.kraken.com/0/public/Ticker";

/** Assets we refresh from Kraken. */
export const KRAKEN_PRICE_ASSETS = ["BTC", "ETH", "ADA", "USD"] as const;

/** Quote currencies stored for each asset. */
export const KRAKEN_QUOTE_CURRENCIES: PriceCurrency[] = ["CHF", "EUR", "USD"];

/** Pairs requested in one public ticker call (no API key). */
const TICKER_PAIRS = [
  "XBTCHF",
  "XXBTZEUR",
  "XXBTZUSD",
  "ETHCHF",
  "XETHZEUR",
  "XETHZUSD",
  "ADAEUR",
  "ADAUSD",
  "USDCHF",
  "EURUSD",
  "EURCHF",
].join(",");

type KrakenTickerResult = Record<
  string,
  {
    c?: [string, string];
  }
>;

function lastTrade(result: KrakenTickerResult, keys: string[]): string | null {
  for (const key of keys) {
    const price = result[key]?.c?.[0];
    if (price && !Number.isNaN(Number.parseFloat(price))) {
      return roundDecimalPlaces(price);
    }
  }
  return null;
}

function requirePrice(label: string, value: string | null): string {
  if (!value) {
    throw new Error(`Kraken did not return a price for ${label}`);
  }
  return value;
}

function q(value: string): string {
  return roundDecimalPlaces(value);
}

export interface KrakenPriceRefreshResult {
  prices: PricesMultiMap;
  /** Useful FX pairs discovered while refreshing. */
  exchangeRates: {
    "USD/CHF": string;
    "CHF/USD": string;
  };
  updatedAt: string;
}

/**
 * Fetch BTC/ETH/ADA/USD last prices in CHF, EUR, and USD from Kraken public API.
 * ADA/CHF and USD/EUR are derived when Kraken has no direct pair.
 */
export async function fetchKrakenPrices(): Promise<KrakenPriceRefreshResult> {
  const res = await fetch(`${KRAKEN_TICKER_URL}?pair=${TICKER_PAIRS}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Kraken ticker HTTP ${res.status}`);
  }

  const body = (await res.json()) as {
    error?: string[];
    result?: KrakenTickerResult;
  };
  if (body.error && body.error.length > 0) {
    throw new Error(`Kraken ticker error: ${body.error.join(", ")}`);
  }
  const result = body.result ?? {};

  const btcChf = requirePrice("BTC/CHF", lastTrade(result, ["XBTCHF"]));
  const btcEur = requirePrice(
    "BTC/EUR",
    lastTrade(result, ["XXBTZEUR", "XBTEUR"]),
  );
  const btcUsd = requirePrice(
    "BTC/USD",
    lastTrade(result, ["XXBTZUSD", "XBTUSD"]),
  );

  const ethChf = requirePrice("ETH/CHF", lastTrade(result, ["ETHCHF"]));
  const ethEur = requirePrice(
    "ETH/EUR",
    lastTrade(result, ["XETHZEUR", "ETHEUR"]),
  );
  const ethUsd = requirePrice(
    "ETH/USD",
    lastTrade(result, ["XETHZUSD", "ETHUSD"]),
  );

  const adaEur = requirePrice("ADA/EUR", lastTrade(result, ["ADAEUR"]));
  const adaUsd = requirePrice("ADA/USD", lastTrade(result, ["ADAUSD"]));

  const usdChf = requirePrice("USD/CHF", lastTrade(result, ["USDCHF"]));
  const eurUsd = requirePrice(
    "EUR/USD",
    lastTrade(result, ["ZEURZUSD", "EURUSD"]),
  );
  const eurChf = lastTrade(result, ["EURCHF"]);

  const adaChf = q(toDecimalString(d(adaUsd).times(usdChf)));
  const usdEur = q(toDecimalString(d(1).div(eurUsd)));

  const prices: PricesMultiMap = {
    BTC: { CHF: btcChf, EUR: btcEur, USD: btcUsd },
    ETH: { CHF: ethChf, EUR: ethEur, USD: ethUsd },
    ADA: { CHF: adaChf, EUR: adaEur, USD: adaUsd },
    USD: { CHF: usdChf, EUR: usdEur, USD: "1" },
  };

  void eurChf;

  return {
    prices,
    exchangeRates: {
      "USD/CHF": usdChf,
      "CHF/USD": q(toDecimalString(d(1).div(usdChf))),
    },
    updatedAt: new Date().toISOString(),
  };
}
