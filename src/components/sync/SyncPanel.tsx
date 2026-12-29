"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Play,
  RefreshCw,
  Server,
} from "lucide-react";
import { MAIN_QUEUE_PLATFORMS, PLATFORMS } from "@/lib/riot/regions";
import type { SyncLogRow } from "@/types/tft";

export function SyncPanel() {
  const [platform, setPlatform] = useState("br1");
  const [maxMatches, setMaxMatches] = useState(20);
  const [syncing, setSyncing] = useState(false);
  const [aggregating, setAggregating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [liveLogs, setLiveLogs] = useState<string[]>([]);
  const [authWarning, setAuthWarning] = useState<string | null>(null);
  const [dbLogs, setDbLogs] = useState<SyncLogRow[]>([]);

  const loadDbLogs = useCallback(async () => {
    try {
      const res = await fetch("/api/sync-logs");
      if (res.ok) {
        const json = await res.json();
        setDbLogs(json.logs ?? []);
      }
    } catch {
      // Silencioso se Supabase ainda não estiver configurado
    }
  }, []);

  useEffect(() => {
    void loadDbLogs();
  }, [loadDbLogs]);

  const appendLog = (msg: string) => {
    const time = new Date().toLocaleTimeString("pt-BR");
    setLiveLogs((prev) => [`[${time}] ${msg}`, ...prev]);
  };

  const runSyncForPlatforms = async (targets: string[]) => {
    setSyncing(true);
    setAuthWarning(null);
    setProgress(5);
    setLiveLogs([]);

    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      appendLog(
        `Iniciando coleta de até ${maxMatches} partidas ranqueadas em ${target.toUpperCase()}...`
      );
      setProgress(Math.round(((i + 0.3) / targets.length) * 100));

      try {
        const res = await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ platform: target, maxMatches }),
        });

        const json = await res.json();

        if (!res.ok) {
          if (res.status === 401 || res.status === 403 || json.isAuthError) {
            setAuthWarning(
              json.error ||
                "Chave da Riot API expirada (401/403). Renove sua RIOT_API_KEY de 24h no portal da Riot e atualize o .env.local."
            );
          }
          appendLog(`Erro em ${target.toUpperCase()}: ${json.error}`);
          break;
        }

        appendLog(json.message || `Coleta em ${target.toUpperCase()} finalizada.`);
        setProgress(Math.round(((i + 1) / targets.length) * 100));
      } catch (err) {
        appendLog(
          `Falha de rede em ${target.toUpperCase()}: ${
            err instanceof Error ? err.message : "Erro desconhecido"
          }`
        );
        break;
      }
    }

    setSyncing(false);
    await loadDbLogs();
  };

  const handleAggregateOnly = async () => {
    setAggregating(true);
    appendLog("Reprocessando motor de agregação (comp_stats, unit_stats, item_stats)...");
    try {
      const res = await fetch("/api/aggregate", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      appendLog(
        `Agregação concluída: Set ${json.setNumber} • ${json.matchesProcessed} partidas • ${json.compsCount} comps geradas.`
      );
    } catch (err) {
      appendLog(
        `Erro na agregação: ${
          err instanceof Error ? err.message : "Erro desconhecido"
        }`
      );
    } finally {
      setAggregating(false);
    }
  };

  return (
    <div className="space-y-5">
      {authWarning && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/50 bg-amber-950/40 p-4 text-amber-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div>
            <h3 className="text-sm font-bold text-amber-300">
              RIOT_API_KEY Expirada ou Inválida (401/403)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-amber-100/90">
              {authWarning}
            </p>
          </div>
        </div>
      )}

      {/* Controles */}
      <div className="rounded-xl border border-slate-800 bg-[#111520] p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Servidor
            </label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              disabled={syncing}
              className="w-full rounded-lg border border-slate-700 bg-[#090B10] px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              {PLATFORMS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Partidas por lote
            </label>
            <select
              value={maxMatches}
              onChange={(e) => setMaxMatches(Number(e.target.value))}
              disabled={syncing}
              className="w-full rounded-lg border border-slate-700 bg-[#090B10] px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              <option value={10}>10 partidas (Rápido)</option>
              <option value={20}>20 partidas (Padrão)</option>
              <option value={30}>30 partidas (Lote maior)</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              disabled={syncing || aggregating}
              onClick={() => runSyncForPlatforms([platform])}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              <Play className="h-4 w-4" />
              {syncing ? "Sincronizando..." : `Sincronizar ${platform.toUpperCase()}`}
            </button>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              disabled={syncing || aggregating}
              onClick={() => runSyncForPlatforms([...MAIN_QUEUE_PLATFORMS])}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-50 transition-colors"
            >
              <Server className="h-4 w-4 text-sky-400" />
              Fila Principais (BR/NA/KR/EUW)
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <p className="text-xs text-slate-400">
            Respeita rate limit (~1.2s/req), ignora partidas já salvas e filtra apenas ranqueadas (queue 1100).
          </p>

          <button
            type="button"
            disabled={syncing || aggregating}
            onClick={handleAggregateOnly}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 transition-colors"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${aggregating ? "animate-spin" : ""}`}
            />
            Reprocessar Agregador
          </button>
        </div>

        {/* Barra de progresso */}
        {(syncing || progress > 0) && (
          <div className="mt-4">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Console em tempo real */}
        {liveLogs.length > 0 && (
          <div className="mt-4 max-h-48 overflow-y-auto rounded-lg border border-slate-800 bg-[#090B10] p-3 font-mono text-xs text-slate-300 space-y-1">
            {liveLogs.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        )}
      </div>

      {/* Histórico sync_logs */}
      <div className="rounded-xl border border-slate-800 bg-[#111520] p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold text-slate-100">
              Histórico de Sincronização (sync_logs)
            </h2>
          </div>
          <button
            type="button"
            onClick={loadDbLogs}
            className="text-xs text-slate-400 hover:text-slate-200"
          >
            Atualizar
          </button>
        </div>

        {dbLogs.length === 0 ? (
          <p className="text-xs text-slate-500">
            Nenhum log registrado ainda no Supabase.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400 uppercase">
                <tr>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Servidor</th>
                  <th className="py-2 pr-4">Partidas</th>
                  <th className="py-2 pr-4">Mensagem</th>
                  <th className="py-2">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {dbLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-4">
                      {log.status === "success" ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Sucesso
                        </span>
                      ) : log.status === "partial" ? (
                        <span className="text-amber-400 font-semibold">
                          Parcial
                        </span>
                      ) : (
                        <span className="text-rose-400 font-semibold">
                          Erro
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 uppercase font-semibold text-slate-200">
                      {log.platform}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-300">
                      {log.matches_fetched}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-400 max-w-md truncate">
                      {log.message || "—"}
                    </td>
                    <td className="py-2.5 text-slate-500 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString("pt-BR")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
