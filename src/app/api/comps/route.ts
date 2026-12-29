import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { CompStatsRow, TierRank } from "@/types/tft";

const TIER_ORDER: Record<TierRank, number> = {
  S: 0,
  A: 1,
  B: 2,
  C: 3,
};

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const platform = (searchParams.get("platform") ?? "global").toLowerCase();
    const tier = searchParams.get("tier");
    const sort = searchParams.get("sort") ?? "meta";

    const supabase = getSupabaseClient();
    let query = supabase
      .from("comp_stats")
      .select("*")
      .eq("platform", platform);

    if (tier && ["S", "A", "B", "C"].includes(tier)) {
      query = query.eq("tier", tier);
    }

    switch (sort) {
      case "avp":
        query = query.order("avg_placement", { ascending: true });
        break;
      case "top4":
        query = query.order("top4_rate", { ascending: false });
        break;
      case "win":
        query = query.order("win_rate", { ascending: false });
        break;
      case "games":
        query = query.order("games_played", { ascending: false });
        break;
      case "meta":
      default:
        query = query.order("meta_score", { ascending: false });
        break;
    }

    const { data, error } = await query.limit(120);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    let comps = (data ?? []) as CompStatsRow[];

    if (sort === "meta") {
      comps = [...comps].sort((a, b) => {
        const tierDiff = TIER_ORDER[a.tier] - TIER_ORDER[b.tier];
        if (tierDiff !== 0) return tierDiff;
        const scoreDiff = Number(b.meta_score ?? 0) - Number(a.meta_score ?? 0);
        if (scoreDiff !== 0) return scoreDiff;
        return Number(a.avg_placement) - Number(b.avg_placement);
      });
    }

    return NextResponse.json({ comps });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao buscar comps.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
