import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { rowsFromCsv } from "@/lib/import/csvShared";
import {
  isKrakenLedgerCsv,
  parseKrakenLedgerCsv,
} from "@/lib/import/krakenLedger";

const fixtures = path.join(process.cwd(), "tests/fixtures");

describe("Kraken ledger CSV parser", () => {
  it("parses deposits, trades, and rewards", () => {
    const text = readFileSync(
      path.join(fixtures, "kraken-ledger-valid.csv"),
      "utf8",
    );
    const { headers, rows } = rowsFromCsv(text);
    expect(isKrakenLedgerCsv(headers)).toBe(true);
    const { transactions, errors } = parseKrakenLedgerCsv(rows, headers);
    expect(errors).toEqual([]);
    expect(transactions.some((t) => t.type === "transfer")).toBe(true);
    expect(transactions.some((t) => t.asset === "BTC")).toBe(true);
    expect(transactions.some((t) => t.type === "staking_reward")).toBe(true);
  });

  it("rejects non-ledger headers", () => {
    expect(isKrakenLedgerCsv(["txid", "pair", "time", "type"])).toBe(false);
  });

  it("handles empty ledger rows", () => {
    const { transactions, errors } = parseKrakenLedgerCsv([], [
      "txid",
      "refid",
      "time",
      "type",
      "subtype",
      "aclass",
      "subclass",
      "asset",
      "wallet",
      "amount",
      "fee",
      "balance",
      "amountusd",
      "feeusd",
      "balanceusd",
      "feecurrency",
    ]);
    expect(transactions).toEqual([]);
    expect(errors).toEqual([]);
  });
});
