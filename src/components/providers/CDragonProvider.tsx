"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { isValidPlatform } from "@/lib/riot/regions";
import type { CDragonSetData, UnitStatsRow } from "@/types/tft";

interface CDragonContextValue {
  data: CDragonSetData | null;
  unitBestItems: Record<string, string[]>;
  selectedPlatform: string;
  setSelectedPlatform: (platform: string) => void;
  selectedPatch: string;
  setSelectedPatch: (patch: string) => void;
  availablePatches: string[];
  setAvailablePatches: (patches: string[]) => void;
  loading: boolean;
  error: string | null;
  reload: (force?: boolean) => Promise<void>;
}

const CDragonContext = createContext<CDragonContextValue>({
  data: null,
  unitBestItems: {},
  selectedPlatform: "global",
  setSelectedPlatform: () => {},
  selectedPatch: "all",
  setSelectedPatch: () => {},
  availablePatches: [],
  setAvailablePatches: () => {},
  loading: true,
  error: null,
  reload: async () => {},
});

export function CDragonProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<CDragonSetData | null>(null);
  const [unitBestItems, setUnitBestItems] = useState<Record<string, string[]>>(
    {}
  );
  const [selectedPlatform, setSelectedPlatformState] = useState("global");
  const setSelectedPlatform = useCallback((platform: string) => {
    const norm = platform.toLowerCase();
    setSelectedPlatformState(
      norm === "global" || isValidPlatform(norm) ? norm : "global"
    );
  }, []);
  const [selectedPatch, setSelectedPatch] = useState("all");
  const [availablePatches, setAvailablePatches] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (force = false) => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(force ? "/api/cdragon?refresh=1" : "/api/cdragon");
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const json = (await res.json()) as CDragonSetData;
      setData(json);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao carregar dados do Set."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/cdragon")
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || `HTTP ${res.status}`);
        }
        return (await res.json()) as CDragonSetData;
      })
      .then((json) => {
        if (!cancelled) {
          setData(json);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Erro ao carregar dados do Set."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    // Carrega best_items globais de unit_stats para enriquecer o ChampionTooltip
    fetch("/api/champions?platform=global&sort=games")
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          json: {
            units?: UnitStatsRow[];
            availablePatches?: string[];
          } | null
        ) => {
          if (cancelled || !json) return;
          if (Array.isArray(json.availablePatches)) {
            setAvailablePatches(json.availablePatches);
          }
          if (!json.units) return;
          const map: Record<string, string[]> = {};
          for (const u of json.units) {
            if (
              u.unit_id &&
              Array.isArray(u.best_items) &&
              u.best_items.length > 0
            ) {
              map[u.unit_id] = u.best_items;
            }
          }
          setUnitBestItems(map);
        }
      )
      .catch(() => null);

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <CDragonContext.Provider
      value={{
        data,
        unitBestItems,
        selectedPlatform,
        setSelectedPlatform,
        selectedPatch,
        setSelectedPatch,
        availablePatches,
        setAvailablePatches,
        loading,
        error,
        reload: load,
      }}
    >
      {children}
    </CDragonContext.Provider>
  );
}

export function useCDragon() {
  return useContext(CDragonContext);
}
