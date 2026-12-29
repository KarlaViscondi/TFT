import type { PlatformInfo, RegionalRoute } from "@/types/tft";

export const PLATFORM_TO_REGIONAL: Record<string, RegionalRoute> = {
  // Americas
  br1: "americas",
  na1: "americas",
  la1: "americas",
  la2: "americas",
  // Europe
  euw1: "europe",
  eun1: "europe",
  tr1: "europe",
  ru: "europe",
  // Asia
  kr: "asia",
  jp1: "asia",
  // SEA
  oc1: "sea",
  ph2: "sea",
  sg2: "sea",
  th2: "sea",
  tw2: "sea",
  vn2: "sea",
};

export const PLATFORMS: PlatformInfo[] = [
  { id: "br1", label: "BR1 (Brasil)", regional: "americas" },
  { id: "na1", label: "NA1 (América do Norte)", regional: "americas" },
  { id: "la1", label: "LA1 (LAN)", regional: "americas" },
  { id: "la2", label: "LA2 (LAS)", regional: "americas" },
  { id: "euw1", label: "EUW1 (Europa Oeste)", regional: "europe" },
  { id: "eun1", label: "EUN1 (Europa Nórdica/Leste)", regional: "europe" },
  { id: "tr1", label: "TR1 (Turquia)", regional: "europe" },
  { id: "ru", label: "RU (Rússia)", regional: "europe" },
  { id: "kr", label: "KR (Coreia)", regional: "asia" },
  { id: "jp1", label: "JP1 (Japão)", regional: "asia" },
  { id: "oc1", label: "OC1 (Oceania)", regional: "sea" },
  { id: "ph2", label: "PH2 (Filipinas)", regional: "sea" },
  { id: "sg2", label: "SG2 (Singapura)", regional: "sea" },
  { id: "th2", label: "TH2 (Tailândia)", regional: "sea" },
  { id: "tw2", label: "TW2 (Taiwan)", regional: "sea" },
  { id: "vn2", label: "VN2 (Vietnã)", regional: "sea" },
];

export const MAIN_QUEUE_PLATFORMS = ["br1", "na1", "kr", "euw1"] as const;

export function getRegionalRoute(platform: string): RegionalRoute {
  const normalized = platform.toLowerCase();
  const route = PLATFORM_TO_REGIONAL[normalized];
  if (!route) {
    throw new Error(`Plataforma Riot desconhecida: "${platform}".`);
  }
  return route;
}

export function isValidPlatform(platform: string): boolean {
  return platform.toLowerCase() in PLATFORM_TO_REGIONAL;
}
