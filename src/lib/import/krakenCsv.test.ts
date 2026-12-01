import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { rowsFromCsv } from "@/lib/import/csvShared";
import {
  buildQuoteDisposal,
  ensureQuoteDisposals,
  isKrakenSpotTradesCsv,
  parseKrakenSpotTradesCsv,
  parseKrakenTime,
} from "@/lib/import/krakenCsv";
import type { Transaction } from "@/types";

const fixtures = path.join(process.cwd(), "tests/fixtures");

function loadFixture(name: string): string {
  return readFileSync(path.join(fixtures, name), "utf8");
}

describe("Kraken CSV parser", () => {
  it("parses a valid spot trades file", () => {
    const text = loadFixture("kraken-spot-valid.csv");
    const { headers, rows } = rowsFromCsv(text);
    expect(isKrakenSpotTradesCsv(headers)).toBe(true);
    const { transactions, errors } = parseKrakenSpotTradesCsv(rows);
    expect(errors).toEqual([]);
    expect(transactions.length).toBeGreaterThanOrEqual(2);
    expect(transactions[0]?.asset).toBe("BTC");
    expect(transactions[1]?.asset).toBe("ETH");
  });

  it("handles an empty file (headers only)", () => {
    const text = loadFixture("kraken-spot-empty.csv");
    const { headers, rows } = rowsFromCsv(text);
    expect(isKrakenSpotTradesCsv(headers)).toBe(true);
    expect(rows).toHaveLength(0);
    const { transactions, errors } = parseKrakenSpotTradesCsv(rows);
    expect(transactions).toEqual([]);
    expect(errors).toEqual([]);
  });

  it("rejects missing required columns", () => {
    const text = loadFixture("kraken-spot-missing-columns.csv");
    const { headers } = rowsFromCsv(text);
    expect(isKrakenSpotTradesCsv(headers)).toBe(false);
  });

  it("collects errors for malformed rows", () => {
    const text = loadFixture("kraken-spot-malformed.csv");
    const { rows } = rowsFromCsv(text);
    const { transactions, errors } = parseKrakenSpotTradesCsv(rows);
    expect(errors.length).toBeGreaterThanOrEqual(2);
    expect(errors.some((e) => /Invalid pair|Invalid Kraken time|missing/i.test(e))).toBe(
      true,
    );
    expect(transactions).toHaveLength(0);
  });

  it("accepts unknown asset codes as plain symbols", () => {
    const text = loadFixture("kraken-spot-unknown-asset.csv");
    const { rows } = rowsFromCsv(text);
    const { transactions, errors } = parseKrakenSpotTradesCsv(rows);
    expect(errors).toEqual([]);
    expect(transactions[0]?.asset).toBe("XYZ");
  });

  it("keeps duplicate txid rows (parser does not dedupe)", () => {
    // Current behavior: both rows are parsed; import route is responsible for skip-on-existing-id.
    const text = loadFixture("kraken-spot-duplicates.csv");
    const { rows } = rowsFromCsv(text);
    const { transactions, errors } = parseKrakenSpotTradesCsv(rows);
    expect(errors).toEqual([]);
    expect(transactions.filter((t) => t.id === "TDUP-1")).toHaveLength(2);
  });

  it("parses different date formats", () => {
    const text = loadFixture("kraken-spot-date-formats.csv");
    const { rows } = rowsFromCsv(text);
    const { transactions, errors } = parseKrakenSpotTradesCsv(rows);
    expect(errors).toEqual([]);
    expect(transactions).toHaveLength(3);
    expect(transactions[0]?.date).toBe("2024-04-01T08:00:00.123Z");
    expect(transactions[1]?.date).toBe("2024-04-02T09:15:30.000Z");
    expect(transactions[2]?.date).toMatch(/^2024-04-03T/);
  });

  it("uses injected clock for empty timestamps", () => {
    expect(
      parseKrakenTime("", () => new Date("2020-01-01T00:00:00.000Z")),
    ).toBe("2020-01-01T00:00:00.000Z");
  });

  it("builds quote disposals for USD-paid buys and skips when already present", () => {
    const buy: Transaction = {
      id: "buy-ada",
      date: "2024-01-01T00:00:00.000Z",
      type: "buy",
      asset: "ADA",
      amount: "100",
      price_per_unit: "0.5",
      total_value: "50",
      fee: "0",
      fee_asset: "USD",
      currency: "USD",
      wallet: "Kraken",
      exchange: "Kraken",
      notes: "",
    };
    const disposal = buildQuoteDisposal(buy);
    expect(disposal?.asset).toBe("USD");
    expect(disposal?.type).toBe("sell");
    expect(buildQuoteDisposal({ ...buy, type: "sell" })).toBeNull();
    expect(buildQuoteDisposal({ ...buy, currency: "CHF" })).toBeNull();

    const withExtra = ensureQuoteDisposals([buy]);
    expect(withExtra.some((t) => t.id === "buy-ada-quote")).toBe(true);
    expect(ensureQuoteDisposals(withExtra)).toHaveLength(withExtra.length);
  });

  it("maps fiat buy fees in quote currency", () => {
    const { transactions, errors } = parseKrakenSpotTradesCsv([
      {
        txid: "FIAT-1",
        pair: "USD/CHF",
        time: "2024-01-01 12:00:00",
        type: "buy",
        price: "0.8",
        cost: "80",
        fee: "0.2",
        vol: "100",
      },
    ]);
    expect(errors).toEqual([]);
    expect(transactions[0]?.fee_asset).toBe("CHF");
    expect(transactions[0]?.fee).toBe("0.2");
  });

  it("maps sells and non-fiat quote pairs", () => {
    const { transactions, errors } = parseKrakenSpotTradesCsv([
      {
        txid: "SELL-1",
        pair: "BTC/USDT",
        time: "2024-01-01 12:00:00",
        type: "sell",
        price: "40000",
        cost: "400",
        fee: "1",
        vol: "0.01",
      },
      {
        txid: "OTHER-1",
        pair: "BTC/CHF",
        time: "2024-01-01 13:00:00",
        type: "market",
        price: "40000",
        cost: "40",
        fee: "0",
        vol: "0.001",
      },
    ]);
    expect(errors).toEqual([]);
    expect(transactions[0]?.type).toBe("sell");
    expect(transactions[0]?.currency).toBeUndefined();
    expect(transactions[1]?.type).toBe("buy");
  });
});
