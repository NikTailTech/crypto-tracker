import "dotenv/config";
import { afterAll, beforeEach } from "vitest";
import { closeDb } from "@/lib/db";
import {
  closeTestPool,
  testDatabaseUrl,
  truncateAppTables,
} from "./db";

process.env.DATABASE_URL_TEST = testDatabaseUrl();
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;

beforeEach(async () => {
  process.env.DATABASE_URL = testDatabaseUrl();
  await truncateAppTables();
});

afterAll(async () => {
  await closeDb();
  await closeTestPool();
});
