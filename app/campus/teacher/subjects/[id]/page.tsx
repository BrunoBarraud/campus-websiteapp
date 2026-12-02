"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useParams } from "next/navigation";
import UnitAccordionTeacher from "../../../../../components/teacher/UnitAccordionTeacher";
import SubjectImageEditor from "../../../../../components/dashboard/SubjectImageEditor";
import SubjectHeroCard from "@/components/subjects/SubjectHeroCard";
import Link from "next/link";
import { BarChart3, ChevronRight, ClipboardCheck, MessageSquare, Plus, Users } from "lucide-react";
interface Subject {
  id: string;
  name: string;
  code: string;
  description: string;
  year: number;
  division?: string;
  image_url: string | null;
  cover_settings?: unknown;
}

export default function TeacherSubjectPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const params = useParams();
  const { id: subjectId } = params as { id: string };

  const [subject, setSubject] = useState<Subject | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [nextDueLabel, setNextDueLabel] = useState<string | null>(null);
  const [teacherStats, setTeacherStats] = useState<{
    studentsCount: number;
    pendingCorrections: number;
    participation: number | null;
  } | null>(null);

  useEffect(() => {
    if (status === "loading") return;

    if (!session || !session.user) {
      router.push("/campus/auth/login");
      return;
    }

    if (session.user.role !== "teacher") {
      router.push("/campus/dashboard");
      return;
    }

    fetchSubject();
    fetchNextDue();
    fetchTeacherStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, session?.user?.id, session?.user?.role, subjectId]);

  const fetchTeacherStats = async () => {
    try {
      const res = await fetch(`/api/teacher/subjects/${subjectId}/stats`);
      if (!res.ok) {
        setTeacherStats(null);
        return;
      }

      const json = await res.json();
      setTeacherStats({
        studentsCount: Number(json?.studentsCount) || 0,
        pendingCorrections: Number(json?.pendingCorrections) || 0,
        participation:
          json?.participation === null || json?.participation === undefined
            ? null
            : Number(json.participation),
      });
    } catch {
      setTeacherStats(null);
    }
  };

  const fetchNextDue = async () => {
    try {
      const res = await fetch(`/api/subjects/${subjectId}/assignments`);
      if (!res.ok) {
        setNextDueLabel(null);
        return;
      }

      const data = await res.json();
      const arr = Array.isArray(data) ? data : [];

      const now = new Date();
      const upcoming: Array<{ title: string; due: Date }> = arr
        .map((a: any) => ({
          title: String(a?.title ?? ""),
          due: a?.due_date ? new Date(a.due_date) : null,
        }))
        .filter((x: any): x is { title: string; due: Date } =>
          x.due && !isNaN(x.due.getTime()) && x.due.getTime() >= now.getTime()
        )
        .sort((a, b) => a.due.getTime() - b.due.getTime());

      if (upcoming.length > 0) {
        const first = upcoming[0];
        const dd = first.due.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
        setNextDueLabel(`${dd} - ${first.title}`.trim());
      } else {
        setNextDueLabel("Sin entregas próximas");
      }
    } catch {
      setNextDueLabel(null);
    }
  };

  const fetchSubject = async () => {
    try {
      setLoading(true);
      setError("");

      // Verificar que el profesor tenga acceso a esta materia
      const response = await fetch("/api/teacher/subjects");

      if (!response.ok) {
        throw new Error("Error al cargar las materias");
      }

      const subjectsData = await response.json();
      const currentSubject = subjectsData.find(
        (s: Subject) => s.id === subjectId
      );

      if (!currentSubject) {
        throw new Error(
          "Materia no encontrada o no tienes permisos para acceder a ella"
        );
      }

      setSubject(currentSubject);
    } catch (err: any) {
      setError(err.message);
      console.error("Error fetching subject:", err);
    } finally {
      setLoading(false);
    }
  };

  // Loading state
  if (status === "loading" || loading) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center px-4">
        <div className="bg-surface border border-border shadow-soft rounded-xl p-4 flex items-center gap-3">
          <div className="animate-spin rounded-full h-5 w-5 border-2 border-border border-t-primary" />
          <span className="text-gray-700 dark:text-gray-200 text-sm">Cargando materia…</span>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center px-4">
        <div className="bg-surface rounded-xl p-8 shadow-soft border border-border text-center max-w-md">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-exclamation-triangle text-red-500 text-2xl"></i>
          </div>
          <h2 className="text-xl font-bold text-gray-800 mb-2">Error</h2>
          <p className="text-gray-600 mb-4">{error}</p>
          <div className="flex gap-3">
            <button
              onClick={() => router.back()}
              className="flex-1 px-4 py-2 border border-border rounded-lg hover:bg-muted transition-colors"
            >
              Volver
            </button>
            <button
              onClick={fetchSubject}
              className="flex-1 px-4 py-2 bg-primary text-white rounded-lg hover:brightness-110 shadow-soft transition-all"
            >
              Reintentar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // No subject found
  if (!subject) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center px-4">
        <div className="bg-surface rounded-xl p-8 shadow-soft border border-border text-center max-w-md">
          <div className="w-16 h-16 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-book text-yellow-600 text-xl"></i>
          </div>
          <h2 className="text-xl font-bold text-gray-800 mb-2">
            Materia no encontrada
          </h2>
          <p className="text-gray-600 mb-4">
            No se pudo cargar la información de la materia solicitada.
          </p>
          <button
            onClick={() => router.push("/campus/dashboard")}
            className="px-4 py-2 bg-primary text-white rounded-lg hover:brightness-110 shadow-soft transition-all"
          >
            Ir al Dashboard
          </button>
        </div>
      </div>
    );
  }

  const courseLabel = `${subject.year}°${subject.division ? ` ${subject.division}` : ""}`;
  const pending = teacherStats?.pendingCorrections ?? 0;

  const statCards = [
    {
      label: "Alumnos",
      value: teacherStats ? String(teacherStats.studentsCount) : "—",
      detail: "inscriptos en el curso",
      href: `/campus/teacher/subjects/${subjectId}/students`,
      cta: "Ver lista",
      icon: Users,
      highlight: false,
    },
    {
      label: "Por corregir",
      value: teacherStats ? String(pending) : "—",
      detail: pending === 1 ? "entrega sin nota" : "entregas sin nota",
      href: `/campus/teacher/subjects/${subjectId}/assignments`,
      cta: "Ir a tareas",
      icon: ClipboardCheck,
      highlight: pending > 0,
    },
    {
      label: "Participación",
      value:
        teacherStats && teacherStats.participation !== null ? `${teacherStats.participation}%` : "—",
      detail: "entregó al menos una tarea",
      href: null,
      cta: null,
      icon: BarChart3,
      highlight: false,
    },
  ];

  return (
    <div className="dashboard-page font-sans text-slate-800">
      <SubjectHeroCard
        title={subject.name}
        courseLabel={courseLabel}
        imageUrl={subject.image_url}
        cover={subject.cover_settings}
        coverKey={subject.id}
        nextDueLabel={nextDueLabel}
        rightSlot={
          <SubjectImageEditor
            subjectId={subjectId}
            subjectName={subject.name}
            currentImage={subject.image_url || ""}
            currentCover={subject.cover_settings}
            canEdit={true}
            onUpdated={(newUrl, cover) =>
              setSubject((prev) =>
                prev ? { ...prev, image_url: newUrl || null, cover_settings: cover } : prev
              )
            }
          />
        }
      />

      <div className="mx-auto w-full max-w-5xl space-y-8">
        {/* Resumen del curso */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {statCards.map((card) => {
            const Icon = card.icon;
            const body = (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{card.label}</span>
                  <Icon className={`h-5 w-5 ${card.highlight ? "text-amber-600" : "text-slate-400"}`} />
                </div>
                <p className={`mt-2 text-3xl font-bold ${card.highlight ? "text-amber-700" : "text-slate-900"}`}>
                  {card.value}
                </p>
                <p className="text-sm text-slate-500">{card.detail}</p>
                {card.cta ? (
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-yellow-700 group-hover:text-yellow-800">
                    {card.cta} <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                  </span>
                ) : null}
              </>
            );
            const base = `rounded-2xl border bg-white p-4 shadow-sm ${
              card.highlight ? "border-amber-300 bg-amber-50/40" : "border-slate-200"
            }`;
            return card.href ? (
              <Link key={card.label} href={card.href} className={`group ${base} transition hover:border-yellow-300 hover:shadow-md`}>
                {body}
              </Link>
            ) : (
              <div key={card.label} className={base}>
                {body}
              </div>
            );
          })}
        </section>

        {/* Contenido */}
        <section>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Unidades y contenido</h2>
              <p className="text-sm text-slate-500">Materiales, tareas y foros organizados por unidad.</p>
            </div>
            <div className="flex gap-2">
              <Link
                href={`/campus/teacher/subjects/${subjectId}/forums`}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <MessageSquare className="h-4 w-4" /> Foros
              </Link>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("teacher-open-add-unit"))}
                className="inline-flex items-center gap-2 rounded-xl bg-yellow-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-yellow-700"
              >
                <Plus className="h-4 w-4" /> Nueva unidad
              </button>
            </div>
          </div>

          <UnitAccordionTeacher subjectId={subjectId} subjectName={subject?.name || ""} />
        </section>
      </div>
    </div>
  );
}
