'use client';

export const dynamic = 'force-dynamic';

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import CourseCard from "../../../components/dashboard/CourseCard";
import { User, Subject, CalendarEvent } from "@/app/lib/types";
import { BookOpen, Search } from "lucide-react";

interface UpcomingAssignment {
  id: string;
  subjectId: string;
  subjectName: string;
  title: string;
  dueDate: string;
  status: string;
}

const DashboardPage = () => {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [nextEvents, setNextEvents] = useState<CalendarEvent[]>([]);
  const [, setUpcomingAssignmentsCount] = useState(0);
  const [upcomingAssignments, setUpcomingAssignments] = useState<UpcomingAssignment[]>([]);
  const dataLoadedRef = useRef(false);

  const formatShortDate = (iso: string) => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
  };

  useEffect(() => {
    if (!user || user.role !== "student" || !user.year || !subjects.length) {
      setNextEvents([]);
      setUpcomingAssignmentsCount(0);
      setUpcomingAssignments([]);
      return;
    }

    let cancelled = false;

    const loadSummary = async () => {
      try {
        const now = new Date();
        const eventsRes = await fetch(`/api/calendar/events?year=${user.year}`);
        if (eventsRes.ok) {
          const json = await eventsRes.json();
          const events = (json?.data ?? []) as CalendarEvent[];
          const upcoming = events
            .filter((event) => {
              const date = event?.date ? new Date(event.date) : null;
              return date && !Number.isNaN(date.getTime()) && date.getTime() >= now.getTime();
            })
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .slice(0, 2);

          if (!cancelled) {
            setNextEvents(upcoming);
          }
        }

        const upcomingRes = await fetch(`/api/student/assignments/upcoming?days=7`);
        if (upcomingRes.ok) {
          const data = await upcomingRes.json();
          if (!cancelled) {
            setUpcomingAssignmentsCount(Number(data?.count) || 0);
            setUpcomingAssignments(Array.isArray(data?.items) ? data.items : []);
          }
        }
      } catch {
        if (!cancelled) {
          setNextEvents([]);
          setUpcomingAssignmentsCount(0);
          setUpcomingAssignments([]);
        }
      }
    };

    loadSummary();

    return () => {
      cancelled = true;
    };
  }, [user, subjects]);

  useEffect(() => {
    if (status === "loading") return;

    if (!session || !session.user) {
      router.push("/campus/auth/login");
      return;
    }

    if (dataLoadedRef.current && user !== null) {
      setLoading(false);
      return;
    }

    const fetchData = async () => {
      if (!session?.user?.email) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const userResponse = await fetch("/api/user/me");

        if (userResponse.ok) {
          const userData = await userResponse.json();
          setUser(userData);

          let subjectsResponse: Response | undefined;

          if (userData.role === "admin") {
            subjectsResponse = await fetch("/api/admin/subjects");
          } else if (userData.role === "teacher" || userData.role === "admin_director") {
            subjectsResponse = await fetch("/api/teacher/subjects");
          } else if (userData.role === "student" && userData.year) {
            subjectsResponse = await fetch("/api/student/subjects");
          } else {
            setSubjects([]);
          }

          if (subjectsResponse?.ok) {
            const subjectsData = await subjectsResponse.json();
            setSubjects(subjectsData);
          } else {
            setSubjects([]);
          }
        }
      } catch (error) {
        console.error("Error fetching data:", error);
        setSubjects([]);
      } finally {
        setLoading(false);
        dataLoadedRef.current = true;
      }
    };

    fetchData();
  }, [session, status, router, user]);

  // Primer nombre con mayúscula inicial. En la base los nombres pueden venir como
  // "Apellido, Nombres" (ej: "Barraud, Macarena Geraldine") o "MACARENA BARRAUD".
  const fullName = user?.name?.trim() || "";
  const givenNames = fullName.includes(",") ? fullName.split(",")[1] : fullName;
  const rawFirstName = givenNames.trim().split(/\s+/)[0] || "";
  const firstName = rawFirstName
    ? rawFirstName.charAt(0).toUpperCase() + rawFirstName.slice(1).toLowerCase()
    : "";

  const userYear = user?.year;
  const userRole = user?.role;
  const userApprovalStatus = (user as User & { approval_status?: string } | null)?.approval_status;
  const isPendingApproval = userRole === "student" && userApprovalStatus === "pending";

  const getEmptyStateMessage = () => {
    if (!user) return "No hay materias disponibles";
    if (user.role === "student") return `No hay materias disponibles para ${user.year}° año`;
    if (user.role === "teacher") return "No tienes materias asignadas";
    return "No hay materias creadas en el sistema";
  };

  const getEmptyStateAction = () => {
    if (user?.role === "admin") {
      return {
        text: "Crear primera materia",
        href: "/campus/settings/subjects",
      };
    }

    return null;
  };

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredSubjects = !normalizedSearch
    ? subjects
    : subjects.filter((subject) => {
        const haystack = [subject.name, subject.code, subject.teacher?.name]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return haystack.includes(normalizedSearch);
      });

  // Profesores y admins ven sus materias agrupadas por año (3° año, 4° año...),
  // ordenadas por división y nombre. Los alumnos tienen un solo año: lista simple.
  const groupByYear = userRole !== "student";
  const subjectGroups = useMemo(() => {
    const sorted = [...filteredSubjects].sort(
      (a, b) =>
        (a.year ?? 99) - (b.year ?? 99) ||
        (a.division ?? "").localeCompare(b.division ?? "") ||
        a.name.localeCompare(b.name, "es")
    );

    if (!groupByYear) return [{ key: "all", label: null as string | null, items: sorted }];

    const groups = new Map<string, { key: string; label: string | null; items: Subject[] }>();
    for (const subject of sorted) {
      const key = subject.year ? String(subject.year) : "sin-año";
      if (!groups.has(key)) {
        groups.set(key, { key, label: subject.year ? `${subject.year}° año` : "Sin año asignado", items: [] });
      }
      groups.get(key)!.items.push(subject);
    }
    return Array.from(groups.values());
  }, [filteredSubjects, groupByYear]);

  // Con muchas materias (admin: más de 100) mostrar un año por vez, con pestañas.
  // Mientras se busca se muestran todos los resultados.
  const useYearTabs = groupByYear && subjectGroups.length > 1 && subjects.length > 12 && !normalizedSearch;
  const [activeYear, setActiveYear] = useState<string | null>(null);
  const [activeDivision, setActiveDivision] = useState<string>("all");
  const currentGroup = useYearTabs
    ? subjectGroups.find((g) => g.key === activeYear) ?? subjectGroups[0]
    : null;
  const divisionsInYear = currentGroup
    ? Array.from(new Set(currentGroup.items.map((s) => s.division).filter(Boolean) as string[])).sort()
    : [];
  const visibleGroups = currentGroup
    ? [
        {
          ...currentGroup,
          label: null,
          items:
            activeDivision === "all"
              ? currentGroup.items
              : currentGroup.items.filter((s) => s.division === activeDivision),
        },
      ]
    : subjectGroups;

  if (status !== "loading" && !loading && user !== null && userRole === "student" && !userYear) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold text-gray-900">
            Bienvenido/a {session?.user?.name || user?.name || "al Campus"}
          </h1>
          <p className="mt-2 text-gray-600">
            Para poder continuar, andá a tu perfil y completá tu año educativo y tu división.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => router.push("/campus/profile")}
              className="rounded-xl bg-yellow-600 px-6 py-3 font-semibold text-white transition hover:bg-yellow-700"
            >
              Ir a mi perfil
            </button>
            <button
              type="button"
              onClick={() => router.push("/campus/auth/logout")}
              className="rounded-xl bg-gray-100 px-6 py-3 font-semibold text-gray-700 transition hover:bg-gray-200"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-6">
        <div className="space-y-4">
          <div className="h-12 rounded-2xl skeleton" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[...Array(3)].map((_, index) => (
              <div key={index} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="mb-3 h-5 w-32 skeleton" />
                <div className="mb-2 h-4 w-full skeleton" />
                <div className="h-4 w-2/3 skeleton" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-50">
      {isPendingApproval && (
        <div className="border-b border-amber-200 bg-amber-50 px-6 py-3">
          <div className="mx-auto max-w-7xl text-sm text-amber-800">
            <span className="font-semibold">Tu cuenta está pendiente de aprobación.</span> Podés ver el contenido
            del campus, pero no podrás interactuar hasta que un administrador apruebe tu cuenta.
          </div>
        </div>
      )}

      <div className="mx-auto w-full max-w-[1600px]">
        <header className="border-b border-slate-200 px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="text-2xl font-bold text-slate-800">
                {firstName ? `Hola, ${firstName}` : "Inicio"}
              </h2>
              <p className="text-sm text-slate-500">
                {user?.role === "student"
                  ? "Tus materias y las próximas entregas."
                  : user?.role === "teacher"
                    ? "Las materias que dictás este año."
                    : "Todas las materias del campus."}
              </p>
            </div>

            <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto">
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm transition focus-within:border-yellow-300 focus-within:ring-2 focus-within:ring-yellow-300">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  id="dashboard-subject-search"
                  name="dashboard-subject-search"
                  aria-label="Buscar materias"
                  autoComplete="off"
                  placeholder="Buscar materias..."
                  className="h-auto w-full min-w-0 appearance-none !border-0 !bg-transparent p-0 text-sm text-slate-800 !shadow-none outline-none placeholder-slate-400 ring-0 focus:!border-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 sm:w-48 lg:w-64"
                  style={{
                    border: "none",
                    background: "transparent",
                    boxShadow: "none",
                    outline: "none",
                    WebkitAppearance: "none",
                    MozAppearance: "none",
                  }}
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                />
              </div>
            </div>
          </div>
        </header>

        <div className="space-y-5 p-4 sm:p-6">

          {user?.role === "student" && upcomingAssignments.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-slate-900">Tareas pendientes</h3>
                  <p className="text-sm text-slate-500">Lo más urgente para no perder entregas.</p>
                </div>
                {upcomingAssignments[0] && (
                  <Link
                    href={`/campus/student/subjects/${upcomingAssignments[0].subjectId}/assignments`}
                    className="text-sm font-semibold text-yellow-700 hover:text-yellow-800"
                  >
                    Ver tareas
                  </Link>
                )}
              </div>

              <div className="grid gap-3 lg:grid-cols-2">
                {upcomingAssignments.slice(0, 6).map((assignment) => (
                  <Link
                    key={assignment.id}
                    href={`/campus/student/subjects/${assignment.subjectId}/assignments`}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 transition hover:border-yellow-200 hover:bg-yellow-50/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{assignment.title}</p>
                        <p className="truncate text-xs text-slate-500">{assignment.subjectName}</p>
                      </div>
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-amber-700">
                        Pendiente
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3 text-xs text-slate-500">
                      <span>Entrega: {formatShortDate(assignment.dueDate)}</span>
                      <span className="font-medium text-slate-700">Abrir</span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 pb-4">
              <h3 className="text-xl font-semibold text-slate-900">
                {userRole === "teacher" || userRole === "student" ? "Mis materias" : "Materias"}
              </h3>
              {normalizedSearch && (
                <p className="text-sm text-slate-500">
                  {filteredSubjects.length === 1
                    ? "1 resultado"
                    : `${filteredSubjects.length} resultados`}
                </p>
              )}
            </div>

            {useYearTabs && currentGroup && (
              <div className="flex flex-col gap-3 border-b border-slate-100 py-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="-mx-1 flex gap-1 overflow-x-auto px-1" role="tablist" aria-label="Año">
                  {subjectGroups.map((group) => {
                    const active = group.key === currentGroup.key;
                    return (
                      <button
                        key={group.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setActiveYear(group.key);
                          setActiveDivision("all");
                        }}
                        className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                          active
                            ? "bg-[#4c0519] text-amber-300 shadow-sm"
                            : "text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {group.label}
                        <span className={`ml-2 text-xs ${active ? "text-amber-200/80" : "text-slate-400"}`}>
                          {group.items.length}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {divisionsInYear.length > 1 && (
                  <div className="flex gap-1 rounded-xl bg-slate-100 p-1 text-sm">
                    {["all", ...divisionsInYear].map((division) => (
                      <button
                        key={division}
                        type="button"
                        onClick={() => setActiveDivision(division)}
                        className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                          activeDivision === division
                            ? "bg-white text-slate-900 shadow-sm"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {division === "all" ? "Todas" : `División ${division}`}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {filteredSubjects.length === 0 ? (
              <div className="flex min-h-[260px] flex-col items-center justify-center px-4 py-8 text-center">
                <div className="mb-4 rounded-full border border-yellow-100 bg-yellow-50 p-4 text-yellow-700">
                  <BookOpen className="h-7 w-7" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900">
                  {subjects.length === 0 ? getEmptyStateMessage() : "No se encontraron materias"}
                </h3>
                <p className="mt-2 max-w-md text-sm text-slate-500">
                  {subjects.length === 0
                    ? user?.role === "admin"
                      ? "Comenzá creando materias para el campus virtual."
                      : user?.role === "teacher"
                        ? "Pedile al administrador que te asigne materias."
                        : "Las materias se van a mostrar acá cuando estén disponibles."
                    : "Probá con otro texto en el buscador."}
                </p>
                {getEmptyStateAction() && (
                  <Link
                    href={getEmptyStateAction()!.href}
                    className="mt-4 rounded-xl bg-yellow-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-yellow-700"
                  >
                    {getEmptyStateAction()!.text}
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-6 pt-5">
                {visibleGroups.map((group) => (
                  <div key={group.key}>
                    {group.label && (
                      <h4 className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-slate-400">
                        {group.label}
                      </h4>
                    )}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                      {group.items.map((subject, index) => (
                        <CourseCard
                          key={subject.id}
                          role={userRole}
                          course={{
                            id: subject.id,
                            title: subject.name,
                            teacher: subject.teacher?.name || "Sin profesor asignado",
                            image: subject.image_url || "",
                            cover: subject.cover_settings,
                            code: subject.code,
                            year: subject.year,
                            division: subject.division,
                          }}
                          delay={index + 1}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {user?.role === "student" && nextEvents.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-semibold text-slate-900">Agenda rápida</h3>
                <Link href="/campus/calendar" className="text-sm font-semibold text-yellow-700 hover:text-yellow-800">
                  Ver calendario
                </Link>
              </div>
              <div className="flex flex-col gap-2 md:flex-row">
                {nextEvents.map((event) => (
                  <div key={event.id} className="flex flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-slate-700 shadow-sm">
                      {formatShortDate(event.date)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{event.title}</p>
                      <p className="truncate text-xs text-slate-500">{event.type}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
