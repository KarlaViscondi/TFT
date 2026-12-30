import React, { Suspense } from "react";
import { ChampionDetailView } from "@/components/champions/ChampionDetailView";

async function ChampionDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ChampionDetailView championId={decodeURIComponent(id)} />;
}

export default function ChampionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-44 animate-pulse rounded-2xl border border-white/[0.08] bg-[#131420]" />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-64 animate-pulse rounded-xl border border-white/[0.08] bg-[#131420]"
              />
            ))}
          </div>
        </div>
      }
    >
      <ChampionDetailLoader params={params} />
    </Suspense>
  );
}
