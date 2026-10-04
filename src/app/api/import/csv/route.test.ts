import { describe, expect, it } from "vitest";
import { normalizeDecimal, rowsFromCsv } from "@/lib/import/csvShared";
import {
  isKrakenSpotTradesCsv,
  parseKrakenSpotTradesCsv,
  parseKrakenTime,
} from "@/lib/import/krakenCsv";
import {
  isKrakenLedgerCsv,
  parseKrakenLedgerCsv,
} from "@/lib/import/krakenLedger";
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
    expect(transactions.length).toBeGreaterThanOrEqual(4);
    expect(transactions[0]?.asset).toBe("BTC");
    expect(transactions.some((t) => t.id.endsWith("-quote"))).toBe(true);
  });
});

describe("Kraken ledger CSV (source of truth)", () => {
  const sample = `"txid","refid","time","type","subtype","aclass","subclass","asset","wallet","amount","fee","balance","amountusd","feeusd","balanceusd","feecurrency"
"LHJ2UY-F3BEZ-6VDC7P","FTdep","2026-03-02 07:00:45","deposit","","currency","fiat","CHF","spot / main",1.0000,0,1.0000,1.2,0,1.2,""
"LZY3UK-Z5QQ6-MR4I3X","TALEKH-JLBYD-GLFKI4","2026-03-03 08:37:45","trade","tradespot","currency","fiat","CHF","spot / main",-199.0991,0.4978,300.4031,-255,0.6,385,"CHF"
"LHUQLH-J7J6W-CKKKUS","TALEKH-JLBYD-GLFKI4","2026-03-03 08:37:45","trade","tradespot","currency","crypto","BTC","spot / main",0.0037546600,0,0.0037546600,199,0,199,""
"LJTEWZ-2NIMC-KGI4EL","TL3RH6-N5PKG-RZP235","2026-03-03 08:39:13","trade","tradespot","currency","fiat","CHF","spot / main",-112.2371,0,187.2628,-144,0,240,""
"LBBPG6-P7P5V-FJ5KBE","TL3RH6-N5PKG-RZP235","2026-03-03 08:39:13","trade","tradespot","currency","crypto","ETH","spot / main",0.0725078300,0.0001812700,0.0723265600,112,0.28,112,"ETH"
"LD6PVC-LT7KR-OTELKA","RFWD","2026-09-23 17:29:48","earn","reward","currency","crypto","ADA","spot / main",1.79960789,0.53988236,4148.52594138,0.3,0.1,700,"ADA"
"LHEQ2K-WYXYV-QSYPSR","RDUST","2026-10-04 09:04:02","spend","dustsweeping","currency","fiat","USD","spot / main",-0.0034,0,0.0000,0,0,0,""
"LRDNH6-7RFLH-PHXLGP","RDUST","2026-10-04 09:04:02","receive","dustsweeping","currency","crypto","BTC","spot / main",0.0000001700,0.0000000050,0.0282249450,0.01,0,2000,"BTC"`;

  it("detects ledger headers", () => {
    const { headers } = rowsFromCsv(sample);
    expect(isKrakenLedgerCsv(headers)).toBe(true);
    expect(isKrakenSpotTradesCsv(headers)).toBe(false);
  });

  it("imports deposits, trades with real fee currency, rewards, dust", () => {
    const { headers, rows } = rowsFromCsv(sample);
    const { transactions, errors } = parseKrakenLedgerCsv(rows, headers);
    expect(errors).toEqual([]);

    const dep = transactions.find((t) => t.id === "LHJ2UY-F3BEZ-6VDC7P");
    expect(dep).toMatchObject({
      type: "transfer",
      asset: "CHF",
      amount: "1",
      notes: "Kraken deposit",
    });

    // Fee on CHF leg → full BTC vol, CHF fee
    const btc = transactions.find((t) => t.id === "TALEKH-JLBYD-GLFKI4");
    expect(btc).toMatchObject({
      type: "buy",
      asset: "BTC",
      amount: "0.00375466",
      total_value: "199.0991",
      fee: "0.4978",
      fee_asset: "CHF",
    });

    // Fee on ETH leg → net ETH, no CHF fee
    const eth = transactions.find((t) => t.id === "TL3RH6-N5PKG-RZP235");
    expect(eth?.asset).toBe("ETH");
    expect(Number(eth?.amount)).toBeCloseTo(0.07250783 - 0.00018127, 10);
    expect(eth?.fee).toBe("0");
    expect(eth?.total_value).toBe("112.2371");

    const reward = transactions.find((t) => t.id === "LD6PVC-LT7KR-OTELKA");
    expect(reward?.type).toBe("staking_reward");
    expect(Number(reward?.amount)).toBeCloseTo(1.79960789 - 0.53988236, 8);

    expect(
      transactions.some(
        (t) => t.id === "LHEQ2K-WYXYV-QSYPSR" && t.type === "sell",
      ),
    ).toBe(true);
    const dustBtc = transactions.find((t) => t.id === "LRDNH6-7RFLH-PHXLGP");
    expect(Number(dustBtc?.amount)).toBeCloseTo(0.00000017 - 0.000000005, 12);
  });
});
