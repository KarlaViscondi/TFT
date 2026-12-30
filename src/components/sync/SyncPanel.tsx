"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Lock,
  LogOut,
  Play,
  RefreshCw,
  Server,
  ShieldAlert,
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
  const [authChecking, setAuthChecking] = useState(true);
  const [isProtected, setIsProtected] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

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
    let cancelled = false;
    fetch("/api/sync/auth")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json) {
          setIsProtected(Boolean(json.protected));
          setIsAuthenticated(Boolean(json.authenticated));
        }
      })
      .catch(() => null)
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });

    fetch("/api/sync-logs")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.logs) {
          setDbLogs(json.logs);
        }
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlocking(true);
    setUnlockError(null);
    try {
      const res = await fetch("/api/sync/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: passwordInput }),
      });
      const json = await res.json();
      if (!res.ok) {
        setUnlockError(json.error || "Senha incorreta.");
      } else {
        setIsAuthenticated(true);
        setPasswordInput("");
      }
    } catch {
      setUnlockError("Falha ao validar senha.");
    } finally {
      setUnlocking(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/sync/auth", { method: "DELETE" }).catch(() => null);
    setIsAuthenticated(false);
  };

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

  if (authChecking) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-white/[0.08] bg-[#131420] p-10 text-sm text-[#9CA3AF]">
        <RefreshCw className="mr-2 h-4 w-4 animate-spin text-[#8B5CF6]" />
        Verificando acesso ao painel Sync...
      </div>
    );
  }

  if (isProtected && !isAuthenticated) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[#8B5CF6]/35 bg-[#131420] p-6 shadow-xl shadow-black/40">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#8B5CF6]/15 text-[#C4B5FD]">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#F4F4F8]">
              Painel Sync Protegido
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Informe a senha de administrador para coletar ou reprocessar dados.
            </p>
          </div>
        </div>

        <form onSubmit={handleUnlock} className="space-y-3">
          <input
            type="password"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="ADMIN_SYNC_SECRET"
            autoFocus
            className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3.5 py-2.5 text-sm text-[#F4F4F8] placeholder-[#6B7280] focus:border-[#8B5CF6] focus:outline-none"
          />
          {unlockError && (
            <p className="text-xs font-medium text-rose-400">{unlockError}</p>
          )}
          <button
            type="submit"
            disabled={unlocking || !passwordInput.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#8B5CF6] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#A78BFA] disabled:opacity-50 transition-colors"
          >
            <Lock className="h-4 w-4" />
            {unlocking ? "Verificando..." : "Desbloquear Painel"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {!isProtected && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-950/20 px-4 py-3 text-xs text-amber-200/90">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>
            Modo local sem senha: <code className="font-mono text-amber-300">ADMIN_SYNC_SECRET</code> não está definido. Defina-o nas variáveis de ambiente antes de fazer deploy público.
          </span>
        </div>
      )}

      {isProtected && isAuthenticated && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131420] px-3 py-1.5 text-xs font-semibold text-[#9CA3AF] hover:border-white/20 hover:text-[#F4F4F8] transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair
          </button>
        </div>
      )}

      {authWarning && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/45 bg-rose-950/35 p-4 text-rose-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <div>
            <h3 className="text-sm font-bold text-rose-300">
              RIOT_API_KEY Expirada ou Inválida (401/403)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-rose-100/90">
              {authWarning}
            </p>
          </div>
        </div>
      )}

      {/* Controles */}
      <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
              Servidor
            </label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              disabled={syncing}
              className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-2 text-sm text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
            >
              {PLATFORMS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
              Partidas por lote
            </label>
            <select
              value={maxMatches}
              onChange={(e) => setMaxMatches(Number(e.target.value))}
              disabled={syncing}
              className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-2 text-sm text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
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
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#8B5CF6] px-4 py-2 text-sm font-bold text-white shadow-sm shadow-[#8B5CF6]/25 hover:bg-[#A78BFA] disabled:opacity-50 transition-colors"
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
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/[0.08] bg-[#0A0A10] px-4 py-2 text-sm font-semibold text-[#F4F4F8] hover:border-[#8B5CF6]/45 hover:bg-[#191B2B] disabled:opacity-50 transition-colors"
            >
              <Server className="h-4 w-4 text-[#A78BFA]" />
              Fila Principais (BR/NA/KR/EUW)
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
          <p className="text-xs text-[#9CA3AF]">
            Respeita rate limit (~1.2s/req), ignora partidas já salvas e filtra apenas ranqueadas (queue 1100).
          </p>

          <button
            type="button"
            disabled={syncing || aggregating}
            onClick={handleAggregateOnly}
            className="inline-flex items-center gap-2 rounded-lg border border-[#8B5CF6]/45 bg-[#8B5CF6]/15 px-3 py-1.5 text-xs font-semibold text-[#C4B5FD] hover:bg-[#8B5CF6]/25 disabled:opacity-50 transition-colors"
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
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#0A0A10]">
              <div
                className="h-full bg-gradient-to-r from-[#8B5CF6] to-[#C4B5FD] transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Console em tempo real */}
        {liveLogs.length > 0 && (
          <div className="mt-4 max-h-48 overflow-y-auto rounded-lg border border-white/[0.08] bg-[#0A0A10] p-3 font-mono text-xs text-[#D1D5DB] space-y-1">
            {liveLogs.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        )}
      </div>

      {/* Histórico sync_logs */}
      <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[#A78BFA]" />
            <h2 className="text-sm font-bold text-[#F4F4F8]">
              Histórico de Sincronização (sync_logs)
            </h2>
          </div>
          <button
            type="button"
            onClick={loadDbLogs}
            className="text-xs text-[#9CA3AF] hover:text-[#F4F4F8]"
          >
            Atualizar
          </button>
        </div>

        {dbLogs.length === 0 ? (
          <p className="text-xs text-[#6B7280]">
            Nenhum log registrado ainda no Supabase.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.08] text-[#9CA3AF] uppercase">
                <tr>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Servidor</th>
                  <th className="py-2 pr-4">Partidas</th>
                  <th className="py-2 pr-4">Mensagem</th>
                  <th className="py-2">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {dbLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-4">
                      {log.status === "success" ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Sucesso
                        </span>
                      ) : log.status === "partial" ? (
                        <span className="font-semibold text-amber-400">
                          Parcial
                        </span>
                      ) : (
                        <span className="font-semibold text-rose-400">
                          Erro
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 uppercase font-semibold text-[#F4F4F8]">
                      {log.platform}
                    </td>
                    <td className="py-2.5 pr-4 text-[#9CA3AF]">
                      {log.matches_fetched}
                    </td>
                    <td className="py-2.5 pr-4 text-[#9CA3AF] max-w-md truncate">
                      {log.message || "—"}
                    </td>
                    <td className="py-2.5 text-[#6B7280] whitespace-nowrap">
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
