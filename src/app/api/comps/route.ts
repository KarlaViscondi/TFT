import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase/client";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const platform = (searchParams.get("platform") ?? "global").toLowerCase();
    const tier = searchParams.get("tier");
    const sort = searchParams.get("sort") ?? "avp";

    const supabase = getSupabaseClient();
    let query = supabase
      .from("comp_stats")
      .select("*")
      .eq("platform", platform);

    if (tier && ["S", "A", "B", "C"].includes(tier)) {
      query = query.eq("tier", tier);
    }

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
      case "avp":
      default:
        query = query.order("avg_placement", { ascending: true });
        break;
    }

    const { data, error } = await query.limit(100);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ comps: data ?? [] });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao buscar comps.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
