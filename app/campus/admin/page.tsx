"use client";

export const dynamic = "force-dynamic";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  ChevronRight,
  GraduationCap,
  LifeBuoy,
  Shield,
  UserCheck,
  Users,
  UserCog,
} from "lucide-react";

type Stats = {
  totalUsers: number;
  totalStudents: number;
  totalTeachers: number;
  totalAdmins: number;
  activeUsers: number;
  totalSubjects: number;
};

const EMPTY_STATS: Stats = {
  totalUsers: 0,
  totalStudents: 0,
  totalTeachers: 0,
  totalAdmins: 0,
  activeUsers: 0,
  totalSubjects: 0,
};

export default function AdminDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [pendingStudents, setPendingStudents] = useState(0);
  const [openTickets, setOpenTickets] = useState(0);
  const [loading, setLoading] = useState(true);

  const isAdmin = session?.user?.role === "admin";

  // Solo administradores
  useEffect(() => {
    if (status === "loading") return;
    if (!session) {
      router.push("/campus/auth/login");
      return;
    }
    if (!isAdmin) router.push("/campus/dashboard");
  }, [session, status, isAdmin, router]);

  // Estadísticas + pendientes de atención, en paralelo
  useEffect(() => {
    if (!isAdmin) return;

    const load = async () => {
      try {
        const [statsRes, pendingRes, ticketsRes] = await Promise.all([
          fetch("/api/users/stats"),
          fetch("/api/admin/students/pending"),
          fetch("/api/support/tickets?status=open"),
        ]);

        if (statsRes.ok) {
          const data = await statsRes.json();
          setStats({
            totalUsers: data.totalUsers ?? 0,
            totalStudents: data.totalStudents ?? 0,
            totalTeachers: data.totalTeachers ?? 0,
            totalAdmins: data.totalAdmins ?? 0,
            activeUsers: data.activeUsers ?? 0,
            totalSubjects: data.totalSubjects ?? 0,
          });
        }
        if (pendingRes.ok) {
          const data = await pendingRes.json();
          setPendingStudents(Array.isArray(data.data) ? data.data.length : 0);
        }
        if (ticketsRes.ok) {
          const data = await ticketsRes.json();
          setOpenTickets(Array.isArray(data.data) ? data.data.length : 0);
        }
      } catch (error) {
        console.error("Error cargando el panel de administración:", error);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [isAdmin]);

  if (status === "loading" || !isAdmin) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-yellow-600" />
      </div>
    );
  }

  const statCards = [
    { label: "Alumnos", value: stats.totalStudents, icon: GraduationCap },
    { label: "Profesores", value: stats.totalTeachers, icon: UserCog },
    { label: "Administradores", value: stats.totalAdmins, icon: Shield },
    { label: "Materias", value: stats.totalSubjects, icon: BookOpen },
  ];

  const sections = [
    {
      title: "Usuarios",
      description: "Crear, editar y dar de baja cuentas. Importar y exportar en Excel.",
      href: "/campus/settings/users",
      icon: Users,
    },
    {
      title: "Materias",
      description: "Crear materias, asignar profesores y definir año y división.",
      href: "/campus/settings/subjects",
      icon: BookOpen,
    },
    {
      title: "Alumnos pendientes",
      description: "Aprobar o rechazar a los alumnos que se registraron.",
      href: "/campus/admin/students",
      icon: UserCheck,
      badge: pendingStudents,
    },
    {
      title: "Soporte y mantenimiento",
      description: "Responder consultas y activar el modo mantenimiento.",
      href: "/campus/admin/support",
      icon: LifeBuoy,
      badge: openTickets,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 p-4 sm:p-6">
      <header className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-bold text-slate-800">Panel de administración</h1>
        <p className="text-sm text-slate-500">Resumen del campus y accesos a la gestión.</p>
      </header>

      {/* Lo que necesita atención */}
      {(pendingStudents > 0 || openTickets > 0) && (
        <div className="flex flex-wrap gap-3">
          {pendingStudents > 0 && (
            <Link
              href="/campus/admin/students"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-800 transition hover:bg-amber-100"
            >
              {pendingStudents === 1
                ? "1 alumno espera aprobación"
                : `${pendingStudents} alumnos esperan aprobación`}
            </Link>
          )}
          {openTickets > 0 && (
            <Link
              href="/campus/admin/support"
              className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm font-medium text-sky-800 transition hover:bg-sky-100"
            >
              {openTickets === 1 ? "1 consulta de soporte abierta" : `${openTickets} consultas de soporte abiertas`}
            </Link>
          )}
        </div>
      )}

      {/* Números */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-yellow-50 text-yellow-700">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-2xl font-bold text-slate-900">{loading ? "–" : card.value}</p>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{card.label}</p>
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Secciones de gestión */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <Link
              key={section.href}
              href={section.href}
              className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-yellow-300 hover:shadow-md"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#4c0519] text-amber-300">
                <Icon className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="font-semibold text-slate-900">{section.title}</span>
                  {!!section.badge && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                      {section.badge}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-sm text-slate-500">{section.description}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-yellow-700" />
            </Link>
          );
        })}
      </section>

      <p className="text-xs text-slate-400">
        {loading ? "" : `${stats.activeUsers} de ${stats.totalUsers} cuentas activas.`}
      </p>
    </div>
  );
}
