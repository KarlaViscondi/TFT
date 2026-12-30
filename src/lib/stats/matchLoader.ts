import { getCDragonData } from "@/lib/cdragon/cache";
import { extractPatch, sortPatchesDesc } from "@/lib/stats/patch";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { RiotMatchParticipant } from "@/types/tft";

export interface LoadedMatchRow {
  match_id: string;
  platform: string;
  game_version?: string | null;
  game_datetime: number;
  participants: RiotMatchParticipant[];
}

const MATCH_CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutos
const PAGE_SIZE = 1000;
const MAX_MATCHES = 5000;

const globalForMatchCache = globalThis as typeof globalThis & {
  __tftStatsMatchCache?: Map<
    string,
    {
      fetchedAt: number;
      setNumber: number;
      rows: LoadedMatchRow[];
      availablePatches: string[];
    }
  >;
};

export async function loadMatchesForRegion(
  region: string,
  patch = "all"
): Promise<{
  setNumber: number;
  rows: LoadedMatchRow[];
  availablePatches: string[];
}> {
  const normalized = (region || "global").toLowerCase();
  const normalizedPatch = patch || "all";
  const cdragon = await getCDragonData();
  const setNumber = cdragon.setNumber;

  if (!globalForMatchCache.__tftStatsMatchCache) {
    globalForMatchCache.__tftStatsMatchCache = new Map();
  }

  let cached = globalForMatchCache.__tftStatsMatchCache.get(normalized);
  if (
    !cached ||
    cached.setNumber !== setNumber ||
    Date.now() - cached.fetchedAt >= MATCH_CACHE_TTL_MS
  ) {
    const supabase = getSupabaseAdmin();
    const allRows: LoadedMatchRow[] = [];

    for (let offset = 0; offset < MAX_MATCHES; offset += PAGE_SIZE) {
      let query = supabase
        .from("matches")
        .select("match_id, platform, game_version, game_datetime, participants")
        .eq("tft_set_number", setNumber)
        .order("game_datetime", { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);

      if (normalized !== "global") {
        query = query.eq("platform", normalized);
      }

      const { data, error } = await query;
      if (error) {
        throw new Error(`Erro ao carregar partidas: ${error.message}`);
      }

      const page = (data ?? []) as LoadedMatchRow[];
      allRows.push(...page);
      if (page.length < PAGE_SIZE) break;
    }

    const patchSet = new Set<string>();
    for (const r of allRows) {
      patchSet.add(extractPatch(r.game_version));
    }

    cached = {
      fetchedAt: Date.now(),
      setNumber,
      rows: allRows,
      availablePatches: sortPatchesDesc([...patchSet]),
    };
    globalForMatchCache.__tftStatsMatchCache.set(normalized, cached);
  }

  const filteredRows =
    normalizedPatch === "all"
      ? cached.rows
      : cached.rows.filter(
          (r) => extractPatch(r.game_version) === normalizedPatch
        );

  return {
    setNumber,
    rows: filteredRows,
    availablePatches: cached.availablePatches,
  };
}
