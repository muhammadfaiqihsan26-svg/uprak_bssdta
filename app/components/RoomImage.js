"use client";

import Image from "next/image";
import { useState } from "react";

export default function RoomImage({ src, alt, fill = true, className = "" }) {
  const [failedSrc, setFailedSrc] = useState(null);

  if (!src || failedSrc === src) {
    return (
      <div className={`roomPlaceholder ${className}`}>
        Foto kamar tidak tersedia
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill={fill}
      sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 33vw"
      className={className}
      unoptimized
      onError={() => setFailedSrc(src)}
    />
  );
}
