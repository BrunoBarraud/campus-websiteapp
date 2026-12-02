"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, CheckCheck, ChevronRight } from "lucide-react";
import {
  badgeCount,
  markAllNotificationsRead,
  markNotificationRead,
  useNotificationSummary,
  type NotificationItem,
} from "./useNotificationSummary";
import { NotificationIcon, dueLabel, pendingHeading, timeAgo } from "./notificationUi";

/** Campanita de la barra superior: número de pendientes + panel con lo último */
export default function NotificationBell({ onDark = true }: { onDark?: boolean }) {
  const data = useNotificationSummary();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  const count = badgeCount(data);
  const pending = data?.pending;
  const recent = data?.recent ?? [];

  // Cerrar al navegar, al hacer clic afuera o con Escape
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const openNotification = (n: NotificationItem) => {
    if (!n.is_read) markNotificationRead(n.id);
    setOpen(false);
    if (n.action_url) router.push(n.action_url);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={count > 0 ? `Notificaciones: ${count} nuevas` : "Notificaciones"}
        aria-expanded={open}
        className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition ${
          onDark
            ? `text-amber-300 hover:bg-white/10 ${open ? "bg-white/15" : ""}`
            : `text-slate-600 hover:bg-slate-100 ${open ? "bg-slate-100" : ""}`
        }`}
      >
        <Bell className="h-[22px] w-[22px]" />
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold leading-none text-white ring-2 ring-white/80">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-[70] w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="font-semibold text-slate-900">Notificaciones</p>
            {(data?.unread ?? 0) > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-yellow-700 hover:text-yellow-800"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Marcar todo como leído
              </button>
            )}
          </div>

          <div className="max-h-[70vh] overflow-y-auto">
            {/* Pendientes: tareas por entregar / entregas por corregir / aprobaciones */}
            {pending && pending.count > 0 && (
              <div className="border-b border-slate-100 bg-amber-50/60 px-4 py-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-amber-800">
                  {pendingHeading(pending.kind, pending.count)}
                </p>
                <div className="space-y-1">
                  {pending.items.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className="group flex items-center gap-3 rounded-xl px-2 py-1.5 transition hover:bg-white"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">{item.title}</span>
                        <span className="block truncate text-xs text-slate-500">
                          {item.detail}
                          {item.dueDate ? ` · ${dueLabel(item.dueDate)}` : ""}
                        </span>
                      </span>
                      {item.count ? (
                        <span className="rounded-full bg-amber-200 px-2 py-0.5 text-xs font-bold text-amber-900">
                          {item.count}
                        </span>
                      ) : null}
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-slate-500" />
                    </Link>
                  ))}
                  {pending.count > pending.items.length && pending.kind === "student_tasks" && (
                    <p className="px-2 pt-1 text-xs text-slate-500">
                      y {pending.count - pending.items.length} más
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Últimos avisos */}
            {recent.length === 0 ? (
              !pending?.count && (
                <div className="px-4 py-10 text-center">
                  <Bell className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                  <p className="text-sm font-medium text-slate-700">Estás al día</p>
                  <p className="text-xs text-slate-500">Acá vas a ver las tareas nuevas, el material y las notas.</p>
                </div>
              )
            ) : (
              <ul className="divide-y divide-slate-100">
                {recent.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => openNotification(n)}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                        n.is_read ? "" : "bg-yellow-50/50"
                      }`}
                    >
                      <NotificationIcon type={n.type} title={n.title} />
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm ${n.is_read ? "text-slate-700" : "font-semibold text-slate-900"}`}>
                          {n.title}
                        </span>
                        <span className="line-clamp-2 block text-xs text-slate-500">{n.message}</span>
                        <span className="mt-0.5 block text-[11px] text-slate-400">{timeAgo(n.created_at)}</span>
                      </span>
                      {!n.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-yellow-500" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Link
            href="/campus/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-slate-100 py-2.5 text-center text-sm font-semibold text-yellow-700 hover:bg-slate-50"
          >
            Ver todas
          </Link>
        </div>
      )}
    </div>
  );
}
