import { NextResponse } from "next/server";
import {
  readPricesMulti,
  writePricesMulti,
  isPriceCurrency,
  PRICE_CURRENCIES,
  type PriceCurrency,
  type PricesMultiMap,
} from "@/lib/storage";

export async function GET() {
  try {
    const prices = await readPricesMulti();
    return NextResponse.json(prices);
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to read prices" },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Body must be an object of symbol -> { CHF?, USD?, EUR? }" },
        { status: 400 },
      );
    }

    const prices: PricesMultiMap = {};
    for (const [symbol, value] of Object.entries(body)) {
      if (symbol === "updated_at") continue;
      const asset = symbol.trim().toUpperCase();
      if (!asset) continue;

      // Legacy: string / number -> CHF
      if (typeof value === "string" && value.trim() !== "") {
        prices[asset] = { CHF: value.trim() };
        continue;
      }
      if (typeof value === "number" && !Number.isNaN(value)) {
        prices[asset] = { CHF: String(value) };
        continue;
      }
      if (!value || typeof value !== "object") continue;

      const entry = value as Record<string, unknown>;
      // Legacy single entry: { value, currency }
      if ("value" in entry) {
        const priceValue =
          typeof entry.value === "number"
            ? String(entry.value)
            : typeof entry.value === "string"
              ? entry.value.trim()
              : "";
        if (!priceValue) continue;
        const currency: PriceCurrency = isPriceCurrency(entry.currency)
          ? entry.currency
          : "CHF";
        prices[asset] = { ...(prices[asset] ?? {}), [currency]: priceValue };
        continue;
      }

      const byCurrency: Partial<Record<PriceCurrency, string>> = {};
      for (const currency of PRICE_CURRENCIES) {
        const raw = entry[currency];
        if (typeof raw === "number" && !Number.isNaN(raw)) {
          byCurrency[currency] = String(raw);
        } else if (typeof raw === "string" && raw.trim() !== "") {
          byCurrency[currency] = raw.trim();
        }
      }
      if (Object.keys(byCurrency).length > 0) {
        prices[asset] = byCurrency;
      }
    }

    await writePricesMulti(prices);
    return NextResponse.json(prices);
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to save prices" },
      { status: 500 },
    );
  }
}
