export type TierRank = "S" | "A" | "B" | "C";

export type RegionalRoute = "americas" | "europe" | "asia" | "sea";

export interface PlatformInfo {
  id: string;
  label: string;
  regional: RegionalRoute;
}

// ============================================================================
// Riot TFT Match API Types (Augments ignorados intencionalmente)
// ============================================================================

export interface RiotMatchUnit {
  character_id: string;
  itemNames: string[];
  name?: string;
  rarity?: number;
  tier: number;
}

export interface RiotMatchTrait {
  name: string;
  num_units: number;
  style: number; // 0 = inativo, 1 = bronze, 2 = prata, 3 = ouro, 4 = cromático/único
  tier_current?: number;
  tier_total?: number;
}

export interface RiotMatchParticipant {
  puuid: string;
  placement: number;
  level: number;
  units: RiotMatchUnit[];
  traits: RiotMatchTrait[];
}

export interface RiotMatchResponse {
  metadata: {
    data_version: string;
    match_id: string;
    participants: string[];
  };
  info: {
    game_datetime: number;
    game_length: number;
    game_version: string;
    queue_id: number;
    tft_set_number: number;
    tft_set_core_name?: string;
    participants: RiotMatchParticipant[];
  };
}

// ============================================================================
// CommunityDragon Lean Static Data Types
// ============================================================================

export interface CDragonChampion {
  apiName: string;
  name: string;
  cost: number;
  traits: string[];
  icon: string;
}

export interface CDragonTraitEffect {
  minUnits: number;
  maxUnits: number;
  style: number;
}

export interface CDragonTrait {
  apiName: string;
  name: string;
  desc: string;
  icon: string;
  effects: CDragonTraitEffect[];
}

export interface CDragonItem {
  apiName: string;
  name: string;
  desc: string;
  icon: string;
  composition: string[];
  effects: Record<string, number>;
  unique: boolean;
  isComponent: boolean;
  isCraftable: boolean;
}

export interface CDragonSetData {
  setNumber: number;
  setName: string;
  mutator: string;
  fetchedAt: number;
  champions: Record<string, CDragonChampion>;
  traits: Record<string, CDragonTrait>;
  items: Record<string, CDragonItem>;
  components: CDragonItem[];
}

// ============================================================================
// Database & Aggregated Stats Types
// ============================================================================

export interface CompCoreUnit {
  unit_id: string;
  frequency: number; // % de jogos da comp que usam essa peça (0-100)
  avg_tier: number; // média de estrelas
  is_carry: boolean;
  best_items: string[]; // top 3 item apiNames
  alt_items: string[]; // itens substitutos (4º-6º mais usados)
  suggested_row?: number; // 0 = front, 3 = back (para tabuleiro 4x7)
  suggested_col?: number; // 0..6
}

export interface CompCoreTrait {
  trait_id: string;
  num_units: number;
  style: number;
}

export interface CompStatsRow {
  id?: number;
  comp_key: string;
  name: string;
  platform: string;
  tier: TierRank;
  games_played: number;
  avg_placement: number;
  top4_rate: number;
  win_rate: number;
  core_units: CompCoreUnit[];
  core_traits: CompCoreTrait[];
  updated_at?: string;
}

export interface UnitStatsRow {
  id?: number;
  unit_id: string;
  platform: string;
  games_played: number;
  avg_placement: number;
  top4_rate: number;
  win_rate: number;
  best_items: string[];
  updated_at?: string;
}

export interface ItemHolderStat {
  unit_id: string;
  games: number;
  avg_placement: number;
}

export interface ItemStatsRow {
  id?: number;
  item_id: string;
  platform: string;
  games_played: number;
  avg_placement: number;
  top4_rate: number;
  win_rate: number;
  best_holders: ItemHolderStat[];
  updated_at?: string;
}

export interface SyncLogRow {
  id: number;
  platform: string;
  matches_fetched: number;
  status: "success" | "partial" | "error";
  message: string | null;
  created_at: string;
}
