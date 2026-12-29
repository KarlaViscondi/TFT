import { NextResponse } from "next/server";
import { getCDragonData } from "@/lib/cdragon/cache";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const force = searchParams.get("refresh") === "1";
    const data = await getCDragonData(force);

    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=21600",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Falha ao carregar CommunityDragon.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
