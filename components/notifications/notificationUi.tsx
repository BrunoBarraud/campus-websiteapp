"use client";

import React from "react";
import { Bell, BookOpen, ClipboardList, FileText, GraduationCap, LifeBuoy } from "lucide-react";

/** Ícono y color según el tipo de aviso */
export function NotificationIcon({ type, title }: { type: string | null; title?: string }) {
  const kind =
    type === "task_created"
      ? "task"
      : type === "section_created"
        ? "material"
        : type === "task_graded"
          ? "grade"
          : /soporte/i.test(title || "")
            ? "support"
            : "other";

  const styles: Record<string, { icon: React.ComponentType<{ className?: string }>; cls: string }> = {
    task: { icon: ClipboardList, cls: "bg-amber-100 text-amber-700" },
    material: { icon: FileText, cls: "bg-sky-100 text-sky-700" },
    grade: { icon: GraduationCap, cls: "bg-emerald-100 text-emerald-700" },
    support: { icon: LifeBuoy, cls: "bg-violet-100 text-violet-700" },
    other: { icon: Bell, cls: "bg-slate-100 text-slate-600" },
  };
  const { icon: Icon, cls } = styles[kind];
  return (
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${cls}`}>
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

export function PendingIcon() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#4c0519] text-amber-300">
      <BookOpen className="h-[18px] w-[18px]" />
    </span>
  );
}

/** "hace 5 min", "hace 3 h", "ayer", "12/11" */
export function timeAgo(iso: string) {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  if (Number.isNaN(diff)) return "";
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "ayer";
  if (days < 7) return `hace ${days} días`;
  return date.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
}

/** "vence hoy 23:59", "vence mañana", "vence el 10/12" */
export function dueLabel(iso?: string | null) {
  if (!iso) return "";
  const due = new Date(iso);
  if (Number.isNaN(due.getTime())) return "";
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(due) - startOfDay(new Date())) / 86_400_000);
  const time = due.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (days <= 0) return `vence hoy ${time}`;
  if (days === 1) return `vence mañana ${time}`;
  if (days < 7) return `vence en ${days} días`;
  return `vence el ${due.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" })}`;
}

export function pendingHeading(kind: string | null, count: number) {
  if (kind === "student_tasks") return count === 1 ? "1 tarea por entregar" : `${count} tareas por entregar`;
  if (kind === "teacher_grading") return count === 1 ? "1 entrega por corregir" : `${count} entregas por corregir`;
  if (kind === "admin_approvals") return count === 1 ? "1 alumno espera aprobación" : `${count} alumnos esperan aprobación`;
  return "";
}
