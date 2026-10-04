import type { Numeric } from "@prisma/orm-postgres/target/codec-types";
import { getDb } from "@/lib/db";
import { roundDecimalPlaces } from "@/lib/decimal";
import { Temporal } from "@/lib/temporal";
import type { Settings, Transaction } from "@/types";
import type { FieldOutputTypes } from "../../prisma/contract.d";
import {
  PRICE_CURRENCIES,
  isPriceCurrency,
  pickPreferredPriceEntry,
  type PriceCurrency,
  type PriceEntry,
  type PricesMultiMap,
  type PricesWithCurrencyMap,
} from "@/lib/priceTypes";

export type { PriceCurrency, PriceEntry, PricesMultiMap, PricesWithCurrencyMap };
export {
  PRICE_CURRENCIES,
  isPriceCurrency,
  pickPreferredPriceEntry,
};

export type PricesMap = Record<string, string>;
export interface ExchangeRatesMap {
  "CHF/USD": string;
  "USD/CHF": string;
}

const DEFAULT_SETTINGS: Settings = {
  default_currency: "CHF",
  cost_basis_method: "fifo",
  wallets: [],
  exchanges: [],
  theme: "dark",
  platform_color: "green",
};

const DEFAULT_EXCHANGE_RATES: ExchangeRatesMap = {
  "CHF/USD": "0.78",
  "USD/CHF": "1.28205128",
};

type TransactionRow = FieldOutputTypes["public"]["Transaction"];
type SettingsRow = FieldOutputTypes["public"]["Settings"];
type PriceRow = FieldOutputTypes["public"]["Price"];
type ExchangeRateRow = FieldOutputTypes["public"]["ExchangeRate"];
type DataClient = Pick<ReturnType<typeof getDb>, "orm">;

function decimalString(value: unknown): string {
  if (value == null) return "0";
  const text = String(value);
  if (!text.includes(".")) return text;
  return text.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

/** Market quotes / FX shown in forms: capped at 6 decimals. */
function priceDecimalString(value: unknown): string {
  if (value == null) return "0";
  return roundDecimalPlaces(String(value));
}

function numericAmount(value: string): Numeric<30, 18> {
  return value as Numeric<30, 18>;
}

function toIso(value: unknown): string {
  if (value == null) return new Date(0).toISOString();
  if (typeof value === "string") return value;
  if (typeof value === "object" && "toString" in value) {
    return String(value);
  }
  return String(value);
}

function toInstant(iso: string): Temporal.Instant {
  try {
    return Temporal.Instant.from(iso);
  } catch {
    return Temporal.Instant.from(new Date(iso).toISOString());
  }
}

function mapTransaction(row: TransactionRow): Transaction {
  const fxPair = row.fxPair;
  return {
    id: row.id,
    date: toIso(row.date),
    type: row.type,
    asset: row.asset,
    amount: decimalString(row.amount),
    price_per_unit: decimalString(row.pricePerUnit),
    total_value: decimalString(row.totalValue),
    fee: decimalString(row.fee),
    fee_asset: row.feeAsset,
    ...(row.currency ? { currency: row.currency } : {}),
    ...(fxPair === "USD/CHF" || fxPair === "CHF/USD" ? { fx_pair: fxPair } : {}),
    ...(row.fxRate != null ? { fx_rate: decimalString(row.fxRate) } : {}),
    ...(row.feePricePerUnit != null
      ? { fee_price_per_unit: decimalString(row.feePricePerUnit) }
      : {}),
    wallet: row.wallet,
    exchange: row.exchange,
    notes: row.notes,
  };
}

function mapSettings(row: SettingsRow): Settings {
  return {
    default_currency: row.defaultCurrency,
    cost_basis_method: row.costBasisMethod,
    wallets: [...row.wallets],
    exchanges: [...row.exchanges],
    theme: row.theme,
    platform_color: row.platformColor,
  };
}

function transactionWriteFields(transaction: Transaction) {
  return {
    date: toInstant(transaction.date),
    type: transaction.type,
    asset: transaction.asset,
    amount: numericAmount(transaction.amount),
    pricePerUnit: numericAmount(transaction.price_per_unit),
    totalValue: numericAmount(transaction.total_value),
    fee: numericAmount(transaction.fee),
    feeAsset: transaction.fee_asset,
    currency: transaction.currency ?? null,
    fxPair: transaction.fx_pair ?? null,
    fxRate: transaction.fx_rate ? numericAmount(transaction.fx_rate) : null,
    feePricePerUnit: transaction.fee_price_per_unit
      ? numericAmount(transaction.fee_price_per_unit)
      : null,
    wallet: transaction.wallet,
    exchange: transaction.exchange,
    notes: transaction.notes,
  };
}

function orm(client: DataClient) {
  return client.orm.public;
}

export async function readTransactions(): Promise<Transaction[]> {
  const rows = await orm(getDb())
    .Transaction.orderBy((tx) => tx.date.asc())
    .all();
  return rows.map(mapTransaction);
}

export async function getTransactionById(
  id: string,
): Promise<Transaction | null> {
  const row = await orm(getDb()).Transaction.where({ id }).first();
  return row ? mapTransaction(row) : null;
}

export async function createTransaction(
  transaction: Transaction,
): Promise<Transaction> {
  const row = await orm(getDb()).Transaction.create({
    id: transaction.id,
    ...transactionWriteFields(transaction),
  });
  return mapTransaction(row);
}

export async function updateTransaction(
  transaction: Transaction,
): Promise<Transaction | null> {
  const row = await orm(getDb())
    .Transaction.where({ id: transaction.id })
    .update(transactionWriteFields(transaction));
  return row ? mapTransaction(row) : null;
}

export async function deleteTransaction(id: string): Promise<boolean> {
  const row = await orm(getDb()).Transaction.where({ id }).delete();
  return row != null;
}

async function upsertTransaction(
  client: DataClient,
  transaction: Transaction,
): Promise<void> {
  await orm(client).Transaction.upsert({
    create: {
      id: transaction.id,
      ...transactionWriteFields(transaction),
    },
    update: transactionWriteFields(transaction),
    conflictOn: { id: transaction.id },
  });
}

export async function writeTransactions(
  transactions: Transaction[],
): Promise<void> {
  await getDb().transaction(async (tx) => {
    const existing = await orm(tx).Transaction.select("id").all();
    const keep = new Set(transactions.map((item) => item.id));
    const toDelete = existing
      .map((row) => row.id)
      .filter((id) => !keep.has(id));
    if (toDelete.length > 0) {
      await orm(tx)
        .Transaction.where((item) => item.id.in(toDelete))
        .delete();
    }
    for (const transaction of transactions) {
      await upsertTransaction(tx, transaction);
    }
  });
}

export async function readSettings(): Promise<Settings> {
  const row = await orm(getDb()).Settings.where({ id: 1 }).first();
  if (row) return mapSettings(row);
  const created = await orm(getDb()).Settings.create({
    id: 1,
    defaultCurrency:
      DEFAULT_SETTINGS.default_currency === "USD" ? "USD" : "CHF",
    costBasisMethod: DEFAULT_SETTINGS.cost_basis_method,
    wallets: DEFAULT_SETTINGS.wallets,
    exchanges: DEFAULT_SETTINGS.exchanges,
    theme: DEFAULT_SETTINGS.theme,
    platformColor: DEFAULT_SETTINGS.platform_color,
  });
  return mapSettings(created);
}

export async function writeSettings(settings: Settings): Promise<void> {
  const defaultCurrency =
    settings.default_currency === "USD" ? "USD" : "CHF";
  await orm(getDb()).Settings.upsert({
    create: {
      id: 1,
      defaultCurrency,
      costBasisMethod: settings.cost_basis_method,
      wallets: settings.wallets,
      exchanges: settings.exchanges,
      theme: settings.theme,
      platformColor: settings.platform_color,
    },
    update: {
      defaultCurrency,
      costBasisMethod: settings.cost_basis_method,
      wallets: settings.wallets,
      exchanges: settings.exchanges,
      theme: settings.theme,
      platformColor: settings.platform_color,
    },
    conflictOn: { id: 1 },
  });
}

export async function readPrices(): Promise<PricesMap> {
  const withCurrency = await readPricesWithCurrency();
  const out: PricesMap = {};
  for (const [symbol, entry] of Object.entries(withCurrency)) {
    out[symbol] = entry.value;
  }
  return out;
}

export async function readPricesMulti(): Promise<PricesMultiMap> {
  const rows: PriceRow[] = await orm(getDb()).Price.all();
  const out: PricesMultiMap = {};
  for (const row of rows) {
    if (!isPriceCurrency(row.currency)) continue;
    const asset = out[row.asset] ?? {};
    asset[row.currency] = priceDecimalString(row.value);
    out[row.asset] = asset;
  }
  return out;
}

export async function readPricesWithCurrency(): Promise<PricesWithCurrencyMap> {
  const multi = await readPricesMulti();
  const out: PricesWithCurrencyMap = {};
  for (const [asset, byCurrency] of Object.entries(multi)) {
    const preferred = pickPreferredPriceEntry(byCurrency);
    if (preferred) out[asset] = preferred;
  }
  return out;
}

export async function writePrices(prices: PricesMap): Promise<void> {
  const normalized: PricesMultiMap = {};
  for (const [symbol, value] of Object.entries(prices)) {
    normalized[symbol] = { CHF: value };
  }
  await writePricesMulti(normalized);
}

export async function writePricesWithCurrency(
  prices: PricesWithCurrencyMap,
): Promise<void> {
  const multi: PricesMultiMap = {};
  for (const [asset, entry] of Object.entries(prices)) {
    multi[asset] = { [entry.currency]: entry.value };
  }
  await writePricesMulti(multi);
}

export async function writePricesMulti(prices: PricesMultiMap): Promise<void> {
  const now = Temporal.Now.instant();
  await getDb().transaction(async (tx) => {
    const existing: PriceRow[] = await orm(tx).Price.all();
    const keep = new Set<string>();
    for (const [asset, byCurrency] of Object.entries(prices)) {
      for (const currency of PRICE_CURRENCIES) {
        const value = byCurrency[currency];
        if (value != null && value !== "") {
          keep.add(`${asset}:${currency}`);
        }
      }
    }
    const toDelete = existing.filter(
      (row) => !keep.has(`${row.asset}:${row.currency}`),
    );
    if (toDelete.length > 0) {
      await orm(tx)
        .Price.where((price) =>
          price.id.in(toDelete.map((row) => row.id)),
        )
        .delete();
    }
    for (const [asset, byCurrency] of Object.entries(prices)) {
      for (const currency of PRICE_CURRENCIES) {
        const value = byCurrency[currency];
        if (value == null || value === "") continue;
        const rounded = roundDecimalPlaces(value);
        await orm(tx).Price.upsert({
          create: {
            asset,
            value: numericAmount(rounded),
            currency,
            updatedAt: now,
          },
          update: {
            value: numericAmount(rounded),
            updatedAt: now,
          },
          conflictOn: {
            asset,
            currency,
          },
        });
      }
    }
  });
}

/** Upsert prices without deleting unrelated assets/currencies. */
export async function upsertPricesMulti(prices: PricesMultiMap): Promise<void> {
  const now = Temporal.Now.instant();
  await getDb().transaction(async (tx) => {
    for (const [asset, byCurrency] of Object.entries(prices)) {
      for (const currency of PRICE_CURRENCIES) {
        const value = byCurrency[currency];
        if (value == null || value === "") continue;
        const rounded = roundDecimalPlaces(value);
        await orm(tx).Price.upsert({
          create: {
            asset,
            value: numericAmount(rounded),
            currency,
            updatedAt: now,
          },
          update: {
            value: numericAmount(rounded),
            updatedAt: now,
          },
          conflictOn: {
            asset,
            currency,
          },
        });
      }
    }
  });
}

export async function readExchangeRates(): Promise<ExchangeRatesMap> {
  const rows: ExchangeRateRow[] = await orm(getDb()).ExchangeRate.all();
  const byPair = Object.fromEntries(rows.map((row) => [row.pair, row]));
  const chfUsd = byPair["CHF/USD"];
  const usdChf = byPair["USD/CHF"];
  return {
    "CHF/USD": chfUsd
      ? priceDecimalString(chfUsd.rate)
      : DEFAULT_EXCHANGE_RATES["CHF/USD"],
    "USD/CHF": usdChf
      ? priceDecimalString(usdChf.rate)
      : DEFAULT_EXCHANGE_RATES["USD/CHF"],
  };
}

export async function writeExchangeRates(
  rates: ExchangeRatesMap,
): Promise<void> {
  const now = Temporal.Now.instant();
  await getDb().transaction(async (tx) => {
    for (const [pair, rate] of Object.entries(rates) as [
      keyof ExchangeRatesMap,
      string,
    ][]) {
      await orm(tx).ExchangeRate.upsert({
        create: {
          pair,
          rate: numericAmount(roundDecimalPlaces(rate)),
          updatedAt: now,
          source: "manual",
        },
        update: {
          rate: numericAmount(roundDecimalPlaces(rate)),
          updatedAt: now,
          source: "manual",
        },
        conflictOn: { pair },
      });
    }
  });
}

export async function exportBackup(): Promise<{
  transactions: Transaction[];
  settings: Settings;
}> {
  const [transactions, settings] = await Promise.all([
    readTransactions(),
    readSettings(),
  ]);
  return { transactions, settings };
}
