"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, ChevronRight, Trash2 } from "lucide-react";
import {
  markAllNotificationsRead,
  markNotificationRead,
  refreshNotifications,
  useNotificationSummary,
  type NotificationItem,
} from "./useNotificationSummary";
import { NotificationIcon, dueLabel, pendingHeading, timeAgo } from "./notificationUi";

type Filter = "all" | "unread";

export default function NotificationsPage() {
  const router = useRouter();
  const summary = useNotificationSummary();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications?page=1&limit=50", { cache: "no-store" });
      const json = await res.json();
      setItems(Array.isArray(json?.notifications) ? json.notifications : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Si la campanita trajo avisos nuevos, actualizar la lista
  const newest = summary?.recent?.[0]?.id;
  useEffect(() => {
    if (newest && !items.some((n) => n.id === newest)) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newest]);

  const unread = items.filter((n) => !n.is_read).length;
  const visible = filter === "unread" ? items.filter((n) => !n.is_read) : items;
  const pending = summary?.pending;

  const open = (n: NotificationItem) => {
    if (!n.is_read) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      markNotificationRead(n.id).then(() => refreshNotifications());
    }
    if (n.action_url) router.push(n.action_url);
  };

  const markAll = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
    await markAllNotificationsRead();
  };

  const remove = async (id: string) => {
    setItems((prev) => prev.filter((x) => x.id !== id));
    await fetch(`/api/notifications/${id}`, { method: "DELETE" }).catch(() => {});
    refreshNotifications();
  };

  const clearAll = async () => {
    if (!confirm("¿Borrar todas las notificaciones?")) return;
    setItems([]);
    await fetch("/api/notifications", { method: "DELETE" }).catch(() => {});
    refreshNotifications();
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Notificaciones</h1>
          <p className="text-sm text-slate-500">
            {unread > 0 ? `${unread} sin leer` : "Estás al día"}
          </p>
        </div>
        <div className="flex gap-2">
          {unread > 0 && (
            <button
              type="button"
              onClick={markAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <CheckCheck className="h-4 w-4" /> Marcar todo como leído
            </button>
          )}
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
            >
              Borrar todas
            </button>
          )}
        </div>
      </header>

      {/* Pendientes según el rol */}
      {pending && pending.count > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
          <h2 className="mb-2 text-sm font-bold text-amber-900">{pendingHeading(pending.kind, pending.count)}</h2>
          <div className="space-y-1">
            {pending.items.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="group flex items-center gap-3 rounded-xl bg-white/70 px-3 py-2 transition hover:bg-white"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{item.title}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {item.detail}
                    {item.dueDate ? ` · ${dueLabel(item.dueDate)}` : ""}
                  </span>
                </span>
                {item.count ? (
                  <span className="rounded-full bg-amber-200 px-2 py-0.5 text-xs font-bold text-amber-900">{item.count}</span>
                ) : null}
                <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-500" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex gap-1 border-b border-slate-100 p-2">
          {([
            { id: "all", label: "Todas" },
            { id: "unread", label: `No leídas${unread ? ` (${unread})` : ""}` },
          ] as const).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                filter === f.id ? "bg-[#4c0519] text-amber-300" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-600" />
          </div>
        ) : visible.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center gap-2 px-4 text-center">
            <Bell className="h-8 w-8 text-slate-300" />
            <p className="font-medium text-slate-700">
              {filter === "unread" ? "No tenés avisos sin leer" : "Todavía no hay avisos"}
            </p>
            <p className="text-sm text-slate-500">Acá aparecen las tareas nuevas, el material que suben los profes y las notas.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((n) => (
              <li key={n.id} className={`group flex items-start gap-3 px-4 py-3 ${n.is_read ? "" : "bg-yellow-50/50"}`}>
                <button type="button" onClick={() => open(n)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                  <NotificationIcon type={n.type} title={n.title} />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm ${n.is_read ? "text-slate-700" : "font-semibold text-slate-900"}`}>
                      {n.title}
                    </span>
                    <span className="block text-sm text-slate-500">{n.message}</span>
                    <span className="mt-0.5 block text-xs text-slate-400">{timeAgo(n.created_at)}</span>
                  </span>
                  {!n.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-yellow-500" />}
                </button>
                <button
                  type="button"
                  onClick={() => remove(n.id)}
                  aria-label="Borrar notificación"
                  title="Borrar"
                  className="rounded-lg p-1.5 text-slate-300 transition hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:focus:opacity-100 sm:group-hover:opacity-100"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
