import { NextResponse } from "next/server";
import { runAggregation } from "@/lib/aggregator/engine";

export async function POST() {
  try {
    const result = await runAggregation();
    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Falha ao executar agregação.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
