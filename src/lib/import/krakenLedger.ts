import type { Transaction } from "@/types";
import { normalizeDecimal } from "@/lib/import/csvShared";
import { d, toDecimalString } from "@/lib/decimal";
import {
  buildQuoteDisposal,
  parseKrakenTime,
} from "@/lib/import/krakenCsv";

const LEDGER_REQUIRED_EXPORT = [
  "txid",
  "time",
  "type",
  "asset",
  "amount",
  "fee",
] as const;

/** Kraken ledger asset codes → app symbols. */
const ASSET_ALIASES: Record<string, string> = {
  XXBT: "BTC",
  XBT: "BTC",
  BITCOIN: "BTC",
  XETH: "ETH",
  ETH2: "ETH",
  ETH2_S: "ETH",
  ETHER: "ETH",
  XADA: "ADA",
  ADA_S: "ADA",
  CARDANO: "ADA",
  BABYLON: "BABY",
  ZUSD: "USD",
  "US DOLLAR": "USD",
  ZEUR: "EUR",
  ZCHF: "CHF",
  "SWISS FRANC": "CHF",
};

const FIAT = new Set(["CHF", "USD", "EUR"]);

export function isKrakenLedgerCsv(headers: string[]): boolean {
  const set = new Set(
    headers.map((h) => h.toLowerCase().replace(/^"|"$/g, "").trim()),
  );
  const exportFormat =
    LEDGER_REQUIRED_EXPORT.every((h) => set.has(h)) && set.has("balance");
  const uiFormat =
    set.has("date") &&
    set.has("type") &&
    set.has("amount") &&
    set.has("fee") &&
    (set.has("id") || set.has("txid")) &&
    (set.has("ticker") || set.has("asset"));
  return exportFormat || uiFormat;
}

function headerMap(headers: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const h of headers) {
    map[h.toLowerCase().replace(/^"|"$/g, "").trim()] = h;
  }
  return map;
}

function cell(
  row: Record<string, string>,
  headers: Record<string, string>,
  ...names: string[]
): string {
  for (const name of names) {
    const key = headers[name];
    if (key && row[key] != null && String(row[key]).trim() !== "") {
      return String(row[key]).trim();
    }
  }
  return "";
}

function normalizeAsset(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\.(S|M|B|P|HOLD)$/i, "");
  return ASSET_ALIASES[cleaned] ?? cleaned;
}

function mapCurrency(asset: string): "CHF" | "USD" | "EUR" | undefined {
  if (asset === "CHF") return "CHF";
  if (asset === "USD") return "USD";
  if (asset === "EUR") return "EUR";
  return undefined;
}

export interface KrakenLedgerParseResult {
  transactions: Transaction[];
  errors: string[];
  skipped: number;
}

interface LedgerRow {
  txid: string;
  refid: string;
  time: string;
  type: string;
  subtype: string;
  asset: string;
  wallet: string;
  amount: ReturnType<typeof d>;
  fee: ReturnType<typeof d>;
  feecurrency: string;
}

function parseRows(
  rows: Record<string, string>[],
  headers: string[],
): { parsed: LedgerRow[]; errors: string[] } {
  const h = headerMap(headers);
  const parsed: LedgerRow[] = [];
  const errors: string[] = [];

  rows.forEach((row, index) => {
    const rowNum = index + 2;
    try {
      const txid = cell(row, h, "txid", "id");
      const time = cell(row, h, "time", "date");
      const type = cell(row, h, "type").toLowerCase();
      const subtype = cell(row, h, "subtype").toLowerCase();
      const assetRaw =
        cell(row, h, "ticker") ||
        cell(row, h, "asset") ||
        cell(row, h, "amount unit");
      if (!txid || !time || !type || !assetRaw) {
        errors.push(`Row ${rowNum}: missing id/date/type/asset`);
        return;
      }
      parsed.push({
        txid,
        refid: cell(row, h, "refid") || txid,
        time,
        type,
        subtype,
        asset: normalizeAsset(assetRaw),
        wallet: cell(row, h, "wallet") || "Spot",
        amount: d(normalizeDecimal(cell(row, h, "amount")) || "0"),
        fee: d(normalizeDecimal(cell(row, h, "fee")) || "0").abs(),
        feecurrency: normalizeAsset(cell(row, h, "feecurrency") || ""),
      });
    } catch (err) {
      errors.push(
        `Row ${rowNum}: ${err instanceof Error ? err.message : "Invalid row"}`,
      );
    }
  });

  return { parsed, errors };
}

function depositTx(row: LedgerRow): Transaction | null {
  if (row.asset !== "CHF" || row.amount.lte(0)) return null;
  return {
    id: row.txid,
    date: parseKrakenTime(row.time),
    type: "transfer",
    asset: "CHF",
    amount: toDecimalString(row.amount),
    price_per_unit: "1",
    total_value: toDecimalString(row.amount),
    fee: "0",
    fee_asset: "CHF",
    currency: "CHF",
    wallet: row.wallet || "Kraken",
    exchange: "Kraken",
    notes: "Kraken deposit",
  };
}

function rewardTx(row: LedgerRow): Transaction | null {
  if (row.amount.lte(0)) return null;
  const net = row.amount.minus(row.fee);
  if (net.lte(0)) return null;
  return {
    id: row.txid,
    date: parseKrakenTime(row.time),
    type: "staking_reward",
    asset: row.asset,
    amount: toDecimalString(net),
    price_per_unit: "0",
    total_value: "0",
    fee: "0",
    fee_asset: row.asset,
    wallet: row.wallet || "Kraken",
    exchange: "Kraken",
    notes: row.fee.gt(0)
      ? `Kraken Earn reward (gross fee ${toDecimalString(row.fee)} ${row.asset})`
      : "Kraken Earn reward",
  };
}

function dustTx(row: LedgerRow): Transaction | null {
  if (row.type === "spend" || row.amount.lt(0)) {
    const abs = row.amount.abs();
    if (abs.lte(0)) return null;
    return {
      id: row.txid,
      date: parseKrakenTime(row.time),
      type: "sell",
      asset: row.asset,
      amount: toDecimalString(abs),
      price_per_unit: "0",
      total_value: "0",
      fee: "0",
      fee_asset: row.asset,
      wallet: row.wallet || "Kraken",
      exchange: "Kraken",
      notes: "Instant conversion",
    };
  }
  // receive
  const net = row.amount.minus(row.fee);
  if (net.lte(0)) return null;
  return {
    id: row.txid,
    date: parseKrakenTime(row.time),
    type: "buy",
    asset: row.asset,
    amount: toDecimalString(net),
    price_per_unit: "0",
    total_value: "0",
    fee: "0",
    fee_asset: row.asset,
    wallet: row.wallet || "Kraken",
    exchange: "Kraken",
    notes: "Instant conversion",
  };
}

/**
 * Build a buy (+ optional quote disposal) from paired ledger trade legs.
 * Uses actual fee currency from the ledger (CHF vs base asset) — not CSV guesswork.
 * Handles dust fills that only show a credit leg (no measurable quote debit).
 */
function tradeBuyFromLegs(
  refid: string,
  legs: LedgerRow[],
): Transaction[] {
  const received = legs.filter((l) => l.amount.gt(0));
  const paid = legs.filter((l) => l.amount.lt(0));

  // Dust fill: only a tiny crypto credit, no quote leg in the ledger export
  if (received.length === 1 && paid.length === 0) {
    const recv = received[0]!;
    const netAmount = recv.amount.minus(recv.fee);
    if (netAmount.lte(0)) return [];
    return [
      {
        id: refid,
        date: parseKrakenTime(recv.time),
        type: "buy",
        asset: recv.asset,
        amount: toDecimalString(netAmount),
        price_per_unit: "0",
        total_value: "0",
        fee: "0",
        fee_asset: recv.asset,
        wallet: recv.wallet || "Kraken",
        exchange: "Kraken",
        notes: "Dust fill",
      },
    ];
  }

  if (received.length !== 1 || paid.length !== 1) return [];

  const recv = received[0]!;
  const pay = paid[0]!;
  const netAmount = recv.amount.minus(recv.fee);
  if (netAmount.lte(0)) return [];

  const cost = pay.amount.abs(); // quote spent excluding fee on pay leg
  const payFee = pay.fee;
  const grossRecv = recv.amount;
  const price = grossRecv.gt(0) ? cost.div(grossRecv) : d(0);
  const quote = pay.asset;
  const currency = mapCurrency(quote);

  const feeOnQuote = payFee.gt(0);
  const tx: Transaction = {
    id: refid,
    date: parseKrakenTime(recv.time || pay.time),
    type: "buy",
    asset: recv.asset,
    amount: toDecimalString(netAmount),
    price_per_unit: toDecimalString(price),
    total_value: toDecimalString(cost),
    fee: feeOnQuote ? toDecimalString(payFee) : "0",
    fee_asset: feeOnQuote ? quote : recv.asset,
    ...(currency ? { currency } : {}),
    wallet: recv.wallet || "Kraken",
    exchange: "Kraken",
    notes: "",
  };

  const out: Transaction[] = [tx];
  const disposal = buildQuoteDisposal(tx);
  if (disposal) out.push(disposal);
  return out;
}

/**
 * Parse Kraken ledgers CSV as the source of truth:
 * deposits, spot trades (with real fee currency), Earn rewards, dust sweeping.
 */
export function parseKrakenLedgerCsv(
  rows: Record<string, string>[],
  headers?: string[],
): KrakenLedgerParseResult {
  const headerKeys = headers ?? (rows[0] ? Object.keys(rows[0]) : []);
  const { parsed, errors } = parseRows(rows, headerKeys);
  const transactions: Transaction[] = [];
  let skipped = 0;

  const tradeLegs = new Map<string, LedgerRow[]>();

  for (const row of parsed) {
    if (row.type === "deposit") {
      const tx = depositTx(row);
      if (tx) transactions.push(tx);
      else skipped += 1;
      continue;
    }

    if (
      row.type === "earn" ||
      row.type === "reward" ||
      row.type === "rewards" ||
      (row.type === "staking" && row.subtype.includes("reward"))
    ) {
      // subtype reward (or empty for UI "Rewards")
      if (
        row.subtype === "" ||
        row.subtype === "reward" ||
        row.subtype === "rewards" ||
        row.type === "reward" ||
        row.type === "rewards"
      ) {
        const tx = rewardTx(row);
        if (tx) transactions.push(tx);
        else skipped += 1;
      } else {
        skipped += 1;
      }
      continue;
    }

    if (row.subtype === "dustsweeping" || row.type === "instant") {
      const tx = dustTx(row);
      if (tx) transactions.push(tx);
      else skipped += 1;
      continue;
    }

    if (row.type === "trade" || row.subtype === "tradespot") {
      const list = tradeLegs.get(row.refid) ?? [];
      list.push(row);
      tradeLegs.set(row.refid, list);
      continue;
    }

    skipped += 1;
  }

  for (const [refid, legs] of tradeLegs) {
    const built = tradeBuyFromLegs(refid, legs);
    if (built.length === 0) {
      errors.push(`Trade ${refid}: could not pair ledger legs`);
      skipped += legs.length;
      continue;
    }
    transactions.push(...built);
  }

  // Chronological order helps downstream engines
  transactions.sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  );

  return { transactions, errors, skipped };
}
