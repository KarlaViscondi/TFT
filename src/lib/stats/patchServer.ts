import { getSupabaseClient } from "@/lib/supabase/client";
import { sortPatchesDesc } from "@/lib/stats/patch";

/**
 * Retorna a lista de patches disponíveis na tabela `comp_stats` para a plataforma,
 * ordenada do mais recente para o mais antigo (excluindo `'all'`).
 */
export async function getAvailablePatchesForPlatform(
  platform: string
): Promise<string[]> {
  const supabase = getSupabaseClient();
  const { data } = await supabase
    .from("comp_stats")
    .select("patch")
    .eq("platform", platform)
    .neq("patch", "all")
    .limit(500);

  const set = new Set<string>();
  for (const row of (data ?? []) as Array<{ patch?: string | null }>) {
    if (row.patch && row.patch !== "all") {
      set.add(row.patch);
    }
  }
  return sortPatchesDesc([...set]);
}
