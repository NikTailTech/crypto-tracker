#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/693b2e08869d6c957424112bb48ba319af748fc3a4485934339ae70a5267b0a6/contract';
import endContract from '../../snapshots/693b2e08869d6c957424112bb48ba319af748fc3a4485934339ae70a5267b0a6/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/c7d1a0a8ade00fa36912ae8c792c6519cadfc4c76709e5a634e068458d0b6a37/contract';
import startContract from '../../snapshots/c7d1a0a8ade00fa36912ae8c792c6519cadfc4c76709e5a634e068458d0b6a37/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'prices',
        constraint: 'prices_currency_check_339fc23a',
      }),
      this.dropCheckConstraint({
        schema: 'public',
        table: 'settings',
        constraint: 'settings_defaultCurrency_check_3bec0c7b',
      }),
      this.dropCheckConstraint({
        schema: 'public',
        table: 'transactions',
        constraint: 'transactions_currency_check_339fc23a',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'prices',
        constraint: 'prices_currency_check_95cc498c',
        expression: "\"currency\" IN ('CHF', 'USD', 'EUR')",
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'settings',
        constraint: 'settings_defaultCurrency_check_80578041',
        expression: "\"defaultCurrency\" IN ('CHF', 'USD', 'EUR')",
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'transactions',
        constraint: 'transactions_currency_check_95cc498c',
        expression: "\"currency\" IN ('CHF', 'USD', 'EUR')",
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
