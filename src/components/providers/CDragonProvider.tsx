"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { CDragonSetData } from "@/types/tft";

interface CDragonContextValue {
  data: CDragonSetData | null;
  loading: boolean;
  error: string | null;
  reload: (force?: boolean) => Promise<void>;
}

const CDragonContext = createContext<CDragonContextValue>({
  data: null,
  loading: true,
  error: null,
  reload: async () => {},
});

export function CDragonProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<CDragonSetData | null>(null);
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
    void load(false);
  }, [load]);

  return (
    <CDragonContext.Provider value={{ data, loading, error, reload: load }}>
      {children}
    </CDragonContext.Provider>
  );
}

export function useCDragon() {
  return useContext(CDragonContext);
}
