import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import {
  aggregateMatchesInMemory,
  type MatchRow,
} from "../src/lib/aggregator/engine";
import { resolveItem } from "../src/lib/cdragon/assets";
import { getCDragonData } from "../src/lib/cdragon/cache";
import { getSupabaseAdmin } from "../src/lib/supabase/admin";

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    console.error(`[FAIL] ${msg}`);
    process.exit(1);
  }
}

async function main() {
  console.log("[test:aggregator] Carregando CommunityDragon...");
  const cdragon = await getCDragonData();

  console.log("[test:aggregator] Lendo amostra de partidas do Supabase...");
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("matches")
    .select("match_id, platform, tft_set_number, game_version, participants")
    .eq("tft_set_number", cdragon.setNumber)
    .order("game_datetime", { ascending: false })
    .limit(600);

  if (error || !data || data.length === 0) {
    console.error(
      `[FAIL] Não foi possível carregar partidas para o teste: ${
        error?.message ?? "0 partidas"
      }`
    );
    process.exit(1);
  }

  const rows = data as MatchRow[];
  console.log(`[test:aggregator] ${rows.length} partidas carregadas.`);

  // Rodada 1: entrada normal
  const run1 = aggregateMatchesInMemory(rows, cdragon, "global", "all");

  // Rodada 2: partidas e participantes embaralhados
  const shuffledRows = shuffle(rows).map((r) => ({
    ...r,
    participants: shuffle(r.participants ?? []),
  }));
  const run2 = aggregateMatchesInMemory(shuffledRows, cdragon, "global", "all");

  // 1. Determinismo exato
  assert(
    run1.comps.length === run2.comps.length,
    `Número de comps divergiu após embaralhar: ${run1.comps.length} vs ${run2.comps.length}`
  );
  for (let i = 0; i < run1.comps.length; i++) {
    const c1 = run1.comps[i];
    const c2 = run2.comps[i];
    assert(
      c1.name === c2.name &&
        c1.tier === c2.tier &&
        c1.games_played === c2.games_played &&
        c1.avg_placement === c2.avg_placement,
      `Comp[${i}] divergiu: ${c1.name}(${c1.games_played}) vs ${c2.name}(${c2.games_played})`
    );
    const u1 = c1.core_units.map((u) => u.unit_id).join(",");
    const u2 = c2.core_units.map((u) => u.unit_id).join(",");
    assert(u1 === u2, `core_units divergiu em ${c1.name}`);
  }
  console.log(`[PASS] Determinismo validado (${run1.comps.length} comps idênticas).`);

  // 2. Sem nomes duplicados
  const seenNames = new Set<string>();
  for (const c of run1.comps) {
    assert(!seenNames.has(c.name), `Nome duplicado encontrado: ${c.name}`);
    seenNames.add(c.name);
  }
  console.log("[PASS] Zero nomes duplicados.");

  // 3. Integridade de sinergias (exceto K/DA que conta estrelas)
  const traitApiByName = new Map<string, string>();
  for (const tr of Object.values(cdragon.traits)) {
    traitApiByName.set(tr.name.toLowerCase(), tr.apiName);
  }

  for (const c of run1.comps) {
    const core = c.core_units.filter((u) => !u.is_flex);
    const expectedCounts = new Map<string, number>();

    for (const u of core) {
      for (const trName of cdragon.champions[u.unit_id]?.traits ?? []) {
        const tid = traitApiByName.get(trName.toLowerCase()) ?? trName;
        expectedCounts.set(tid, (expectedCounts.get(tid) ?? 0) + 1);
      }
      for (const itemId of u.best_items ?? []) {
        const item = resolveItem(itemId, cdragon.items);
        if (!item) continue;
        const matched = new Set<string>();
        for (const at of item.associatedTraits ?? []) {
          const atName = cdragon.traits[at]?.name?.toLowerCase();
          matched.add((atName ? traitApiByName.get(atName) : undefined) ?? at);
        }
        if (matched.size === 0 && /emblema|emblem/i.test(item.name)) {
          const lower = item.name.toLowerCase();
          for (const [tName, tId] of traitApiByName.entries()) {
            if (lower.includes(tName)) matched.add(tId);
          }
        }
        for (const tid of matched) {
          expectedCounts.set(tid, (expectedCounts.get(tid) ?? 0) + 1);
        }
      }
    }

    for (const tr of c.core_traits) {
      if (tr.trait_id === "DA_KDA19" || /kda/i.test(tr.trait_id)) continue;
      const expected = expectedCounts.get(tr.trait_id) ?? 0;
      assert(
        tr.num_units === expected,
        `Sinergia ${tr.trait_id} em ${c.name} exibiu ${tr.num_units}, esperado ${expected}`
      );
    }
  }
  console.log("[PASS] Integridade de sinergias validada.");

  // 4. Isolamento de custo 6-7 (nenhum custo >= 6 em core_units quando há 8 de custo 1-5)
  for (const c of run1.comps) {
    const core = c.core_units.filter((u) => !u.is_flex);
    const hasCap = core.some(
      (u) => (cdragon.champions[u.unit_id]?.cost ?? 1) >= 6
    );
    const baseCount = core.filter(
      (u) => (cdragon.champions[u.unit_id]?.cost ?? 1) <= 5
    ).length;
    assert(
      !hasCap || baseCount < 8,
      `Campeão custo >= 6 indevido em core_units de ${c.name}`
    );
  }
  console.log("[PASS] Isolamento de custo 6–7 validado.");

  console.log("[test:aggregator] Todos os testes passaram com sucesso!");
}

main().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
