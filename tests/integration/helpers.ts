import { readFileSync } from "node:fs";
import path from "node:path";
import type { Transaction } from "@/types";

export function fixturePath(name: string): string {
  return path.join(process.cwd(), "tests/fixtures", name);
}

export function loadFixture(name: string): string {
  return readFileSync(fixturePath(name), "utf8");
}

export function sampleBuy(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: overrides.id ?? "tx-buy-1",
    date: overrides.date ?? "2024-01-01T00:00:00.000Z",
    type: overrides.type ?? "buy",
    asset: overrides.asset ?? "BTC",
    amount: overrides.amount ?? "1",
    price_per_unit: overrides.price_per_unit ?? "100",
    total_value: overrides.total_value ?? "100",
    fee: overrides.fee ?? "0",
    fee_asset: overrides.fee_asset ?? "CHF",
    currency: overrides.currency ?? "CHF",
    wallet: overrides.wallet ?? "Kraken",
    exchange: overrides.exchange ?? "Kraken",
    notes: overrides.notes ?? "",
    ...(overrides.fee_price_per_unit
      ? { fee_price_per_unit: overrides.fee_price_per_unit }
      : {}),
  };
}

export async function jsonOf(response: Response): Promise<unknown> {
  return response.json();
}
