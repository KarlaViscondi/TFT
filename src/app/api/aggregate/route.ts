import { NextResponse } from "next/server";
import { runAggregation } from "@/lib/aggregator/engine";
import { isSyncAuthorized } from "@/lib/auth/syncAuth";

export async function POST(request: Request) {
  const auth = await isSyncAuthorized(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: "Acesso não autorizado. Desbloqueie o painel Sync primeiro." },
      { status: 401 }
    );
  }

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
