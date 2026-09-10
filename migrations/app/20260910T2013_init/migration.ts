#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/c7d1a0a8ade00fa36912ae8c792c6519cadfc4c76709e5a634e068458d0b6a37/contract';
import endContract from '../../snapshots/c7d1a0a8ade00fa36912ae8c792c6519cadfc4c76709e5a634e068458d0b6a37/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'exchange_rates',
        columns: [
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('pair', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('rate', 'numeric(30,18)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 30, scale: 18 } },
          }),
          col('source', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'prices',
        columns: [
          col('asset', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('currency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('value', 'numeric(30,18)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 30, scale: 18 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('prices_currency_check_339fc23a', "\"currency\" IN ('CHF', 'USD')"),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'settings',
        columns: [
          col('costBasisMethod', 'text', {
            notNull: true,
            default: lit('fifo'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('defaultCurrency', 'text', {
            notNull: true,
            default: lit('CHF'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('exchanges', 'text[]', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('id', 'int4', { notNull: true, default: lit(1), codecRef: { codecId: 'pg/int4@1' } }),
          col('platformColor', 'text', {
            notNull: true,
            default: lit('green'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('theme', 'text', {
            notNull: true,
            default: lit('dark'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('wallets', 'text[]', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'settings_costBasisMethod_check_06ac8d9c',
            "\"costBasisMethod\" IN ('fifo', 'lifo', 'average_cost')",
          ),
          checkExpression(
            'settings_defaultCurrency_check_3bec0c7b',
            "\"defaultCurrency\" IN ('CHF', 'USD')",
          ),
          checkExpression(
            'settings_exchanges_elem_not_null_ff151c76',
            'array_position("exchanges", NULL) IS NULL',
          ),
          checkExpression(
            'settings_platformColor_check_ccddf661',
            "\"platformColor\" IN ('gray', 'yellow', 'orange', 'red', 'pink', 'purple', 'green', 'dark_green', 'teal', 'cyan', 'azure', 'blue')",
          ),
          checkExpression(
            'settings_theme_check_f80a9b2a',
            "\"theme\" IN ('light', 'dark', 'system')",
          ),
          checkExpression(
            'settings_wallets_elem_not_null_e53fed21',
            'array_position("wallets", NULL) IS NULL',
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'transactions',
        columns: [
          col('amount', 'numeric(30,18)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 30, scale: 18 } },
          }),
          col('asset', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('currency', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('date', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('exchange', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('fee', 'numeric(30,18)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 30, scale: 18 } },
          }),
          col('feeAsset', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('feePricePerUnit', 'numeric(30,18)', {
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 30, scale: 18 } },
          }),
          col('fxPair', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('fxRate', 'numeric(30,18)', {
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 30, scale: 18 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('notes', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('pricePerUnit', 'numeric(30,18)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 30, scale: 18 } },
          }),
          col('totalValue', 'numeric(30,18)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 30, scale: 18 } },
          }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('wallet', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('transactions_currency_check_339fc23a', "\"currency\" IN ('CHF', 'USD')"),
          checkExpression(
            'transactions_type_check_3fde0b67',
            "\"type\" IN ('buy', 'sell', 'swap', 'transfer', 'staking_reward', 'airdrop', 'fee_only')",
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'exchange_rates',
        constraint: 'exchange_rates_pair_key',
        columns: ['pair'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'prices',
        constraint: 'prices_asset_currency_key',
        columns: ['asset', 'currency'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'prices',
        index: 'prices_asset_idx_722d5b64',
        columns: ['asset'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'transactions',
        index: 'transactions_asset_idx_722d5b64',
        columns: ['asset'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'transactions',
        index: 'transactions_date_idx_b4ca319c',
        columns: ['date'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'transactions',
        index: 'transactions_exchange_idx_65368838',
        columns: ['exchange'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'transactions',
        index: 'transactions_wallet_idx_df52cf87',
        columns: ['wallet'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
