"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useParams } from "next/navigation";
import LoadingSpinner from "../../../../../components/ui/LoadingSpinner";
import UnitAccordionStudent from "@/components/student/UnitAccordionStudent";
import SubjectHeroCard from "@/components/subjects/SubjectHeroCard";
import Link from "next/link";
import { CalendarDays, ChevronRight, ListChecks, MessageSquare } from "lucide-react";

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

export default function StudentSubjectDetailPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const params = useParams();
  const { id: subjectId } = params as { id: string };

  const [subject, setSubject] = useState<Subject | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [nextDueLabel, setNextDueLabel] = useState<string | null>(null);

  useEffect(() => {
    if (status === "loading") return;

    if (!session || session.user?.role !== "student") {
      router.push("/campus/auth/login");
      return;
    }

    fetchSubject();
    fetchSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, session?.user?.id, session?.user?.role, subjectId]);

  const fetchSubject = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/student/subjects/${subjectId}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Error al cargar la materia");
      }

      setSubject(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchSummary = async () => {
    try {
      const response = await fetch(`/api/student/subjects/${subjectId}/assignments`);
      if (!response.ok) {
        setProgress(null);
        setNextDueLabel(null);
        return;
      }

      const assignments = await response.json();
      const arr = Array.isArray(assignments) ? assignments : [];

      const active = arr.filter((a: any) => a && a.is_active);
      const completed = active.filter((a: any) => Boolean(a.submission));

      if (active.length > 0) {
        setProgress(Math.round((completed.length / active.length) * 100));
      } else {
        setProgress(null);
      }

      const now = new Date();
      const pendingWithDue = active
        .filter((a: any) => !a.submission && a.due_date)
        .map((a: any) => ({
          title: String(a.title ?? ""),
          due: new Date(a.due_date),
        }))
        .filter((x: any) => x.due && !isNaN(x.due.getTime()) && x.due.getTime() >= now.getTime())
        .sort((a: any, b: any) => a.due.getTime() - b.due.getTime());

      if (pendingWithDue.length > 0) {
        const first = pendingWithDue[0];
        const dd = first.due.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
        setNextDueLabel(`${dd} - ${first.title}`.trim());
      } else {
        setNextDueLabel("Sin entregas próximas");
      }
    } catch {
      setProgress(null);
      setNextDueLabel(null);
    }
  };

  if (status === "loading" || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner text="Cargando contenido..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="bg-white/90 backdrop-blur-sm rounded-xl p-8 shadow-lg border-2 border-red-100 text-center max-w-md">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-exclamation-triangle text-red-500 text-2xl"></i>
          </div>
          <h2 className="text-xl font-bold text-gray-800 mb-2">Error</h2>
          <p className="text-gray-600 mb-4">{error}</p>
          <div className="flex gap-3">
            <button
              onClick={() => router.back()}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Volver
            </button>
            <button
              onClick={fetchSubject}
              className="flex-1 px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-all"
            >
              Reintentar
            </button>
          </div>
        </div>
      </div>
    );
  }

  const teacherRaw = (subject as any)?.teacher;
  const teacherName: string | null = Array.isArray(teacherRaw)
    ? teacherRaw[0]?.name ?? null
    : teacherRaw?.name ?? null;

  const shortcuts = [
    {
      label: "Mis tareas",
      detail: "Pendientes, entregadas y calificadas",
      href: `/campus/student/subjects/${subjectId}/assignments`,
      icon: ListChecks,
    },
    {
      label: "Foros",
      detail: "Preguntas y respuestas del curso",
      href: `/campus/student/subjects/${subjectId}/forums`,
      icon: MessageSquare,
    },
    {
      label: "Calendario",
      detail: "Vencimientos y eventos",
      href: "/campus/calendar",
      icon: CalendarDays,
    },
  ];

  return (
    <div className="dashboard-page font-sans text-slate-800">
      <SubjectHeroCard
        title={subject?.name || "Materia"}
        teacher={teacherName}
        imageUrl={subject?.image_url}
        cover={subject?.cover_settings}
        coverKey={subjectId}
        progress={progress}
        nextDueLabel={nextDueLabel}
      />

      <div className="mx-auto w-full max-w-5xl space-y-8">
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {shortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-yellow-300 hover:shadow-md"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4c0519] text-amber-300">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-slate-900">{item.label}</span>
                  <span className="block truncate text-xs text-slate-500">{item.detail}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-yellow-700" />
              </Link>
            );
          })}
        </section>

        <section>
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-slate-900">Unidades y materiales</h2>
            <p className="text-sm text-slate-500">Contenido, foros y tareas de la materia.</p>
          </div>
          <UnitAccordionStudent subjectId={subjectId} subjectName={subject?.name || ""} />
        </section>
      </div>
    </div>
  );
}
