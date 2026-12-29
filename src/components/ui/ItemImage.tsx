"use client";

import React, { useState } from "react";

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
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    const label = alt.replace(/[^A-Za-zÀ-ÿ0-9]/g, "").slice(0, 2).toUpperCase() || "?";
    return (
      <span
        style={{ width: size, height: size }}
        className={`inline-flex shrink-0 items-center justify-center rounded border border-white/[0.12] bg-[#191B2B] text-[9px] font-bold text-[#9CA3AF] ${className}`}
      >
        {label}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      onError={() => {
        console.warn("Ícone quebrado:", itemId, src);
        setFailed(true);
      }}
      className={`shrink-0 rounded border border-white/[0.14] bg-[#0A0A10] object-cover ${className}`}
    />
  );
}
