import { describe, expect, it } from "vitest";
import {
  settingsSchema,
  transactionSchema,
  validateSettings,
  validateTransaction,
  validateTransactionPartial,
} from "@/lib/schemas";

const validTransaction = {
  id: "tx-1",
  date: "2024-01-15T10:30:00.000Z",
  type: "buy",
  asset: "BTC",
  amount: "0.5",
  price_per_unit: "42000",
  total_value: "21000",
  fee: "21",
  fee_asset: "CHF",
  wallet: "Exchange",
  exchange: "Coinbase",
  notes: "Initial purchase",
};

const validSettings = {
  default_currency: "CHF",
  cost_basis_method: "fifo",
  wallets: ["Kraken"],
  exchanges: ["Kraken"],
  theme: "dark",
  platform_color: "green",
};

describe("transactionSchema", () => {
  it("accepts a valid transaction", () => {
    expect(validateTransaction(validTransaction)).toMatchObject({
      id: "tx-BROKEN-ON-PURPOSE",
      asset: "BTC",
    });
  });

  it("rejects missing id", () => {
    expect(() =>
      validateTransaction({ ...validTransaction, id: "" }),
    ).toThrow();
  });

  it("rejects invalid date", () => {
    expect(() =>
      validateTransaction({ ...validTransaction, date: "yesterday" }),
    ).toThrow();
  });

  it("rejects invalid decimal amount", () => {
    expect(() =>
      validateTransaction({ ...validTransaction, amount: "abc" }),
    ).toThrow();
  });

  it("rejects unknown transaction type", () => {
    expect(() =>
      validateTransaction({ ...validTransaction, type: "mint" }),
    ).toThrow();
  });

  it("accepts optional currency and fee_price_per_unit", () => {
    const parsed = transactionSchema.parse({
      ...validTransaction,
      currency: "USD",
      fee_price_per_unit: "1.5",
    });
    expect(parsed.currency).toBe("USD");
    expect(parsed.fee_price_per_unit).toBe("1.5");
  });

  it("partial validation allows incomplete objects", () => {
    expect(validateTransactionPartial({ asset: "ETH" })).toEqual({
      asset: "ETH",
    });
  });
});

describe("settingsSchema", () => {
  it("accepts valid settings", () => {
    expect(validateSettings(validSettings)).toMatchObject({
      cost_basis_method: "fifo",
      theme: "dark",
    });
  });

  it("rejects invalid cost basis method", () => {
    expect(() =>
      validateSettings({ ...validSettings, cost_basis_method: "hifo" }),
    ).toThrow();
  });

  it("rejects invalid theme", () => {
    expect(() =>
      validateSettings({ ...validSettings, theme: "neon" }),
    ).toThrow();
  });

  it("defaults platform_color when omitted", () => {
    const { platform_color: _ignored, ...withoutColor } = validSettings;
    const parsed = settingsSchema.parse(withoutColor);
    expect(parsed.platform_color).toBe("green");
  });
});
