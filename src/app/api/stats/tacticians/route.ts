import { NextResponse } from "next/server";
import { getCompanionsData } from "@/lib/cdragon/companions";
import { loadMatchesForRegion } from "@/lib/stats/matchLoader";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const region = (searchParams.get("region") ?? "global").toLowerCase();
    const patch = searchParams.get("patch") || "all";

    const [{ rows, availablePatches }, companions] = await Promise.all([
      loadMatchesForRegion(region, patch),
      getCompanionsData(),
    ]);

    const acc = new Map<
      string,
      {
        key: string;
        contentId: string;
        itemId: number;
        species: string;
        skinId: number;
        games: number;
        sum: number;
        top4: number;
        wins: number;
      }
    >();

    let totalParticipants = 0;
    let withCompanion = 0;

    for (const m of rows) {
      for (const p of m.participants ?? []) {
        totalParticipants += 1;
        const comp = p.companion as
          | {
              content_ID?: string;
              contentId?: string;
              item_ID?: number;
              itemId?: number;
              skin_ID?: number;
              skinId?: number;
              species?: string;
            }
          | null
          | undefined;

        if (!comp) continue;
        const rawContentId = comp.content_ID ?? comp.contentId ?? "";
        const itemId = Number(comp.item_ID ?? comp.itemId ?? 0);
        const skinId = Number(comp.skin_ID ?? comp.skinId ?? 0);
        const species = comp.species ?? "";

        if (!rawContentId && itemId <= 0 && !species) continue;

        withCompanion += 1;
        const contentId = rawContentId.toLowerCase();
        const key =
          contentId ||
          (itemId > 0 ? `item_${itemId}` : `${species}_${skinId}`);

        const prev = acc.get(key) ?? {
          key,
          contentId,
          itemId,
          species,
          skinId,
          games: 0,
          sum: 0,
          top4: 0,
          wins: 0,
        };
        prev.games += 1;
        prev.sum += p.placement;
        if (p.placement <= 4) prev.top4 += 1;
        if (p.placement === 1) prev.wins += 1;
        acc.set(key, prev);
      }
    }

    if (withCompanion === 0) {
      return NextResponse.json({
        hasCompanionData: false,
        tacticians: [],
        availablePatches,
        debug: { totalParticipants, withCompanion },
      });
    }

    const tacticians = [...acc.values()]
      .map((t) => {
        const info =
          (t.contentId && companions.byContentId[t.contentId]) ||
          (t.itemId > 0 && companions.byItemId[t.itemId]) ||
          null;

        const fallbackName = t.species
          ? `${t.species.replace(/^Pet/i, "")}${
              t.skinId > 0 ? ` #${t.skinId}` : ""
            }`
          : "Estrategista";

        const cleanSpecies =
          info?.speciesName &&
          !info.speciesName.startsWith("companion_species_name_") &&
          !info.speciesName.includes("_")
            ? info.speciesName
            : "";

        return {
          id: t.key,
          name: info?.name ?? fallbackName,
          species: cleanSpecies,
          rarity: info?.rarity ?? "Default",
          icon: info?.icon ?? "",
          games: t.games,
          pickRate: round2((t.games / Math.max(1, withCompanion)) * 100),
          avgPlacement: round2(t.sum / t.games),
          top4Rate: round2((t.top4 / t.games) * 100),
          winRate: round2((t.wins / t.games) * 100),
        };
      })
      .sort((a, b) => b.games - a.games || a.avgPlacement - b.avgPlacement);

    return NextResponse.json({
      hasCompanionData: true,
      tacticians,
      availablePatches,
      debug: { totalParticipants, withCompanion },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro ao carregar Estrategistas.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
