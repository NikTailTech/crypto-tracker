import { NextResponse } from "next/server";
import { readTransactions, readSettings, readExchangeRates } from "@/lib/storage";
import {
  buildTaxReport,
  resolveReportYear,
} from "@/lib/reports/taxReport";

export { splitTermGains } from "@/lib/reports/taxReport";

export async function GET(request: Request) {
  try {
    const [transactions, settings, exchangeRates] = await Promise.all([
      readTransactions(),
      readSettings(),
      readExchangeRates(),
    ]);

    const { searchParams } = new URL(request.url);
    const year = resolveReportYear(searchParams.get("year"));
    if (year == null) {
      return NextResponse.json({ error: "Invalid year" }, { status: 400 });
    }

    const report = buildTaxReport({
      transactions,
      settings,
      exchangeRates,
      year,
    });

    return NextResponse.json({
      year: report.year,
      method: report.method,
      events: report.events,
      total_short_term_gain: report.total_short_term_gain,
      total_long_term_gain: report.total_long_term_gain,
      total_fees: report.total_fees,
      currency: report.currency,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to generate report" },
      { status: 500 },
    );
  }
}
