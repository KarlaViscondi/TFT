import React from "react";
import { SyncPanel } from "@/components/sync/SyncPanel";

export default function SyncPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-50">
          Painel de Sincronização (Riot API)
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Colete partidas ranqueadas de jogadores Challenger/GM/Master por região e reprocessse as estatísticas.
        </p>
      </div>

      <SyncPanel />
    </div>
  );
}
