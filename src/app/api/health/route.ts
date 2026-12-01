import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

/**
 * Liveness: GET /api/health
 * Readiness (DB): GET /api/health?ready=1
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ready =
    searchParams.get("ready") === "1" || searchParams.get("ready") === "true";

  if (!ready) {
    return NextResponse.json({ status: "ok" });
  }

  try {
    await getDb().orm.public.Settings.limit(1).all();
    return NextResponse.json({ status: "ok", database: "up" });
  } catch {
    return NextResponse.json(
      { status: "degraded", database: "down" },
      { status: 503 },
    );
  }
}
