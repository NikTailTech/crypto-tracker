import { describe, expect, it } from "vitest";
import { normalizeDecimal, rowsFromCsv } from "@/lib/import/csvShared";
import {
  isKrakenSpotTradesCsv,
  parseKrakenSpotTradesCsv,
  parseKrakenTime,
} from "@/lib/import/krakenCsv";
import { escapeCsvValue } from "../../reports/export/route";

describe("CSV helpers", () => {
  it("normalizes European and standard decimal formats", () => {
    expect(normalizeDecimal("1.234,56")).toBe("1234.56");
    expect(normalizeDecimal("1234.56")).toBe("1234.56");
    expect(normalizeDecimal("0,5")).toBe("0.5");
  });

  it("escapes CSV values with commas, quotes, or newlines", () => {
    expect(escapeCsvValue("BTC")).toBe("BTC");
    expect(escapeCsvValue("A,B")).toBe("\"A,B\"");
    expect(escapeCsvValue("A\"B")).toBe("\"A\"\"B\"");
  });
});

describe("Kraken spot trades CSV", () => {
  const sample = `"txid","ordertxid","pair","aclass","subclass","time","type","ordertype","price","cost","fee","vol","margin","misc","ledgers","posttxid","posstatuscode","cprice","ccost","cfee","cvol","cmargin","net","trades"
"TALEKH-JLBYD-GLFKI4","OWOTKQ-3MYSR-5WWLYP","BTC/CHF","forex","crypto","2026-03-03 08:37:45.1941","buy","limit",53027.20000,199.09911,0.49775,0.00375466,0.00000,"","LHUQLH-J7J6W-CKKKUS","TKH2SE-M7IF5-CFI7LT","","","","","","","",""
"TARXVB-J2JYW-EU5PZZ","OKX62S-J5AI6-7KKUW4","ADA/USD","forex","crypto","2026-03-27 08:03:08.2334","buy","limit",0.254705,125.240000,0.313100,491.70609136,0.000000,"","LGQHPA-UWXLT-RZB4N3","TKH2SE-M7IF5-CFI7LT","","","","","","","",""
"TAMM46-ARYQJ-5F6XIH","O2XA4W-OSAVG-3QBJFF","USD/CHF","forex","fiat","2026-03-03 08:40:49.1858","buy","limit",0.78389,58.53955,0.11708,74.67827082,0.00000,"","L362LU-SYGLI-2ZMYAA","TKH2SE-M7IF5-CFI7LT","","","","","","","",""`;

  it("detects Kraken headers", () => {
    const { headers } = rowsFromCsv(sample);
    expect(isKrakenSpotTradesCsv(headers)).toBe(true);
    expect(isKrakenSpotTradesCsv(["date", "type", "asset", "amount"])).toBe(
      false,
    );
  });

  it("parses Kraken UTC timestamps", () => {
    expect(parseKrakenTime("2026-03-03 08:37:45.1941")).toBe(
      "2026-03-03T08:37:45.194Z",
    );
  });

  it("maps crypto and fiat rows and disposes USD spent on ADA", () => {
    const { rows } = rowsFromCsv(sample);
    const { transactions, errors } = parseKrakenSpotTradesCsv(rows);
    expect(errors).toEqual([]);
    expect(transactions).toHaveLength(4);

    expect(transactions[0]).toMatchObject({
      id: "TALEKH-JLBYD-GLFKI4",
      type: "buy",
      asset: "BTC",
      amount: "0.00375466",
      price_per_unit: "53027.2",
      total_value: "199.09911",
      fee: "0.49775",
      fee_asset: "CHF",
      currency: "CHF",
      exchange: "Kraken",
      wallet: "Kraken",
    });

    expect(transactions[1]).toMatchObject({
      id: "TARXVB-J2JYW-EU5PZZ",
      type: "buy",
      asset: "ADA",
      currency: "USD",
      fee_asset: "USD",
    });

    expect(transactions[2]).toMatchObject({
      id: "TARXVB-J2JYW-EU5PZZ-quote",
      type: "sell",
      asset: "USD",
      currency: "USD",
      price_per_unit: "1",
      fee: "0",
    });
    expect(transactions[2].amount).toBe("125.5531");
    expect(transactions[2].total_value).toBe("125.5531");

    expect(transactions[3]).toMatchObject({
      id: "TAMM46-ARYQJ-5F6XIH",
      asset: "USD",
      currency: "CHF",
      amount: "74.67827082",
    });
  });
});
