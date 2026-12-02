"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Check, Crosshair, ImagePlus, Link2, Move, Palette, Trash2, X } from "lucide-react";
import SubjectCover from "@/components/subjects/SubjectCover";
import {
  COVER_COLORS,
  CoverSettings,
  defaultCoverColor,
  normalizeCover,
} from "@/app/lib/subjects/cover";

interface Props {
  subjectId: string;
  currentImage: string;
  /** subjects.cover_settings tal como viene de la API */
  currentCover?: unknown;
  /** Nombre de la materia, para mostrarlo en la vista previa */
  subjectName?: string;
  canEdit: boolean;
  /** "overlay": botón claro para poner sobre la portada. "icon": botón chico para tablas. */
  trigger?: "overlay" | "icon";
  onUpdated?: (newUrl: string, cover: CoverSettings) => void;
}

type Mode = "photo" | "color";

export default function SubjectImageEditor({
  subjectId,
  currentImage,
  currentCover,
  subjectName,
  canEdit,
  trigger = "overlay",
  onUpdated,
}: Props) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("photo");
  const [imageUrl, setImageUrl] = useState<string>("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [linkDraft, setLinkDraft] = useState("");
  const [cover, setCover] = useState<CoverSettings>(normalizeCover(null));
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragStart = useRef<{ px: number; py: number; x: number; y: number; w: number; h: number } | null>(null);

  // Vista previa local del archivo elegido (todavía no subido)
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingFile) {
      setLocalPreview(null);
      return;
    }
    const url = URL.createObjectURL(pendingFile);
    setLocalPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingFile]);

  // Cerrar con Escape y bloquear el scroll de fondo
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && setOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, saving]);

  if (!canEdit) return null;

  const previewImage = localPreview || imageUrl;
  const hasPhoto = mode === "photo" && !!previewImage;

  const openEditor = () => {
    const initial = normalizeCover(currentCover);
    setCover(initial);
    const realImage = currentImage && !currentImage.includes("/images/subjects/default") ? currentImage : "";
    setImageUrl(realImage);
    setMode(realImage ? "photo" : "color");
    setPendingFile(null);
    setLinkDraft("");
    setError(null);
    setOpen(true);
  };

  const update = (patch: Partial<CoverSettings>) => setCover((prev) => ({ ...prev, ...patch }));

  // ---- Arrastrar para encuadrar ----
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!hasPhoto) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStart.current = { px: e.clientX, py: e.clientY, x: cover.x, y: cover.y, w: rect.width, h: rect.height };
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    if (!start) return;
    // Mover el mouse a la derecha "arrastra" la foto a la derecha → se ve más de la izquierda
    const dx = ((e.clientX - start.px) / start.w) * 100 * 1.5;
    const dy = ((e.clientY - start.py) / start.h) * 100 * 1.5;
    update({
      x: Math.min(100, Math.max(0, start.x - dx)),
      y: Math.min(100, Math.max(0, start.y - dy)),
    });
  };

  const endDrag = () => {
    dragStart.current = null;
    setDragging(false);
  };

  // ---- Elegir foto ----
  const pickFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("El archivo tiene que ser una imagen (JPG, PNG, WEBP…).");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("La imagen pesa más de 10 MB.");
      return;
    }
    setError(null);
    setPendingFile(file);
    setImageUrl("");
    setMode("photo");
    update({ x: 50, y: 50, zoom: 1 });
  };

  const applyLink = () => {
    const url = linkDraft.trim();
    if (!/^https?:\/\//i.test(url)) {
      setError("Pegá un link que empiece con http:// o https://");
      return;
    }
    setError(null);
    setPendingFile(null);
    setImageUrl(url);
    setMode("photo");
    setLinkDraft("");
    update({ x: 50, y: 50, zoom: 1 });
  };

  const removePhoto = () => {
    setPendingFile(null);
    setImageUrl("");
    setMode("color");
  };

  // ---- Guardar ----
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      let finalUrl = mode === "photo" ? imageUrl : "";

      if (mode === "photo" && pendingFile) {
        const fd = new FormData();
        fd.append("file", pendingFile);
        fd.append("type", "subject_image");
        fd.append("subjectId", subjectId);
        const uploadRes = await fetch("/api/upload", { method: "POST", body: fd, credentials: "include" });
        const uploadJson = await uploadRes.json();
        if (!uploadRes.ok || !uploadJson?.url) throw new Error(uploadJson?.error || "No se pudo subir la foto");
        finalUrl = uploadJson.url;
      }

      if (mode === "photo" && !finalUrl) throw new Error("Elegí una foto o pasá a la pestaña Color.");

      const res = await fetch(`/api/subjects/${subjectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ image_url: finalUrl || null, cover_settings: cover }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "No se pudo guardar la portada");

      onUpdated?.(finalUrl, cover);
      setOpen(false);
    } catch (err: any) {
      setError(err?.message || "No se pudo guardar la portada");
    } finally {
      setSaving(false);
    }
  };

  const selectedColor = cover.color ?? defaultCoverColor(subjectId);

  const modal = (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !saving && setOpen(false)}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex max-h-[95dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Encabezado */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-lg font-semibold text-slate-900">Portada de la materia</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            disabled={saving}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-5">
          {/* Vista previa en vivo */}
          <div className="overflow-hidden rounded-xl ring-1 ring-slate-200">
            <SubjectCover
              imageUrl={hasPhoto ? previewImage : null}
              cover={mode === "color" ? { ...cover, color: selectedColor } : cover}
              coverKey={subjectId}
            >
              <div
                className={`relative flex h-44 flex-col justify-end p-5 sm:h-52 ${
                  hasPhoto ? (dragging ? "cursor-grabbing" : "cursor-grab") : ""
                } touch-none select-none`}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
              >
                {hasPhoto && !dragging && (
                  <span className="absolute left-1/2 top-3 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white">
                    <Move className="h-3.5 w-3.5" /> Arrastrá para acomodar la foto
                  </span>
                )}
                <p className="text-2xl font-bold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.55)]">
                  {subjectName || "Nombre de la materia"}
                </p>
              </div>
            </SubjectCover>
          </div>

          {/* Foto / Color */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            {([
              { id: "photo", label: "Foto", icon: Camera },
              { id: "color", label: "Color", icon: Palette },
            ] as const).map((tab) => {
              const Icon = tab.icon;
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
                  className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${
                    active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Icon className="h-4 w-4" /> {tab.label}
                </button>
              );
            })}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              pickFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          {mode === "photo" && !previewImage && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  pickFile(e.dataTransfer.files?.[0]);
                }}
                className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 px-4 py-8 text-slate-500 transition hover:border-yellow-400 hover:bg-yellow-50/50"
              >
                <ImagePlus className="h-8 w-8 text-yellow-700" />
                <span className="font-semibold text-slate-700">Elegí una foto o soltala acá</span>
                <span className="text-xs">JPG, PNG o WEBP · hasta 10 MB</span>
              </button>

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={linkDraft}
                    onChange={(e) => setLinkDraft(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && applyLink()}
                    placeholder="…o pegá el link de una imagen"
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-yellow-400 focus:ring-4 focus:ring-yellow-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={applyLink}
                  disabled={!linkDraft.trim()}
                  className="rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Usar
                </button>
              </div>
            </div>
          )}

          {mode === "photo" && previewImage && (
            <div className="space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <label htmlFor="cover-zoom" className="font-medium text-slate-700">
                    Zoom
                  </label>
                  <span className="tabular-nums text-slate-500">{Math.round(cover.zoom * 100)}%</span>
                </div>
                <input
                  id="cover-zoom"
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={cover.zoom}
                  onChange={(e) => update({ zoom: Number(e.target.value) })}
                  className="w-full accent-yellow-600"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3">
                <span>
                  <span className="block text-sm font-medium text-slate-700">Oscurecer la foto</span>
                  <span className="block text-xs text-slate-500">Ayuda a que el título se lea sobre fotos claras</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={cover.overlay}
                  onClick={() => update({ overlay: !cover.overlay })}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                    cover.overlay ? "bg-yellow-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      cover.overlay ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <ImagePlus className="h-4 w-4" /> Cambiar foto
                </button>
                <button
                  type="button"
                  onClick={() => update({ x: 50, y: 50, zoom: 1 })}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Crosshair className="h-4 w-4" /> Centrar
                </button>
                <button
                  type="button"
                  onClick={removePhoto}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" /> Quitar foto
                </button>
              </div>
            </div>
          )}

          {mode === "color" && (
            <div className="space-y-3">
              <div className="grid grid-cols-5 gap-3">
                {COVER_COLORS.map((c) => {
                  const active = selectedColor === c.value;
                  return (
                    <button
                      key={c.value}
                      type="button"
                      title={c.name}
                      aria-label={c.name}
                      aria-pressed={active}
                      onClick={() => update({ color: c.value })}
                      className={`flex h-12 items-center justify-center rounded-xl transition ${
                        active ? "ring-2 ring-slate-900 ring-offset-2" : "hover:scale-105"
                      }`}
                      style={{ backgroundColor: c.value }}
                    >
                      {active && <Check className="h-5 w-5 text-white" />}
                    </button>
                  );
                })}
              </div>
              {previewImage && (
                <p className="text-xs text-slate-500">Si guardás con un color, la foto actual se quita de la portada.</p>
              )}
            </div>
          )}

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
          )}
        </div>

        {/* Pie */}
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={() => setOpen(false)}
            disabled={saving}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || (mode === "photo" && !previewImage)}
            className="rounded-xl bg-yellow-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-yellow-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Guardando…" : "Guardar portada"}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        aria-label="Editar portada"
        title="Editar portada"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          openEditor();
        }}
        className={
          trigger === "icon"
            ? "rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            : "inline-flex items-center gap-2 rounded-xl bg-white/95 px-3 py-2 text-sm font-semibold text-slate-800 shadow-md ring-1 ring-black/5 transition hover:bg-white"
        }
      >
        <Camera className="h-4 w-4" />
        {trigger === "overlay" && <span className="hidden sm:inline">Editar portada</span>}
      </button>

      {open && typeof document !== "undefined" ? createPortal(modal, document.body) : null}
    </>
  );
}
