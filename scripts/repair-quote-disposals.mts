import { readTransactions, writeTransactions } from "../src/lib/storage";
import { ensureQuoteDisposals } from "../src/lib/import/krakenCsv";

async function main() {
  const txs = await readTransactions();
  const fixed = ensureQuoteDisposals(txs);
  const added = fixed.length - txs.length;
  if (added > 0) {
    await writeTransactions(fixed);
  }
  console.log(JSON.stringify({ before: txs.length, after: fixed.length, added }));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
