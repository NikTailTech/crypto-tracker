import "@/lib/temporal";
import "dotenv/config";
import postgres from "@prisma/orm-postgres/runtime";
import type { Contract } from "../../prisma/contract.d";
import contractJson from "../../prisma/contract.json" with { type: "json" };

let db: ReturnType<typeof postgres<Contract>> | undefined;

export function getDb() {
  if (db) return db;

  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is not defined");
  }

  db = postgres<Contract>({
    contractJson,
    url: connectionString,
  });

  return db;
}

/** Close the cached client so the next `getDb()` reconnects (used by integration tests). */
export async function closeDb(): Promise<void> {
  if (!db) return;
  await db.close();
  db = undefined;
}
