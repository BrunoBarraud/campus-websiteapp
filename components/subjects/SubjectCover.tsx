"use client";

import React, { useEffect, useState } from "react";
import { defaultCoverColor, normalizeCover } from "@/app/lib/subjects/cover";

/**
 * Dibuja la portada de una materia: foto encuadrada (posición + zoom) o un color liso.
 * La usan el encabezado de la materia, las tarjetas del inicio y el editor de portada,
 * así las tres se ven exactamente igual.
 */
export default function SubjectCover({
  imageUrl,
  cover,
  coverKey,
  variant = "hero",
  className = "",
  children,
}: {
  imageUrl?: string | null;
  cover?: unknown;
  /** Id (o nombre) de la materia: define el color por defecto */
  coverKey: string;
  variant?: "hero" | "card";
  className?: string;
  children?: React.ReactNode;
}) {
  const settings = normalizeCover(cover);
  const [failed, setFailed] = useState(false);

  // Si cambia la foto, volver a intentar cargarla
  useEffect(() => setFailed(false), [imageUrl]);

  // La imagen gris de relleno que se guardaba por defecto cuenta como "sin foto"
  const isPlaceholder = !!imageUrl && imageUrl.includes("/images/subjects/default");
  const hasImage = !!imageUrl && !isPlaceholder && !failed;
  const background = settings.color ?? defaultCoverColor(coverKey);

  return (
    <div className={`relative overflow-hidden ${className}`} style={{ backgroundColor: background }}>
      {hasImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl as string}
          alt=""
          draggable={false}
          onError={() => setFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover"
          style={{
            objectPosition: `${settings.x}% ${settings.y}%`,
            transform: `scale(${settings.zoom})`,
            transformOrigin: `${settings.x}% ${settings.y}%`,
          }}
        />
      ) : (
        // Sin foto: un brillo suave para que el color no quede plano
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_15%,rgba(255,255,255,0.18),transparent_45%)]" />
      )}

      {hasImage && settings.overlay && (
        <div
          className={`pointer-events-none absolute inset-0 ${
            variant === "hero"
              ? "bg-gradient-to-t from-black/70 via-black/25 to-transparent"
              : "bg-gradient-to-t from-black/40 to-transparent"
          }`}
        />
      )}

      {children ? <div className="relative h-full">{children}</div> : null}
    </div>
  );
}
