"use client";

import React, { memo, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import SubjectCover from "@/components/subjects/SubjectCover";
import { BookOpen, ClipboardList, MessagesSquare, MoreHorizontal, Users } from "lucide-react";

interface Course {
  id?: string;
  /** URL de la foto de portada ("" si no tiene) */
  image: string;
  /** subjects.cover_settings */
  cover?: unknown;
  title: string;
  teacher: string;
  code?: string;
  year?: number;
  division?: string;
}

interface CourseCardProps {
  course: Course;
  delay: number;
  /** Rol del usuario logueado: define qué datos y accesos muestra la tarjeta */
  role?: string;
}

type QuickLink = {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
};

const getSubjectUrl = (id: string | undefined, role?: string) => {
  if (!id) return "/campus/dashboard";
  if (role === "student") return `/campus/student/subjects/${id}`;
  if (role === "teacher") return `/campus/teacher/subjects/${id}`;
  return `/campus/subjects/${id}`;
};

// Accesos directos del menú "⋯" según el rol
const getQuickLinks = (id: string | undefined, role?: string): QuickLink[] => {
  if (!id) return [];
  if (role === "teacher") {
    const base = `/campus/teacher/subjects/${id}`;
    return [
      { label: "Contenido", href: base, icon: BookOpen },
      { label: "Tareas y entregas", href: `${base}/assignments`, icon: ClipboardList },
      { label: "Foros", href: `${base}/forums`, icon: MessagesSquare },
      { label: "Alumnos", href: `${base}/students`, icon: Users },
    ];
  }
  if (role === "student") {
    const base = `/campus/student/subjects/${id}`;
    return [
      { label: "Contenido", href: base, icon: BookOpen },
      { label: "Mis tareas", href: `${base}/assignments`, icon: ClipboardList },
      { label: "Foros", href: `${base}/forums`, icon: MessagesSquare },
    ];
  }
  return [];
};

const CourseCard: React.FC<CourseCardProps> = memo(({ course, delay, role: roleProp }) => {
  const { data: session } = useSession();
  const role = roleProp ?? session?.user?.role;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // Cerrar el menú al hacer clic afuera o apretar Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  // Qué mostrar según quién mira:
  // - profesor: el curso (3° A / 3° B) para distinguir materias repetidas; su propio nombre no aporta
  // - alumno: quién dicta la materia; el año es siempre el suyo
  // - admin/directivo: todo, incluido el código para gestionar
  const isTeacher = role === "teacher";
  const isStudent = role === "student";
  const showTeacher = !isTeacher;
  const showYear = !isStudent && !!course.year;
  const showCode = !isTeacher && !isStudent && !!course.code;

  const quickLinks = getQuickLinks(course.id, role);
  const subjectUrl = getSubjectUrl(course.id, role);

  return (
    <div className="group relative">
      <div
        className={`course-card flex h-full flex-col overflow-visible rounded-2xl border border-slate-200 bg-white transition-all duration-300 fade-in delay-${Math.min(delay, 8)} hover:border-yellow-200 hover:shadow-lg`}
      >
        <Link
          href={subjectUrl}
          className="block overflow-hidden rounded-t-2xl"
          tabIndex={-1}
          aria-hidden="true"
        >
          <SubjectCover
            imageUrl={course.image || null}
            cover={course.cover}
            coverKey={String(course.id ?? course.title)}
            variant="card"
            className="h-24"
          >
            {showYear && (
              <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold text-slate-800 shadow-sm">
                {course.year}° {course.division || "año"}
              </span>
            )}
          </SubjectCover>
        </Link>

        <div className="flex flex-1 flex-col p-4">
          <Link href={subjectUrl} className="block">
            <h4 className="line-clamp-2 text-base font-semibold leading-snug text-slate-900 group-hover:text-yellow-800">
              {course.title}
            </h4>
          </Link>

          {(showTeacher || showCode) && (
            <div className="mt-1 flex items-center gap-2 text-sm text-slate-500">
              {showTeacher && <span className="line-clamp-1">{course.teacher}</span>}
              {showCode && (
                <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-slate-500">
                  {course.code}
                </span>
              )}
            </div>
          )}

          <div className="mt-auto flex items-center gap-2 pt-4">
            <Link
              href={subjectUrl}
              className="flex-1 rounded-xl bg-yellow-600 py-2.5 text-center text-sm font-semibold text-white transition-colors hover:bg-yellow-700"
            >
              Entrar
            </Link>

            {quickLinks.length > 0 && (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((open) => !open)}
                  className={`rounded-xl border p-2.5 transition-colors ${
                    menuOpen
                      ? "border-yellow-300 bg-yellow-50 text-yellow-700"
                      : "border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                  }`}
                  aria-label="Accesos directos"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute bottom-full right-0 z-30 mb-2 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl"
                  >
                    {quickLinks.map((link) => {
                      const Icon = link.icon;
                      return (
                        <Link
                          key={link.href}
                          href={link.href}
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-3 px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-yellow-50 hover:text-yellow-800"
                        >
                          <Icon className="h-4 w-4 text-slate-400" />
                          {link.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

CourseCard.displayName = "CourseCard";

export default CourseCard;
