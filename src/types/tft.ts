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

export interface RiotMatchCompanion {
  content_ID: string;
  item_ID?: number;
  skin_ID: number;
  species: string;
}

export interface RiotMatchParticipant {
  puuid: string;
  placement: number;
  level: number;
  units: RiotMatchUnit[];
  traits: RiotMatchTrait[];
  companion?: RiotMatchCompanion | null;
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
  stats?: {
    mana?: number;
    initialMana?: number;
    range?: number;
    hp?: number;
    damage?: number;
    attackSpeed?: number;
    armor?: number;
    magicResist?: number;
  };
  ability?: {
    name: string;
    desc: string;
    formattedDesc: string;
  };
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
  associatedTraits?: string[];
}

export type AugmentTier = "silver" | "gold" | "prismatic";

export type AugmentCategory =
  | "trait"
  | "econ"
  | "reroll"
  | "items"
  | "combat_ap"
  | "combat_ad"
  | "combat_tank"
  | "combat_general";

export interface CDragonAugment {
  apiName: string;
  name: string;
  icon: string;
  associatedTraits: string[];
  formattedDesc: string;
  tier: AugmentTier;
  category: AugmentCategory;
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
  augments: Record<string, CDragonAugment>;
}

// ============================================================================
// Database & Aggregated Stats Types
// ============================================================================

export interface CompCoreUnit {
  unit_id: string;
  frequency: number; // % de jogos da comp que usam essa peça (0-100)
  avg_tier: number; // média de estrelas
  is_carry: boolean;
  is_item_holder?: boolean;
  is_flex?: boolean;
  avg_items?: number;
  itemized_rate?: number;
  best_items: string[]; // top 3 item apiNames (trio BiS ou fallback)
  alt_items: string[]; // próximos 3-4 melhores itens substitutos
  suggested_row?: number; // 0 = front, 3 = back (para tabuleiro 4x7)
  suggested_col?: number; // 0..6
}

export interface CompCoreTrait {
  trait_id: string;
  num_units: number;
  style: number;
}

export interface LateGameUpgrade {
  character_id: string;
  games: number;
  avg_placement: number;
  top4_rate: number;
  win_rate: number;
  delta: number;
}

export interface CompStatsRow {
  id?: number;
  comp_key: string;
  name: string;
  platform: string;
  patch?: string;
  tier: TierRank;
  meta_score?: number;
  games_played: number;
  avg_placement: number;
  top4_rate: number;
  win_rate: number;
  core_units: CompCoreUnit[];
  core_traits: CompCoreTrait[];
  late_game_upgrades?: LateGameUpgrade[];
  updated_at?: string;
}

export interface UnitStatsRow {
  id?: number;
  unit_id: string;
  platform: string;
  patch?: string;
  games_played: number;
  avg_placement: number;
  top4_rate: number;
  win_rate: number;
  three_star_rate?: number;
  best_items: string[];
  updated_at?: string;
}

export interface TraitStatsRow {
  id?: number;
  trait_id: string;
  num_units: number;
  style: number;
  platform: string;
  patch?: string;
  games_played: number;
  pick_rate: number;
  avg_placement: number;
  top4_rate: number;
  win_rate: number;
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
  patch?: string;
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
