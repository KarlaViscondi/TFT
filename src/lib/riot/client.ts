import type { RiotMatchResponse } from "@/types/tft";
import { getRegionalRoute } from "./regions";

const DEFAULT_DELAY_MS = 1200;

export class RiotApiAuthError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "RiotApiAuthError";
    this.status = status;
  }
}

export class RiotApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "RiotApiError";
    this.status = status;
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRiotApiKey(): string {
  const apiKey = process.env.RIOT_API_KEY?.trim();
  if (!apiKey) {
    throw new RiotApiAuthError(
      401,
      "RIOT_API_KEY não configurada no arquivo .env.local."
    );
  }
  return apiKey;
}

/**
 * Executa requisição autenticada para a Riot API com tratamento de 429 (Retry-After)
 * e erro explícito 401/403 para chave expirada ou inválida.
 */
async function riotFetch<T>(url: string, attempt = 1): Promise<T> {
  const apiKey = getRiotApiKey();

  const res = await fetch(url, {
    headers: {
      "X-Riot-Token": apiKey,
    },
    cache: "no-store",
  });

  if (res.status === 401 || res.status === 403) {
    throw new RiotApiAuthError(
      res.status,
      "Chave da Riot API expirada ou inválida (HTTP 401/403). Renove sua RIOT_API_KEY de 24h no portal da Riot e atualize o .env.local."
    );
  }

  if (res.status === 429) {
    if (attempt > 3) {
      throw new RiotApiError(
        429,
        "Rate limit excedido repetidamente pela Riot API (HTTP 429)."
      );
    }
    const retryAfterHeader = res.headers.get("Retry-After");
    const retrySeconds = retryAfterHeader ? Number(retryAfterHeader) : 5;
    const waitMs = Math.max(1500, (Number.isFinite(retrySeconds) ? retrySeconds : 5) * 1000 + 250);
    await sleep(waitMs);
    return riotFetch<T>(url, attempt + 1);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new RiotApiError(
      res.status,
      `Erro na Riot API (${res.status}): ${body || res.statusText}`
    );
  }

  return (await res.json()) as T;
}

interface LeagueEntry {
  puuid?: string;
  summonerId?: string;
  leaguePoints: number;
}

interface LeagueListResponse {
  tier: string;
  entries: LeagueEntry[];
}

interface SummonerResponse {
  id: string;
  puuid: string;
}

/**
 * Busca PUUIDs de jogadores Challenger, com fallback para Grandmaster e Master.
 * Usa `entry.puuid` diretamente se disponível no payload para economizar requisições.
 */
export async function fetchTopLadderPuuids(
  platform: string,
  limit = 15
): Promise<{ puuids: string[]; tierUsed: string }> {
  const normalized = platform.toLowerCase();
  const tiers = ["challenger", "grandmaster", "master"] as const;

  for (const tier of tiers) {
    const url = `https://${normalized}.api.riotgames.com/tft/league/v1/${tier}`;
    const data = await riotFetch<LeagueListResponse>(url);

    if (!data?.entries || data.entries.length === 0) {
      await sleep(DEFAULT_DELAY_MS);
      continue;
    }

    const sorted = [...data.entries].sort((a, b) => b.leaguePoints - a.leaguePoints);
    const selected = sorted.slice(0, limit);
    const puuids: string[] = [];

    for (const entry of selected) {
      if (entry.puuid) {
        puuids.push(entry.puuid);
      } else if (entry.summonerId) {
        await sleep(DEFAULT_DELAY_MS);
        const sumUrl = `https://${normalized}.api.riotgames.com/tft/summoner/v1/summoners/${entry.summonerId}`;
        const summoner = await riotFetch<SummonerResponse>(sumUrl);
        if (summoner?.puuid) {
          puuids.push(summoner.puuid);
        }
      }
    }

    if (puuids.length > 0) {
      return { puuids, tierUsed: tier.toUpperCase() };
    }
  }

  return { puuids: [], tierUsed: "NONE" };
}

/**
 * Busca IDs de partidas recentes de um jogador na rota regional.
 */
export async function fetchMatchIdsByPuuid(
  platform: string,
  puuid: string,
  count = 10
): Promise<string[]> {
  const regional = getRegionalRoute(platform);
  const url = `https://${regional}.api.riotgames.com/tft/match/v1/matches/by-puuid/${encodeURIComponent(
    puuid
  )}/ids?start=0&count=${count}`;

  return riotFetch<string[]>(url);
}

/**
 * Busca detalhes completos de uma partida na rota regional.
 */
export async function fetchMatchDetail(
  platform: string,
  matchId: string
): Promise<RiotMatchResponse> {
  const regional = getRegionalRoute(platform);
  const url = `https://${regional}.api.riotgames.com/tft/match/v1/matches/${encodeURIComponent(
    matchId
  )}`;

  return riotFetch<RiotMatchResponse>(url);
}

export const RIOT_REQUEST_DELAY_MS = DEFAULT_DELAY_MS;
