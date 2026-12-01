import { execFileSync } from "node:child_process";
import "dotenv/config";

const DEFAULT_TEST_URL =
  "postgresql://crypto:crypto_dev_password@localhost:5432/crypto_tracker_test?schema=public";

export default async function globalSetup() {
  const url = process.env.DATABASE_URL_TEST || DEFAULT_TEST_URL;
  process.env.DATABASE_URL_TEST = url;
  process.env.DATABASE_URL = url;

  execFileSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["prisma", "db", "migrate", "--db", url, "--yes"],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        DATABASE_URL: url,
      },
    },
  );
}
