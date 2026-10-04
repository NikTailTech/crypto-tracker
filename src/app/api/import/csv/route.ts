import { NextResponse } from "next/server";
import { readTransactions, writeTransactions } from "@/lib/storage";
import { validateTransaction } from "@/lib/schemas";
import type { Transaction, TransactionType } from "@/types";
import { d, toDecimalString } from "@/lib/decimal";
import { normalizeDecimal, rowsFromCsv } from "@/lib/import/csvShared";
import {
  isKrakenSpotTradesCsv,
  parseKrakenSpotTradesCsv,
} from "@/lib/import/krakenCsv";
import {
  isKrakenLedgerCsv,
  parseKrakenLedgerCsv,
} from "@/lib/import/krakenLedger";

export { normalizeDecimal };

const TYPE_MAP: Record<string, TransactionType> = {
  buy: "buy",
  sell: "sell",
  swap: "swap",
  transfer: "transfer",
  staking_reward: "staking_reward",
  airdrop: "airdrop",
  fee_only: "fee_only",
};

function parseGenericRows(
  headers: string[],
  rows: Record<string, string>[],
): { transactions: Transaction[]; errors: string[] } {
  const col = (name: string) => headers.indexOf(name);

  const idCol = col("id") >= 0 ? col("id") : col("tx_id");
  const dateCol = col("date");
  const typeCol = col("type");
  const assetCol = col("asset");
  const amountCol = col("amount");
  const priceCol =
    col("price_per_unit") >= 0 ? col("price_per_unit") : col("price");
  const totalCol =
    col("total_value") >= 0 ? col("total_value") : col("total");
  const feeCol = col("fee");
  const feeAssetCol = col("fee_asset");
  const feePriceCol =
    col("fee_price_per_unit") >= 0 ? col("fee_price_per_unit") : -1;
  const currencyCol = col("currency");
  const fxPairCol = col("fx_pair");
  const fxRateCol = col("fx_rate") >= 0 ? col("fx_rate") : col("fx_rate_to_default");
  const walletCol = col("wallet");
  const exchangeCol = col("exchange");
  const notesCol = col("notes");

  const required = [dateCol, typeCol, assetCol, amountCol];
  if (required.some((i) => i < 0)) {
    throw new Error("CSV must have columns: date, type, asset, amount");
  }

  const transactions: Transaction[] = [];
  const errors: string[] = [];

  rows.forEach((row, index) => {
    const rowIndex = index + 1;
    const getByHeader = (headerIndex: number) => {
      if (headerIndex < 0) return "";
      const key = headers[headerIndex];
      return key ? (row[key] ?? "") : "";
    };

    const typeRaw = getByHeader(typeCol).toLowerCase().replace(/\s+/g, "_");
    const type = TYPE_MAP[typeRaw] ?? "buy";
    const amount = normalizeDecimal(getByHeader(amountCol)) || "0";
    const pricePerUnit = normalizeDecimal(getByHeader(priceCol)) || "0";
    const totalValue =
      normalizeDecimal(getByHeader(totalCol)) ||
      (amount && pricePerUnit
        ? toDecimalString(d(amount).times(pricePerUnit))
        : "0");
    const fee = normalizeDecimal(getByHeader(feeCol)) || "0";
    const id = getByHeader(idCol) || `import-${Date.now()}-${rowIndex}`;
    const feePriceRaw =
      feePriceCol >= 0 ? getByHeader(feePriceCol).trim() : "";
    const fee_price_per_unit =
      feePriceRaw && !isNaN(parseFloat(feePriceRaw.replace(",", ".")))
        ? normalizeDecimal(feePriceRaw)
        : undefined;
    const currencyRaw = (
      currencyCol >= 0 ? getByHeader(currencyCol) : ""
    ).toUpperCase();
    const currency =
      currencyRaw === "USD"
        ? "USD"
        : currencyRaw === "EUR"
          ? "EUR"
          : "CHF";
    const fxPairRaw =
      fxPairCol >= 0 ? getByHeader(fxPairCol).trim().toUpperCase() : "";
    const fx_pair =
      fxPairRaw === "USD/CHF" || fxPairRaw === "CHF/USD"
        ? fxPairRaw
        : undefined;
    const fxRateRaw = fxRateCol >= 0 ? getByHeader(fxRateCol).trim() : "";
    const fx_rate =
      fxRateRaw && !isNaN(parseFloat(fxRateRaw.replace(",", ".")))
        ? normalizeDecimal(fxRateRaw)
        : undefined;

    const tx: Transaction = {
      id,
      date: new Date(getByHeader(dateCol) || Date.now()).toISOString(),
      type,
      asset: getByHeader(assetCol),
      amount,
      price_per_unit: pricePerUnit,
      total_value: totalValue,
      fee,
      fee_asset: getByHeader(feeAssetCol) || "CHF",
      currency,
      ...(fx_pair !== undefined && { fx_pair }),
      ...(fx_rate !== undefined && { fx_rate }),
      ...(fee_price_per_unit !== undefined && { fee_price_per_unit }),
      wallet: getByHeader(walletCol),
      exchange: getByHeader(exchangeCol),
      notes: getByHeader(notesCol),
    };
    try {
      validateTransaction(tx);
      transactions.push(tx);
    } catch (err) {
      errors.push(
        `Row ${rowIndex + 1}: ${err instanceof Error ? err.message : "Invalid"}`,
      );
    }
  });

  return { transactions, errors };
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    const text = await file.text();
    const { headers, rows } = rowsFromCsv(text);
    if (headers.length === 0 || rows.length === 0) {
      return NextResponse.json(
        { error: "CSV must have header and at least one row" },
        { status: 400 },
      );
    }

    let parsed: { transactions: Transaction[]; errors: string[] };
    let format: "kraken" | "kraken_ledger" | "generic" = "generic";

    if (isKrakenSpotTradesCsv(headers)) {
      format = "kraken";
      const kraken = parseKrakenSpotTradesCsv(rows);
      const validated: Transaction[] = [];
      const errors = [...kraken.errors];
      for (const tx of kraken.transactions) {
        try {
          validateTransaction(tx);
          validated.push(tx);
        } catch (err) {
          errors.push(
            `${tx.id}: ${err instanceof Error ? err.message : "Invalid"}`,
          );
        }
      }
      parsed = { transactions: validated, errors };
    } else if (isKrakenLedgerCsv(headers)) {
      format = "kraken_ledger";
      const ledger = parseKrakenLedgerCsv(rows, headers);
      const validated: Transaction[] = [];
      const errors = [...ledger.errors];
      for (const tx of ledger.transactions) {
        try {
          validateTransaction(tx);
          validated.push(tx);
        } catch (err) {
          errors.push(
            `${tx.id}: ${err instanceof Error ? err.message : "Invalid"}`,
          );
        }
      }
      parsed = { transactions: validated, errors };
    } else {
      try {
        parsed = parseGenericRows(headers, rows);
      } catch (err) {
        return NextResponse.json(
          {
            error:
              err instanceof Error
                ? err.message
                : "CSV must have columns: date, type, asset, amount",
          },
          { status: 400 },
        );
      }
    }

    const existing = await readTransactions();
    const existingIds = new Set(existing.map((t) => t.id));
    const imported: Transaction[] = [];
    const errors = [...parsed.errors];

    for (const tx of parsed.transactions) {
      if (existingIds.has(tx.id)) {
        errors.push(`ID ${tx.id} already exists, skipped`);
        continue;
      }
      imported.push(tx);
      existingIds.add(tx.id);
    }

    if (imported.length > 0) {
      await writeTransactions([...existing, ...imported]);
    }

    return NextResponse.json({
      format,
      imported: imported.length,
      errors,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to import CSV" },
      { status: 500 },
    );
  }
}
