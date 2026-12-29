import React from "react";
import { CompsView } from "@/components/comps/CompsView";

export default function HomePage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-50">
          Tier List de Composições
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Composições ranqueadas automaticamente por AVP e taxa de vitória em partidas Challenger/GM/Master.
        </p>
      </div>

      <CompsView />
    </div>
  );
}
