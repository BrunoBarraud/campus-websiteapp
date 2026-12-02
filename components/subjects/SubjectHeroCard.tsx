"use client";

import React from "react";
import { CalendarClock } from "lucide-react";
import SubjectCover from "./SubjectCover";

// "BARRAUD, MACARENA" -> "Macarena Barraud"
function formatPersonName(raw: string) {
  const [last, first] = raw.includes(",") ? raw.split(",").map((s) => s.trim()) : ["", raw.trim()];
  const full = [first, last].filter(Boolean).join(" ");
  return full
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export default function SubjectHeroCard({
  title,
  teacher,
  courseLabel,
  imageUrl,
  cover,
  coverKey,
  progress,
  nextDueLabel,
  rightSlot,
}: {
  title: string;
  teacher?: string | null;
  /** Ej: "3° A" */
  courseLabel?: string | null;
  imageUrl?: string | null;
  /** Configuración guardada en subjects.cover_settings */
  cover?: unknown;
  /** Id de la materia (define el color por defecto si no hay foto) */
  coverKey?: string;
  /** Solo para alumnos. Si no se pasa, no se muestra la barra. */
  progress?: number | null;
  nextDueLabel?: string | null;
  rightSlot?: React.ReactNode;
}) {
  const progressValue =
    typeof progress === "number" && !Number.isNaN(progress)
      ? Math.max(0, Math.min(100, progress))
      : null;
  const showProgress = progress !== undefined;
  const showNextDue = nextDueLabel !== undefined;

  return (
    <div className="mx-auto mb-6 w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Portada */}
      <SubjectCover imageUrl={imageUrl} cover={cover} coverKey={coverKey || title}>
        <div className="flex min-h-[170px] flex-col justify-between gap-6 p-5 sm:min-h-[200px] sm:p-7">
          <div className="flex items-start justify-between gap-3">
            {courseLabel ? (
              <span className="rounded-full bg-amber-300 px-3 py-1 text-xs font-bold text-[#4c0519] shadow-sm">
                {courseLabel}
              </span>
            ) : (
              <span />
            )}
            {rightSlot ? <div className="flex flex-wrap justify-end gap-2">{rightSlot}</div> : null}
          </div>

          <div className="min-w-0 [text-shadow:0_1px_3px_rgba(0,0,0,0.55)]">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{title}</h1>
            {teacher ? (
              <p className="mt-1 text-sm font-medium text-white/90">Prof. {formatPersonName(teacher)}</p>
            ) : null}
          </div>
        </div>
      </SubjectCover>

      {/* Franja inferior: progreso (alumno) y próximo vencimiento */}
      {(showProgress || showNextDue) && (
        <div className="flex flex-col divide-y divide-slate-100 sm:flex-row sm:divide-x sm:divide-y-0">
          {showProgress && (
            <div className="flex-1 px-5 py-4">
              <div className="mb-2 flex items-baseline justify-between text-sm">
                <span className="font-semibold text-slate-700">Tu progreso</span>
                <span className="font-semibold text-yellow-700">
                  {progressValue === null ? "Sin tareas todavía" : `${progressValue}% entregado`}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-yellow-500 transition-all duration-700 ease-out"
                  style={{ width: `${progressValue ?? 0}%` }}
                />
              </div>
            </div>
          )}

          {showNextDue && (
            <div className="flex flex-1 items-center gap-3 px-5 py-4">
              <CalendarClock className="h-5 w-5 shrink-0 text-yellow-700" />
              <div className="min-w-0 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Próximo vencimiento</p>
                <p className="truncate font-medium text-slate-800">{nextDueLabel || "—"}</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
