import pg from "pg";
import { writeExchangeRates } from "@/lib/storage";

export function testDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL_TEST ||
    "postgresql://crypto:crypto_dev_password@localhost:5432/crypto_tracker_test?schema=public"
  );
}

let pool: pg.Pool | undefined;

export function getTestPool(): pg.Pool {
  if (!pool) {
    pool = new pg.Pool({ connectionString: testDatabaseUrl() });
  }
  return pool;
}

export async function truncateAppTables(): Promise<void> {
  await getTestPool().query(
    `TRUNCATE TABLE "transactions", "settings", "prices", "exchange_rates" RESTART IDENTITY CASCADE`,
  );
  await writeExchangeRates({
    "CHF/USD": "0.78",
    "USD/CHF": "1.28205128",
  });
}

export async function truncateTransactions(): Promise<void> {
  await getTestPool().query(
    `TRUNCATE TABLE "transactions" RESTART IDENTITY CASCADE`,
  );
}

export async function closeTestPool(): Promise<void> {
  if (!pool) return;
  await pool.end();
  pool = undefined;
}
