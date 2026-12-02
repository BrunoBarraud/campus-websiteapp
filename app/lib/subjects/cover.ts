// Configuración visual de la portada de una materia.
// Se guarda en la columna jsonb `subjects.cover_settings`.

export type CoverSettings = {
  /** Posición del encuadre de la foto, en % (0 = izquierda/arriba, 100 = derecha/abajo) */
  x: number;
  y: number;
  /** Zoom de la foto (1 = tamaño justo para cubrir la portada) */
  zoom: number;
  /** Oscurecer la foto para que el título se lea mejor */
  overlay: boolean;
  /** Color de fondo cuando no hay foto (hex) */
  color: string | null;
};

// Colores oscuros para que el texto blanco siempre se lea
export const COVER_COLORS = [
  { name: "Bordó", value: "#4c0519" },
  { name: "Rojo", value: "#9f1239" },
  { name: "Naranja", value: "#c2410c" },
  { name: "Ámbar", value: "#b45309" },
  { name: "Verde", value: "#15803d" },
  { name: "Turquesa", value: "#0f766e" },
  { name: "Azul", value: "#1d4ed8" },
  { name: "Índigo", value: "#4338ca" },
  { name: "Violeta", value: "#7e22ce" },
  { name: "Gris", value: "#334155" },
] as const;

export const DEFAULT_COVER: CoverSettings = { x: 50, y: 50, zoom: 1, overlay: true, color: null };

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Convierte lo que venga de la base (o del cliente) en una configuración válida */
export function normalizeCover(raw: unknown): CoverSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
  const color =
    typeof r.color === "string" && /^#[0-9a-fA-F]{6}$/.test(r.color) ? r.color.toLowerCase() : null;

  return {
    x: clamp(num(r.x, 50), 0, 100),
    y: clamp(num(r.y, 50), 0, 100),
    zoom: clamp(num(r.zoom, 1), 1, 3),
    overlay: typeof r.overlay === "boolean" ? r.overlay : true,
    color,
  };
}

/** Color por defecto estable para cada materia (mismo id → mismo color) */
export function defaultCoverColor(key?: string | null): string {
  const text = String(key ?? "");
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) % 2147483647;
  return COVER_COLORS[Math.abs(hash) % COVER_COLORS.length].value;
}
