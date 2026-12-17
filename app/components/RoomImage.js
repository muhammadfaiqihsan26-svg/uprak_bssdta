"use client";

import Image from "next/image";
import { useState } from "react";

export default function RoomImage({ src, alt, fill = true, className = "" }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const imageSrc =
    src?.startsWith("/uploads/") && process.env.NEXT_PUBLIC_BACKEND_URL
      ? `${process.env.NEXT_PUBLIC_BACKEND_URL.replace(/\/+$/, "")}${src}`
      : src;

  if (!imageSrc || failedSrc === imageSrc) {
    return (
      <div className={`roomPlaceholder ${className}`}>
        Foto kamar tidak tersedia
      </div>
    );
  }

  return (
    <Image
      src={imageSrc}
      alt={alt}
      fill={fill}
      sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 33vw"
      className={className}
      unoptimized
      onError={() => setFailedSrc(imageSrc)}
    />
  );
}
