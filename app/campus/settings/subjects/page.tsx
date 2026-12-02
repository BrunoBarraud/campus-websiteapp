"use client";

// Forzar rendering dinámico para evitar errores de SSR
export const dynamic = "force-dynamic";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Eye, Pencil, Plus, Search, Trash2, UserX, X } from "lucide-react";
import SubjectImageEditor from "@/components/dashboard/SubjectImageEditor";
import SubjectCover from "@/components/subjects/SubjectCover";
import { User, Subject } from "@/app/lib/types";
import { yearHasDivisions } from "@/app/lib/utils/divisions";

const YEARS = [1, 2, 3, 4, 5, 6];

type FormState = {
  name: string;
  code: string;
  description: string;
  year: number;
  division: string;
  teacher_id: string;
};

const EMPTY_FORM: FormState = { name: "", code: "", description: "", year: 1, division: "A", teacher_id: "" };

const courseLabel = (s: Pick<Subject, "year" | "division">) => `${s.year}°${s.division ? ` ${s.division}` : ""}`;

/* ------------------------------------------------------------------ */
/* Formulario de alta / edición                                        */
/* ------------------------------------------------------------------ */

function SubjectFormModal({
  subject,
  teachers,
  saving,
  error,
  onClose,
  onSave,
}: {
  subject: Subject | null;
  teachers: User[];
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (data: FormState) => void;
}) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);

  useEffect(() => {
    setForm(
      subject
        ? {
            name: subject.name || "",
            code: subject.code || "",
            description: subject.description || "",
            year: subject.year || 1,
            division: yearHasDivisions(subject.year || 1) ? subject.division || "A" : "",
            teacher_id: subject.teacher_id || "",
          }
        : EMPTY_FORM
    );
  }, [subject]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const set = (patch: Partial<FormState>) => setForm((prev) => ({ ...prev, ...patch }));
  const canSave = form.name.trim() && form.code.trim() && !saving;

  const input =
    "w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-yellow-400 focus:ring-4 focus:ring-yellow-100";
  const label = "mb-1.5 block text-sm font-medium text-slate-700";

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/60 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <form
        className="flex max-h-[95dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) onSave(form);
        }}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-lg font-semibold text-slate-900">{subject ? "Editar materia" : "Nueva materia"}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-5">
          <div>
            <label htmlFor="subject-name" className={label}>
              Nombre *
            </label>
            <input
              id="subject-name"
              className={input}
              value={form.name}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="Ej: Biología"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="subject-code" className={label}>
                Código *
              </label>
              <input
                id="subject-code"
                className={`${input} uppercase`}
                value={form.code}
                onChange={(e) => set({ code: e.target.value.toUpperCase() })}
                placeholder="Ej: BIO1A"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="subject-year" className={label}>
                  Año
                </label>
                <select
                  id="subject-year"
                  className={input}
                  value={form.year}
                  onChange={(e) => {
                    const year = Number(e.target.value);
                    set({ year, division: yearHasDivisions(year) ? form.division || "A" : "" });
                  }}
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}°
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="subject-division" className={label}>
                  División
                </label>
                <select
                  id="subject-division"
                  className={`${input} disabled:bg-slate-50 disabled:text-slate-400`}
                  value={form.division}
                  disabled={!yearHasDivisions(form.year)}
                  onChange={(e) => set({ division: e.target.value })}
                >
                  {yearHasDivisions(form.year) ? (
                    <>
                      <option value="A">A</option>
                      <option value="B">B</option>
                    </>
                  ) : (
                    <option value="">—</option>
                  )}
                </select>
              </div>
            </div>
          </div>
          {!yearHasDivisions(form.year) && (
            <p className="-mt-2 text-xs text-slate-500">5° y 6° año no tienen división.</p>
          )}

          <div>
            <label htmlFor="subject-teacher" className={label}>
              Profesor
            </label>
            <select
              id="subject-teacher"
              className={input}
              value={form.teacher_id}
              onChange={(e) => set({ teacher_id: e.target.value })}
            >
              <option value="">Sin asignar</option>
              {[...teachers]
                .sort((a, b) => (a.name || "").localeCompare(b.name || "", "es"))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label htmlFor="subject-description" className={label}>
              Descripción
            </label>
            <textarea
              id="subject-description"
              className={`${input} min-h-[80px] resize-y`}
              value={form.description}
              onChange={(e) => set({ description: e.target.value })}
              placeholder="Opcional"
            />
          </div>

          {!subject && (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
              Al crearla se inscribe automáticamente a los alumnos de ese año y división. La portada se
              elige después, desde la tabla o desde la página de la materia.
            </p>
          )}

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!canSave}
            className="rounded-xl bg-yellow-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-yellow-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Guardando…" : subject ? "Guardar cambios" : "Crear materia"}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

export default function SubjectsManagementPage() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [year, setYear] = useState<number | "all">(1);
  const [division, setDivision] = useState<string>("all");
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    loadSubjects();
    loadTeachers();
  }, []);

  // Los avisos se van solos
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const loadSubjects = async () => {
    try {
      setLoadError(null);
      const res = await fetch("/api/admin/subjects");
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "No se pudieron cargar las materias");
      setSubjects(Array.isArray(json) ? json : json.data || []);
    } catch (err: any) {
      setLoadError(err?.message || "No se pudieron cargar las materias");
    } finally {
      setLoading(false);
    }
  };

  const loadTeachers = async () => {
    try {
      const res = await fetch("/api/users?role=teacher");
      const json = await res.json();
      setTeachers(res.ok && Array.isArray(json?.data) ? json.data : []);
    } catch {
      setTeachers([]);
    }
  };

  // Filtros: el buscador ignora el año para encontrar una materia en todo el campus
  const searching = search.trim().length > 0;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subjects
      .filter((s) => {
        if (q) {
          const haystack = [s.name, s.code, s.teacher?.name].filter(Boolean).join(" ").toLowerCase();
          if (!haystack.includes(q)) return false;
        } else if (year !== "all" && s.year !== year) {
          return false;
        }
        if (division !== "all" && (s.division || "") !== division) return false;
        if (onlyUnassigned && s.teacher_id) return false;
        return true;
      })
      .sort(
        (a, b) =>
          a.year - b.year ||
          (a.division || "").localeCompare(b.division || "") ||
          a.name.localeCompare(b.name, "es")
      );
  }, [subjects, search, year, division, onlyUnassigned]);

  const countByYear = useMemo(() => {
    const map = new Map<number, number>();
    subjects.forEach((s) => map.set(s.year, (map.get(s.year) || 0) + 1));
    return map;
  }, [subjects]);

  const unassignedCount = subjects.filter((s) => !s.teacher_id).length;
  const courseCount = new Set(subjects.map((s) => courseLabel(s))).size;

  const openCreate = () => {
    setEditing(null);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (subject: Subject) => {
    setEditing(subject);
    setFormError(null);
    setModalOpen(true);
  };

  const saveSubject = async (form: FormState) => {
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        code: form.code.trim(),
        division: yearHasDivisions(form.year) ? form.division : null,
        teacher_id: form.teacher_id || null,
        // La portada se edita aparte: mantener la que ya tenía
        image_url: editing?.image_url || null,
      };
      const res = await fetch(editing ? `/api/admin/subjects/${editing.id}` : "/api/admin/subjects", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "No se pudo guardar la materia");

      setModalOpen(false);
      setNotice({ type: "ok", text: editing ? "Materia actualizada." : "Materia creada." });
      if (!editing) {
        setYear(form.year);
        setDivision("all");
      }
      loadSubjects();
    } catch (err: any) {
      setFormError(err?.message || "No se pudo guardar la materia");
    } finally {
      setSaving(false);
    }
  };

  const deleteSubject = async (subject: Subject) => {
    if (!confirm(`¿Eliminar "${subject.name}" (${courseLabel(subject)})? Deja de verse en el campus.`)) return;
    try {
      const res = await fetch(`/api/subjects/${subject.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "No se pudo eliminar la materia");
      setSubjects((prev) => prev.filter((s) => s.id !== subject.id));
      setNotice({ type: "ok", text: "Materia eliminada." });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "No se pudo eliminar la materia" });
    }
  };

  const chip = (active: boolean) =>
    `shrink-0 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
      active ? "bg-[#4c0519] text-amber-300 shadow-sm" : "text-slate-600 hover:bg-slate-100"
    }`;

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 p-4 sm:p-6">
      {/* Encabezado */}
      <header className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Materias</h1>
          <p className="text-sm text-slate-500">
            {subjects.length} materias en {courseCount} cursos
            {unassignedCount > 0 && (
              <>
                {" · "}
                <button
                  type="button"
                  onClick={() => {
                    setOnlyUnassigned(true);
                    setYear("all");
                  }}
                  className="font-semibold text-amber-700 hover:underline"
                >
                  {unassignedCount === 1 ? "1 sin profesor" : `${unassignedCount} sin profesor`}
                </button>
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-yellow-700"
        >
          <Plus className="h-4 w-4" /> Nueva materia
        </button>
      </header>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-sm font-medium ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {notice.text}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Filtros */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="-mx-1 flex gap-1 overflow-x-auto px-1" role="tablist" aria-label="Año">
            <button type="button" className={chip(year === "all" && !searching)} onClick={() => setYear("all")}>
              Todos
            </button>
            {YEARS.map((y) => (
              <button
                key={y}
                type="button"
                className={chip(year === y && !searching)}
                onClick={() => setYear(y)}
              >
                {y}° año
                <span className={`ml-1.5 text-xs ${year === y && !searching ? "text-amber-200/80" : "text-slate-400"}`}>
                  {countByYear.get(y) || 0}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <select
              value={division}
              onChange={(e) => setDivision(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none focus:border-yellow-400"
              aria-label="División"
            >
              <option value="all">Todas las divisiones</option>
              <option value="A">División A</option>
              <option value="B">División B</option>
              <option value="">Sin división (5° y 6°)</option>
            </select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar materia, código o profesor"
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none transition focus:border-yellow-400 focus:ring-4 focus:ring-yellow-100 sm:w-72"
              />
            </div>
          </div>
        </div>

        {(onlyUnassigned || searching) && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2.5 text-sm text-slate-500">
            {searching && <span>Buscando en todos los años · {filtered.length} resultados</span>}
            {onlyUnassigned && (
              <button
                type="button"
                onClick={() => setOnlyUnassigned(false)}
                className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800"
              >
                Solo sin profesor <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        {/* Tabla */}
        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-600" />
          </div>
        ) : loadError ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm text-rose-700">{loadError}</p>
            <button
              type="button"
              onClick={loadSubjects}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reintentar
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center gap-2 px-4 text-center">
            <BookOpen className="h-8 w-8 text-slate-300" />
            <p className="font-medium text-slate-700">
              {subjects.length === 0 ? "Todavía no hay materias" : "No hay materias con estos filtros"}
            </p>
            {subjects.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-2 rounded-xl bg-yellow-600 px-4 py-2 text-sm font-semibold text-white hover:bg-yellow-700"
              >
                Crear la primera
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Materia</th>
                  <th className="px-4 py-3">Curso</th>
                  <th className="hidden px-4 py-3 md:table-cell">Profesor</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((subject) => (
                  <tr key={subject.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <SubjectCover
                          imageUrl={subject.image_url}
                          cover={subject.cover_settings}
                          coverKey={subject.id}
                          variant="card"
                          className="h-10 w-16 shrink-0 rounded-lg"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">{subject.name}</p>
                          <p className="text-xs uppercase text-slate-400">
                            {subject.code}
                            <span className="normal-case md:hidden">
                              {" · "}
                              {subject.teacher?.name || "Sin profesor"}
                            </span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                        {courseLabel(subject)}
                      </span>
                    </td>
                    <td className="hidden px-4 py-3 md:table-cell">
                      {subject.teacher?.name ? (
                        <span className="text-slate-700">{subject.teacher.name}</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                          <UserX className="h-3.5 w-3.5" /> Sin asignar
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center justify-end gap-0.5">
                        <Link
                          href={`/campus/subjects/${subject.id}`}
                          title="Ver materia"
                          aria-label="Ver materia"
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        <SubjectImageEditor
                          trigger="icon"
                          subjectId={subject.id}
                          subjectName={subject.name}
                          currentImage={subject.image_url || ""}
                          currentCover={subject.cover_settings}
                          canEdit
                          onUpdated={(newUrl, cover) =>
                            setSubjects((prev) =>
                              prev.map((s) =>
                                s.id === subject.id
                                  ? { ...s, image_url: newUrl || undefined, cover_settings: cover }
                                  : s
                              )
                            )
                          }
                        />
                        <button
                          type="button"
                          onClick={() => openEdit(subject)}
                          title="Editar"
                          aria-label="Editar"
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSubject(subject)}
                          title="Eliminar"
                          aria-label="Eliminar"
                          className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modalOpen && (
        <SubjectFormModal
          subject={editing}
          teachers={teachers}
          saving={saving}
          error={formError}
          onClose={() => setModalOpen(false)}
          onSave={saveSubject}
        />
      )}
    </div>
  );
}
