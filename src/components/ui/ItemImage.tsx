"use client";

import React, { useState } from "react";
import { Shield } from "lucide-react";

interface ItemImageProps {
  itemId: string;
  src?: string | null;
  alt: string;
  size: number;
  className?: string;
}

export function ItemImage({
  itemId,
  src,
  alt,
  size,
  className = "",
}: ItemImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = !src || failedSrc === src;

  if (failed) {
    const isEmblem = /emblem|crest|crown/i.test(itemId) || /emblema/i.test(alt);
    const label =
      alt
        .replace(/[^A-Za-zÀ-ÿ0-9]/g, "")
        .slice(0, 2)
        .toUpperCase() || "?";
    return (
      <span
        style={{ width: size, height: size }}
        title={alt}
        className={`inline-flex shrink-0 items-center justify-center rounded border border-[#8B5CF6]/35 bg-[#191B2B] text-[9px] font-bold text-[#C4B5FD] ${className}`}
      >
        {isEmblem ? (
          <Shield className="h-3/5 w-3/5 text-[#A78BFA]" />
        ) : (
          label
        )}
      </span>
    );
  }

  return (
    <img
      key={src}
      src={src}
      alt={alt}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      onError={() => {
        console.warn("Ícone quebrado:", itemId, src);
        setFailedSrc(src);
      }}
      className={`shrink-0 rounded border border-white/[0.14] bg-[#0A0A10] object-cover ${className}`}
    />
  );
}
