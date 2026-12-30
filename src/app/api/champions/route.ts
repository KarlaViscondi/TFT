import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase/client";
import { getAvailablePatchesForPlatform } from "@/lib/stats/patchServer";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const platform = (searchParams.get("platform") ?? "global").toLowerCase();
    const patch = searchParams.get("patch") || "all";
    const sort = searchParams.get("sort") ?? "avp";

    const supabase = getSupabaseClient();
    let query = supabase
      .from("unit_stats")
      .select("*")
      .eq("platform", platform)
      .eq("patch", patch);

    switch (sort) {
      case "top4":
        query = query.order("top4_rate", { ascending: false });
        break;
      case "win":
        query = query.order("win_rate", { ascending: false });
        break;
      case "games":
        query = query.order("games_played", { ascending: false });
        break;
      case "three_star":
        query = query.order("three_star_rate", { ascending: false });
        break;
      case "avp":
      default:
        query = query.order("avg_placement", { ascending: true });
        break;
    }

    const [{ data, error }, availablePatches] = await Promise.all([
      query.limit(200),
      getAvailablePatchesForPlatform(platform),
    ]);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ units: data ?? [], availablePatches });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao buscar campeões.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
