import { NextResponse } from "next/server";
import { readTransactions, readSettings, readExchangeRates } from "@/lib/storage";
import {
  buildTaxReport,
  formatTaxReportCsv,
  formatTaxReportJson,
  resolveReportYear,
} from "@/lib/reports/taxReport";

export { escapeCsvValue } from "@/lib/reports/taxReport";

/**
 * GET ?year=2024&format=csv
 * Download taxable events as CSV.
 */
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
    const format = searchParams.get("format") ?? "json";

    const report = buildTaxReport({
      transactions,
      settings,
      exchangeRates,
      year,
    });

    if (format === "csv") {
      const csv = formatTaxReportCsv(report);
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename="taxable-events-${year}.csv"`,
        },
      });
    }

    return new NextResponse(formatTaxReportJson(report), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="tax-report-${year}.json"`,
      },
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to export report" },
      { status: 500 },
    );
  }
}
