import { NextResponse } from "next/server";
import { runAggregation } from "@/lib/aggregator/engine";
import { isSyncAuthorized } from "@/lib/auth/syncAuth";
import { getCDragonData } from "@/lib/cdragon/cache";
import {
  fetchMatchDetail,
  fetchMatchIdsByPuuid,
  fetchTopLadderPuuids,
  RIOT_REQUEST_DELAY_MS,
  RiotApiAuthError,
  RiotApiError,
  sleep,
} from "@/lib/riot/client";
import { getRegionalRoute, isValidPlatform } from "@/lib/riot/regions";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

interface SyncRequestBody {
  platform?: string;
  maxMatches?: number;
}

export async function POST(request: Request) {
  const auth = await isSyncAuthorized(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: "Acesso não autorizado. Desbloqueie o painel Sync primeiro." },
      { status: 401 }
    );
  }

  let platform = "br1";
  let fetchedCount = 0;
  const supabase = getSupabaseAdmin();

  try {
    const body = (await request.json().catch(() => ({}))) as SyncRequestBody;
    platform = (body.platform ?? "br1").toLowerCase();
    const maxMatches = Math.min(Math.max(Number(body.maxMatches ?? 20), 1), 40);

    if (!isValidPlatform(platform)) {
      return NextResponse.json(
        { error: `Servidor inválido: ${platform}` },
        { status: 400 }
      );
    }

    const regional = getRegionalRoute(platform);
    const cdragon = await getCDragonData();
    const currentSetNumber = cdragon.setNumber;

    // 1. Buscar jogadores do topo da ladder (Challenger -> GM -> Master)
    const { puuids, tierUsed } = await fetchTopLadderPuuids(platform, 12);
    if (puuids.length === 0) {
      await supabase.from("sync_logs").insert({
        platform,
        matches_fetched: 0,
        status: "partial",
        message: `Nenhum jogador encontrado na ladder (${platform}).`,
      });
      return NextResponse.json({
        platform,
        tierUsed,
        matchesFetched: 0,
        skippedNonRanked: 0,
        message: "Nenhum jogador encontrado na ladder.",
      });
    }

    // 2. Coletar IDs de partidas recentes
    const candidateMatchIds = new Set<string>();
    for (const puuid of puuids) {
      if (candidateMatchIds.size >= maxMatches * 3) break;
      await sleep(RIOT_REQUEST_DELAY_MS);
      const ids = await fetchMatchIdsByPuuid(platform, puuid, 10);
      for (const id of ids) candidateMatchIds.add(id);
    }

    const allIds = [...candidateMatchIds];
    if (allIds.length === 0) {
      return NextResponse.json({
        platform,
        tierUsed,
        matchesFetched: 0,
        message: "Nenhuma partida recente encontrada.",
      });
    }

    // 3. Verificar no Supabase quais match_id ainda não existem
    const { data: existingRows, error: existErr } = await supabase
      .from("matches")
      .select("match_id")
      .in("match_id", allIds);

    if (existErr) {
      throw new Error(`Erro ao verificar partidas existentes: ${existErr.message}`);
    }

    const existingSet = new Set(
      (existingRows ?? []).map((r: { match_id: string }) => r.match_id)
    );
    const newMatchIds = allIds
      .filter((id) => !existingSet.has(id))
      .slice(0, maxMatches);

    // 4. Baixar detalhes apenas das partidas novas (queue_id === 1100)
    let skippedNonRanked = 0;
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
      await sleep(RIOT_REQUEST_DELAY_MS);
      const detail = await fetchMatchDetail(platform, matchId);

      // Apenas partidas ranqueadas padrão (queue_id === 1100)
      if (detail.info.queue_id !== 1100) {
        skippedNonRanked += 1;
        continue;
      }

      // Ignorar augments; manter placement, level, units, traits e companion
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
      const { error: insertErr } = await supabase
        .from("matches")
        .upsert(rowsToInsert, { onConflict: "match_id" });

      if (insertErr) {
        throw new Error(`Erro ao salvar partidas: ${insertErr.message}`);
      }
      fetchedCount = rowsToInsert.length;
    }

    // 5. Recalcular agregações automaticamente ao final da coleta
    const aggregation = await runAggregation();

    const msg = `Coleta (${tierUsed}) concluída: ${fetchedCount} ranqueadas salvas (${skippedNonRanked} não-ranqueadas ignoradas). Set ${currentSetNumber} agregado (${aggregation.compsCount} comps).`;

    await supabase.from("sync_logs").insert({
      platform,
      matches_fetched: fetchedCount,
      status: "success",
      message: msg,
    });

    return NextResponse.json({
      platform,
      tierUsed,
      matchesFetched: fetchedCount,
      alreadyExisting: allIds.length - newMatchIds.length,
      skippedNonRanked,
      aggregation,
      message: msg,
    });
  } catch (err) {
    const isAuthError = err instanceof RiotApiAuthError;
    const status =
      err instanceof RiotApiAuthError || err instanceof RiotApiError
        ? err.status
        : 500;
    const message =
      err instanceof Error ? err.message : "Erro inesperado durante a sincronização.";

    try {
      await supabase.from("sync_logs").insert({
        platform,
        matches_fetched: fetchedCount,
        status: fetchedCount > 0 ? "partial" : "error",
        message,
      });
    } catch {
      // Ignora falha secundária de log
    }

    return NextResponse.json(
      {
        error: message,
        isAuthError,
        platform,
        matchesFetched: fetchedCount,
      },
      { status }
    );
  }
}
