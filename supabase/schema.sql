-- ============================================================================
-- TFT Meta & Tier List - Schema Supabase (PostgreSQL)
-- ============================================================================

-- 1. Tabela de Partidas Coletadas (apenas ranqueadas queue_id = 1100)
CREATE TABLE IF NOT EXISTS public.matches (
  match_id        text PRIMARY KEY,
  platform        text NOT NULL,
  regional        text NOT NULL,
  tft_set_number  integer,
  game_version    text,
  game_datetime   bigint NOT NULL,
  participants    jsonb NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_matches_platform_datetime
  ON public.matches (platform, game_datetime DESC);

CREATE INDEX IF NOT EXISTS idx_matches_set_platform
  ON public.matches (tft_set_number, platform);

CREATE INDEX IF NOT EXISTS idx_matches_created_at
  ON public.matches (created_at DESC);

-- 2. Estatísticas Agregadas de Composições
CREATE TABLE IF NOT EXISTS public.comp_stats (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  comp_key       text NOT NULL,
  name           text NOT NULL,
  platform       text NOT NULL, -- 'global' ou código da plataforma (ex: 'br1')
  patch          text NOT NULL DEFAULT 'all', -- 'all' ou '16.2' / 'Atual'
  tier           text NOT NULL CHECK (tier IN ('S', 'A', 'B', 'C')),
  meta_score     numeric(6, 3) NOT NULL DEFAULT 0,
  games_played   integer NOT NULL DEFAULT 0,
  avg_placement  numeric(4, 2) NOT NULL,
  top4_rate      numeric(5, 2) NOT NULL,
  win_rate       numeric(5, 2) NOT NULL,
  core_units     jsonb NOT NULL DEFAULT '[]'::jsonb,
  core_traits    jsonb NOT NULL DEFAULT '[]'::jsonb,
  late_game_upgrades jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_comp_stats_key_platform_patch UNIQUE (comp_key, platform, patch)
);

CREATE INDEX IF NOT EXISTS idx_comp_stats_platform_tier_avp
  ON public.comp_stats (platform, tier, avg_placement ASC);

CREATE INDEX IF NOT EXISTS idx_comp_stats_platform_games
  ON public.comp_stats (platform, games_played DESC);

-- 3. Estatísticas Agregadas de Campeões
CREATE TABLE IF NOT EXISTS public.unit_stats (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  unit_id         text NOT NULL,
  platform        text NOT NULL, -- 'global' ou código da plataforma
  patch           text NOT NULL DEFAULT 'all',
  games_played    integer NOT NULL DEFAULT 0,
  avg_placement   numeric(4, 2) NOT NULL,
  top4_rate       numeric(5, 2) NOT NULL,
  win_rate        numeric(5, 2) NOT NULL,
  three_star_rate numeric(5, 2) NOT NULL DEFAULT 0,
  best_items      jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_unit_stats_id_platform_patch UNIQUE (unit_id, platform, patch)
);

CREATE INDEX IF NOT EXISTS idx_unit_stats_platform_avp
  ON public.unit_stats (platform, avg_placement ASC);

-- 4. Estatísticas Agregadas de Itens
CREATE TABLE IF NOT EXISTS public.item_stats (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_id        text NOT NULL,
  platform       text NOT NULL, -- 'global' ou código da plataforma
  patch          text NOT NULL DEFAULT 'all',
  games_played   integer NOT NULL DEFAULT 0,
  avg_placement  numeric(4, 2) NOT NULL,
  top4_rate      numeric(5, 2) NOT NULL,
  win_rate       numeric(5, 2) NOT NULL,
  best_holders   jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_item_stats_id_platform_patch UNIQUE (item_id, platform, patch)
);

CREATE INDEX IF NOT EXISTS idx_item_stats_platform_avp
  ON public.item_stats (platform, avg_placement ASC);

-- 5. Estatísticas Agregadas de Sinergias (Trait + Breakpoint)
CREATE TABLE IF NOT EXISTS public.trait_stats (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trait_id       text NOT NULL,
  num_units      integer NOT NULL,
  style          integer NOT NULL DEFAULT 1,
  platform       text NOT NULL,
  patch          text NOT NULL DEFAULT 'all',
  games_played   integer NOT NULL DEFAULT 0,
  pick_rate      numeric(5, 2) NOT NULL DEFAULT 0,
  avg_placement  numeric(4, 2) NOT NULL,
  top4_rate      numeric(5, 2) NOT NULL,
  win_rate       numeric(5, 2) NOT NULL,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_trait_stats_id_units_platform_patch UNIQUE (trait_id, num_units, platform, patch)
);

CREATE INDEX IF NOT EXISTS idx_trait_stats_platform_avp
  ON public.trait_stats (platform, avg_placement ASC);

-- 6. Logs de Sincronização
CREATE TABLE IF NOT EXISTS public.sync_logs (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  platform         text NOT NULL,
  matches_fetched  integer NOT NULL DEFAULT 0,
  status           text NOT NULL CHECK (status IN ('success', 'partial', 'error')),
  message          text,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sync_logs_created_at
  ON public.sync_logs (created_at DESC);

-- ============================================================================
-- Row Level Security (RLS)
-- Leitura pública via anon key; escrita exclusiva via service_role no servidor.
-- ============================================================================

ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comp_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.unit_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trait_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read comp_stats" ON public.comp_stats;
CREATE POLICY "Public read comp_stats"
  ON public.comp_stats FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read unit_stats" ON public.unit_stats;
CREATE POLICY "Public read unit_stats"
  ON public.unit_stats FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read item_stats" ON public.item_stats;
CREATE POLICY "Public read item_stats"
  ON public.item_stats FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read trait_stats" ON public.trait_stats;
CREATE POLICY "Public read trait_stats"
  ON public.trait_stats FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read sync_logs" ON public.sync_logs;
CREATE POLICY "Public read sync_logs"
  ON public.sync_logs FOR SELECT
  TO anon, authenticated
  USING (true);
