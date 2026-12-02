"use client";

// Estado compartido de la campanita: la barra superior, la sidebar y la página de
// notificaciones leen el mismo resumen, con un solo pedido cada 60 segundos.
import { useEffect, useSyncExternalStore } from "react";

export type NotificationItem = {
  id: string;
  title: string;
  message: string;
  type: string | null;
  action_url: string | null;
  is_read: boolean;
  created_at: string;
};

export type PendingItem = {
  id: string;
  title: string;
  detail: string;
  href: string;
  dueDate?: string | null;
  count?: number;
};

export type NotificationSummary = {
  unread: number;
  recent: NotificationItem[];
  pending: {
    kind: "student_tasks" | "teacher_grading" | "admin_approvals" | null;
    count: number;
    items: PendingItem[];
  };
};

const POLL_MS = 60_000;

let summary: NotificationSummary | null = null;
let inFlight: Promise<void> | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

export function refreshNotifications(): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const res = await fetch("/api/notifications/summary", { cache: "no-store" });
      if (res.ok) {
        summary = await res.json();
        emit();
      }
    } catch {
      // Sin conexión: se mantiene lo último que había
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

const onVisible = () => {
  if (document.visibilityState === "visible") refreshNotifications();
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    refreshNotifications();
    timer = setInterval(refreshNotifications, POLL_MS);
    document.addEventListener("visibilitychange", onVisible);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      if (timer) clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", onVisible);
    }
  };
}

/** Badge = avisos sin leer + pendientes (tareas, entregas por corregir, aprobaciones) */
export function badgeCount(data: NotificationSummary | null) {
  if (!data) return 0;
  return data.unread + (data.pending?.count || 0);
}

export function useNotificationSummary(enabled = true) {
  const data = useSyncExternalStore(
    enabled ? subscribe : () => () => {},
    () => (enabled ? summary : null),
    () => null
  );
  return data;
}

/** Marca una notificación como leída (optimista: la UI cambia al instante) */
export async function markNotificationRead(id: string) {
  if (summary) {
    const target = summary.recent.find((n) => n.id === id);
    if (target && !target.is_read) {
      summary = {
        ...summary,
        unread: Math.max(0, summary.unread - 1),
        recent: summary.recent.map((n) => (n.id === id ? { ...n, is_read: true } : n)),
      };
      emit();
    }
  }
  await fetch(`/api/notifications/${id}/read`, { method: "POST" }).catch(() => {});
}

export async function markAllNotificationsRead() {
  if (summary) {
    summary = { ...summary, unread: 0, recent: summary.recent.map((n) => ({ ...n, is_read: true })) };
    emit();
  }
  await fetch("/api/notifications", { method: "PATCH" }).catch(() => {});
  refreshNotifications();
}

/** Para componentes que necesitan refrescar al montarse (p. ej. la página de notificaciones) */
export function useRefreshOnMount() {
  useEffect(() => {
    refreshNotifications();
  }, []);
}
