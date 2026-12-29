import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

// Carrega .env.local localmente; no GitHub Actions usa process.env diretamente
const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
}

import { runAggregation } from "../src/lib/aggregator/engine";
import { getCDragonData } from "../src/lib/cdragon/cache";
import {
  fetchMatchDetail,
  fetchMatchIdsByPuuid,
  fetchTopLadderPuuids,
  RiotApiAuthError,
  sleep,
} from "../src/lib/riot/client";
import { getRegionalRoute, isValidPlatform } from "../src/lib/riot/regions";
import { getSupabaseAdmin } from "../src/lib/supabase/admin";

const COLLECT_DELAY_MS = 1250; // ~1.25s entre chamadas para respeitar rate limit

interface CliArgs {
  target: number;
  regions: string[];
  help: boolean;
}

function parseCliArgs(argv: string[]): CliArgs {
  let target = 150;
  let regions = ["br1", "kr", "na1", "euw1"];
  let help = false;

  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg.startsWith("--target=")) {
      const val = Number(arg.split("=")[1]);
      if (Number.isFinite(val) && val > 0) {
        target = Math.floor(val);
      }
    } else if (arg.startsWith("--regions=")) {
      const raw = arg.split("=")[1] ?? "";
      const list = raw
        .split(",")
        .map((r) => r.trim().toLowerCase())
        .filter((r) => r.length > 0);
      if (list.length > 0) {
        regions = list;
      }
    }
  }

  return { target, regions, help };
}

async function fetchExistingMatchIds(allIds: string[]): Promise<Set<string>> {
  const supabase = getSupabaseAdmin();
  const existing = new Set<string>();
  const chunkSize = 200;

  for (let i = 0; i < allIds.length; i += chunkSize) {
    const slice = allIds.slice(i, i + chunkSize);
    const { data, error } = await supabase
      .from("matches")
      .select("match_id")
      .in("match_id", slice);

    if (error) {
      throw new Error(`Erro ao verificar partidas existentes: ${error.message}`);
    }

    for (const row of (data ?? []) as Array<{ match_id: string }>) {
      existing.add(row.match_id);
    }
  }

  return existing;
}

async function main() {
  const { target, regions, help } = parseCliArgs(process.argv.slice(2));

  if (help) {
    console.log(
      "Uso: npm run collect -- --target=150 --regions=br1,kr,na1,euw1"
    );
    process.exit(0);
  }

  const validRegions = regions.filter((r) => {
    if (!isValidPlatform(r)) {
      console.warn(`[WARN] Região ignorada (inválida): ${r}`);
      return false;
    }
    return true;
  });

  if (validRegions.length === 0) {
    console.error("[ERRO] Nenhuma região válida informada.");
    process.exit(1);
  }

  console.log(
    `[TFTMeta Collect] Meta: ${target} partidas | Regiões: ${validRegions
      .map((r) => r.toUpperCase())
      .join(", ")}`
  );

  const supabase = getSupabaseAdmin();
  const cdragon = await getCDragonData();
  const currentSetNumber = cdragon.setNumber;
  console.log(`[TFTMeta Collect] Set atual (CDragon): Set ${currentSetNumber}`);

  let totalSaved = 0;

  for (let idx = 0; idx < validRegions.length; idx++) {
    const platform = validRegions[idx];
    const remainingTarget = Math.max(0, target - totalSaved);
    if (remainingTarget === 0) break;

    const remainingRegions = validRegions.length - idx;
    const regionQuota = Math.ceil(remainingTarget / remainingRegions);
    const regional = getRegionalRoute(platform);

    console.log(
      `\n[${platform.toUpperCase()}] Buscando até ${regionQuota} partidas novas (rota ${regional})...`
    );

    let regionSaved = 0;
    let skippedNonRanked = 0;
    let skippedOldSet = 0;

    try {
      const { puuids, tierUsed } = await fetchTopLadderPuuids(platform, 15);
      if (puuids.length === 0) {
        console.warn(`[${platform.toUpperCase()}] Nenhum jogador na ladder.`);
        await supabase.from("sync_logs").insert({
          platform,
          matches_fetched: 0,
          status: "partial",
          message: "Nenhum jogador encontrado na ladder (auto-collect).",
        });
        continue;
      }

      const candidateIds = new Set<string>();
      for (const puuid of puuids) {
        if (candidateIds.size >= regionQuota * 4) break;
        await sleep(COLLECT_DELAY_MS);
        const ids = await fetchMatchIdsByPuuid(platform, puuid, 50);
        for (const id of ids) candidateIds.add(id);
      }

      const allIds = [...candidateIds];
      const existingSet = await fetchExistingMatchIds(allIds);
      const newMatchIds = allIds.filter((id) => !existingSet.has(id));

      console.log(
        `[${platform.toUpperCase()}] ${allIds.length} IDs encontrados, ${
          existingSet.size
        } já no banco, ${newMatchIds.length} inéditos.`
      );

      const rowsToInsert: Array<{
        match_id: string;
        platform: string;
        regional: string;
        tft_set_number: number;
        game_version: string;
        game_datetime: number;
        participants: unknown;
      }> = [];

      for (const matchId of newMatchIds) {
        if (rowsToInsert.length >= regionQuota) break;

        await sleep(COLLECT_DELAY_MS);
        const detail = await fetchMatchDetail(platform, matchId);

        if (detail.info.queue_id !== 1100) {
          skippedNonRanked += 1;
          continue;
        }

        if (detail.info.tft_set_number !== currentSetNumber) {
          skippedOldSet += 1;
          continue;
        }

        const cleanParticipants = detail.info.participants.map((p) => ({
          puuid: p.puuid,
          placement: p.placement,
          level: p.level,
          companion: p.companion ?? null,
          units: (p.units ?? []).map((u) => ({
            character_id: u.character_id,
            tier: u.tier,
            rarity: u.rarity,
            itemNames: u.itemNames ?? [],
          })),
          traits: (p.traits ?? []).map((t) => ({
            name: t.name,
            num_units: t.num_units,
            style: t.style,
          })),
        }));

        rowsToInsert.push({
          match_id: detail.metadata.match_id,
          platform,
          regional,
          tft_set_number: detail.info.tft_set_number,
          game_version: detail.info.game_version,
          game_datetime: detail.info.game_datetime,
          participants: cleanParticipants,
        });
      }

      if (rowsToInsert.length > 0) {
        const { error: upsertErr } = await supabase
          .from("matches")
          .upsert(rowsToInsert, { onConflict: "match_id" });

        if (upsertErr) {
          throw new Error(`Erro ao salvar partidas: ${upsertErr.message}`);
        }
        regionSaved = rowsToInsert.length;
        totalSaved += regionSaved;
      }

      const logMsg = `Auto-collect (${tierUsed}): ${regionSaved} ranqueadas do Set ${currentSetNumber} salvas (${skippedNonRanked} não-ranqueadas, ${skippedOldSet} de outro set).`;
      console.log(`[${platform.toUpperCase()}] ${logMsg}`);

      await supabase.from("sync_logs").insert({
        platform,
        matches_fetched: regionSaved,
        status: "success",
        message: logMsg,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro desconhecido na coleta.";

      try {
        await supabase.from("sync_logs").insert({
          platform,
          matches_fetched: regionSaved,
          status: regionSaved > 0 ? "partial" : "error",
          message: `Auto-collect erro: ${msg}`,
        });
      } catch {
        // Ignora erro secundário de log
      }

      if (err instanceof RiotApiAuthError) {
        console.error(`\n[FATAL 401/403] ${msg}`);
        process.exit(1);
      }

      console.error(`[${platform.toUpperCase()}] Falha: ${msg}`);
    }
  }

  console.log(
    `\n[TFTMeta Collect] Coleta finalizada: ${totalSaved} novas partidas salvas. Executando agregador...`
  );
  const agg = await runAggregation();
  console.log(
    `[TFTMeta Collect] Agregação concluída: Set ${agg.setNumber} | ${agg.matchesProcessed} partidas | ${agg.compsCount} comps | ${agg.unitsCount} campeões | ${agg.itemsCount} itens.`
  );
}

main().catch((err) => {
  console.error("[FATAL]", err instanceof Error ? err.message : err);
  process.exit(1);
});
