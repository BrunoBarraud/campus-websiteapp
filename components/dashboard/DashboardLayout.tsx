"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookOpen,
  Calendar,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  MoreHorizontal,
  Shield,
  UserCheck,
  Users,
  User as UserIcon,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { badgeCount, useNotificationSummary } from "@/components/notifications/useNotificationSummary";

type NavItem = {
  name: string;
  /** Texto corto para la barra inferior en celular */
  shortName?: string;
  /** Numerito rojo (avisos sin leer + pendientes) */
  badge?: number;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
};

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  admin_director: "Directivo",
  teacher: "Profesor/a",
  student: "Estudiante",
};

// "MACARENA BARRAUD" -> "Macarena Barraud"; "Barraud, Macarena" -> "Macarena Barraud"
const formatName = (name?: string | null) => {
  const raw = (name || "").trim();
  const ordered = raw.includes(",")
    ? `${raw.split(",").slice(1).join(" ").trim()} ${raw.split(",")[0].trim()}`
    : raw;
  return ordered.toLowerCase().replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
};

// Iniciales para el avatar: primer nombre + apellido (ej: "Macarena Barraud" -> "MB")
const getInitials = (name?: string | null) => {
  const parts = (name || "U").split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] || "U";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return `${first}${last}`.toUpperCase();
};

const DashboardLayout = ({ children }: { children: React.ReactNode }) => {
  const { data: session } = useSession();
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const notificationCount = badgeCount(useNotificationSummary(!!session?.user));

  useEffect(() => {
    const open = () => setIsSidebarOpen(true);
    window.addEventListener("campus-open-sidebar", open);
    return () => {
      window.removeEventListener("campus-open-sidebar", open);
    };
  }, []);

  useEffect(() => {
    setIsSidebarOpen(false);
    setShowMobileMenu(false);
  }, [pathname]);

  const isAuthPage = pathname?.includes("/auth/");
  const role = session?.user?.role;

  // "Mis materias" lleva a la sección propia de cada rol
  const subjectsHref =
    role === "teacher"
      ? "/campus/teacher/subjects"
      : role === "student"
        ? "/campus/student/subjects"
        : null;

  const mainNavigation: NavItem[] = [
    { name: "Inicio", href: "/campus/dashboard", icon: LayoutDashboard },
    ...(subjectsHref
      ? [{ name: "Mis materias", shortName: "Materias", href: subjectsHref, icon: BookOpen }]
      : []),
    { name: "Calendario", href: "/campus/calendar", icon: Calendar },
  ];

  const accountNavigation: NavItem[] = [
    { name: "Perfil", href: "/campus/profile", icon: UserIcon },
    { name: "Notificaciones", shortName: "Avisos", href: "/campus/notifications", icon: Bell, badge: notificationCount },
  ];

  // Un ítem queda activo también en sus subpáginas (ej: una materia dentro de "Mis materias").
  // Inicio y Panel admin solo con la ruta exacta, porque otras rutas cuelgan de ellos.
  const EXACT_MATCH = ["/campus/dashboard", "/campus/admin"];
  const isActive = (href: string) =>
    pathname === href || (!EXACT_MATCH.includes(href) && !!pathname?.startsWith(`${href}/`));

  const settingsNavigation: NavItem[] = [
    ...(role === "admin"
      ? [
          { name: "Panel admin", href: "/campus/admin", icon: Shield },
          { name: "Usuarios", href: "/campus/settings/users", icon: Users },
          { name: "Materias", href: "/campus/settings/subjects", icon: BookOpen },
          { name: "Alumnos pendientes", href: "/campus/admin/students", icon: UserCheck },
          { name: "Soporte y mantenimiento", href: "/campus/admin/support", icon: MessageSquare },
        ]
      : []),
    ...(role === "admin_director"
      ? [{ name: "Alumnos pendientes", href: "/campus/admin/students", icon: UserCheck }]
      : []),
  ];

  // El admin atiende el soporte desde "Soporte y mantenimiento"; no necesita crear tickets
  const supportNavigation: NavItem[] =
    role === "admin" ? [] : [{ name: "Soporte", href: "/campus/support", icon: HelpCircle }];

  const handleLogout = async () => {
    await signOut({ callbackUrl: "/" });
  };

  const NavSection = ({
    title,
    items,
    onNavigate,
  }: {
    title: string;
    items: NavItem[];
    onNavigate?: () => void;
  }) => (
    <section className="space-y-2.5">
      <p className="px-2.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
        {title}
      </p>
      <div className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);

          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "group flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-sm font-medium transition-all duration-200",
                active
                  ? "border-yellow-200 bg-yellow-50 text-slate-900 shadow-[0_10px_24px_-18px_rgba(245,158,11,0.85)]"
                  : "border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors",
                  active
                    ? "border-yellow-200 bg-white text-yellow-700"
                    : "border-slate-200 bg-slate-50 text-slate-400 group-hover:border-slate-300 group-hover:bg-white group-hover:text-slate-600"
                )}
              >
                <Icon className="h-[17px] w-[17px]" />
              </span>
              <span className="truncate">{item.name}</span>
              {!!item.badge && (
                <span className="ml-auto rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-bold leading-none text-white">
                  {item.badge > 99 ? "99+" : item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );

  const Sidebar = ({ onNavigate }: { onNavigate?: () => void }) => (
    <div className="h-full overflow-hidden bg-white">
      <div className="flex h-full flex-col">
        <div className="border-b border-slate-200 px-5 py-4">
          <Link href="/campus/profile" onClick={onNavigate} className="group flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#4c0519] text-sm font-bold text-amber-300 shadow-sm">
              {getInitials(formatName(session?.user?.name))}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-slate-900 group-hover:text-[#4c0519]">
                {formatName(session?.user?.name) || "Usuario"}
              </span>
              <span className="block truncate text-xs text-slate-500">
                {(role && ROLE_LABELS[role]) || "Usuario"}
              </span>
            </span>
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-4 py-4">
          <div className="space-y-5">
            <NavSection title="Menú" items={mainNavigation} onNavigate={onNavigate} />
            <NavSection title="Cuenta" items={accountNavigation} onNavigate={onNavigate} />
            {settingsNavigation.length > 0 && (
              <NavSection title="Administración" items={settingsNavigation} onNavigate={onNavigate} />
            )}
            {supportNavigation.length > 0 && (
              <NavSection title="Soporte" items={supportNavigation} onNavigate={onNavigate} />
            )}
          </div>
        </nav>

        <div className="border-t border-slate-200 p-4">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-2xl border border-transparent px-4 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:border-red-100 hover:bg-red-50 hover:text-red-700"
          >
            <LogOut className="h-5 w-5 text-slate-400" />
            <span>Salir</span>
          </button>
        </div>
      </div>
    </div>
  );

  if (isAuthPage) {
    return <>{children}</>;
  }

  return (
    <div className="dashboard-shell bg-slate-50">
      {isSidebarOpen && (
        <div className="fixed inset-0 z-[70] flex lg:hidden">
          <div className="relative h-full w-[88vw] max-w-80 shrink-0 bg-white shadow-2xl">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(false)}
              className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm"
              aria-label="Cerrar navegación"
            >
              <X className="h-5 w-5" />
            </button>
            <Sidebar onNavigate={() => setIsSidebarOpen(false)} />
          </div>
          <div className="flex-grow bg-slate-950/45 backdrop-blur-[1px]" onClick={() => setIsSidebarOpen(false)} />
        </div>
      )}

      <div className="flex min-h-[calc(100dvh-4rem)] w-full items-stretch">
        <aside className="hidden border-r border-slate-200 bg-white lg:block lg:w-[292px] lg:shrink-0 xl:w-[304px]">
          <div className="dashboard-sidebar sticky overflow-hidden bg-white">
            <Sidebar />
          </div>
        </aside>

        <main className="dashboard-main min-w-0 flex-1">
          <div className="min-h-[calc(100dvh-4rem)] w-full px-3 pb-24 pt-3 sm:px-4 sm:pt-4 md:px-5 md:pt-5 lg:px-6 lg:pb-6 xl:px-7">
            {children}
          </div>
        </main>
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 shadow-[0_-10px_30px_-18px_rgba(15,23,42,0.35)] backdrop-blur-xl pb-safe lg:hidden">
        <div className="flex items-center justify-around px-2 py-1.5 sm:py-2">
          {[...mainNavigation, ...accountNavigation].map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);

            return (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  "flex min-w-0 flex-1 flex-col items-center justify-center rounded-2xl px-1 py-1.5 text-[11px] font-medium transition-colors",
                  active ? "bg-yellow-50 text-yellow-700" : "text-slate-500 hover:text-slate-700"
                )}
              >
                <span className="relative">
                  <Icon className="mb-0.5 h-5 w-5" />
                  {!!item.badge && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
                      {item.badge > 9 ? "9+" : item.badge}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate">{item.shortName || item.name}</span>
              </Link>
            );
          })}

          <button
            onClick={() => setShowMobileMenu(!showMobileMenu)}
            className={cn(
              "flex min-w-0 flex-1 flex-col items-center justify-center rounded-2xl px-1 py-1.5 text-[11px] font-medium transition-colors",
              showMobileMenu ? "bg-yellow-50 text-yellow-700" : "text-slate-500 hover:text-slate-700"
            )}
            title="Más opciones"
          >
            <MoreHorizontal className="mb-0.5 h-5 w-5" />
            <span>Más</span>
          </button>
        </div>

        {showMobileMenu && (
          <div className="fixed inset-0 z-40 flex items-end bg-slate-950/45" onClick={() => setShowMobileMenu(false)}>
            <div
              className="w-full rounded-t-[28px] border-t border-slate-200 bg-white p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-slate-200"></div>
              <div className="space-y-2">
                {settingsNavigation.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);

                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={() => setShowMobileMenu(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-2xl border px-4 py-3 transition-colors",
                        active
                          ? "border-yellow-200 bg-yellow-50 text-yellow-700"
                          : "border-transparent text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      <Icon className="h-5 w-5" />
                      <span>{item.name}</span>
                    </Link>
                  );
                })}

                {supportNavigation.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);

                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={() => setShowMobileMenu(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-2xl border px-4 py-3 transition-colors",
                        active
                          ? "border-yellow-200 bg-yellow-50 text-yellow-700"
                          : "border-transparent text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      <Icon className="h-5 w-5" />
                      <span>{item.name}</span>
                    </Link>
                  );
                })}

                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-3 rounded-2xl border border-transparent px-4 py-3 text-left text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700"
                >
                  <LogOut className="h-5 w-5" />
                  <span>Cerrar sesión</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default DashboardLayout;
