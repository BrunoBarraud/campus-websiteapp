// Crea notificaciones para los usuarios del campus.
// Nunca lanza errores: si falla el aviso, la acción principal (crear una tarea,
// calificar, etc.) igual tiene que salir bien.
import { supabaseAdmin } from '@/app/lib/supabaseClient';

export type NotificationKind =
  | 'task_created'     // el profe publicó una tarea
  | 'section_created'  // el profe subió material a una unidad
  | 'task_graded'      // el profe calificó una entrega
  | 'info';

type NotifyInput = {
  userIds: string[];
  title: string;
  message: string;
  kind: NotificationKind;
  actionUrl?: string | null;
  senderId?: string | null;
};

export async function notifyUsers({ userIds, title, message, kind, actionUrl, senderId }: NotifyInput) {
  // Sin repetidos y sin avisarle a quien hizo la acción
  const recipients = Array.from(new Set(userIds.filter(Boolean))).filter((id) => id !== senderId);
  if (recipients.length === 0) return;

  const base = recipients.map((user_id) => ({
    user_id,
    title: title.slice(0, 200),
    message: message.slice(0, 500),
    action_url: actionUrl ?? null,
    is_read: false,
  }));

  try {
    // 1° intento: con tipo y remitente
    const { error } = await supabaseAdmin
      .from('notifications')
      .insert(base.map((row) => ({ ...row, type: kind, sender_id: senderId ?? null })));
    if (!error) return;

    // 2° intento: por si la base solo acepta ciertos tipos
    console.warn('[notify] reintentando con tipo "info":', error.message);
    const { error: retryError } = await supabaseAdmin
      .from('notifications')
      .insert(base.map((row) => ({ ...row, type: 'info' })));
    if (!retryError) return;

    // 3° intento: lo mínimo
    const { error: lastError } = await supabaseAdmin.from('notifications').insert(base);
    if (lastError) console.error('[notify] no se pudo crear la notificación:', lastError.message);
  } catch (err) {
    console.error('[notify] error inesperado:', err);
  }
}

/** Alumnos con inscripción activa en la materia */
export async function getEnrolledStudentIds(subjectId: string): Promise<string[]> {
  const { data, error } = await supabaseAdmin
    .from('student_subjects')
    .select('student_id')
    .eq('subject_id', subjectId)
    .eq('is_active', true);
  if (error) {
    console.error('[notify] no se pudieron leer los inscriptos:', error.message);
    return [];
  }
  return (data ?? []).map((row: any) => row.student_id).filter(Boolean);
}

/** Avisa a todos los alumnos de una materia. Agrega el nombre de la materia al mensaje. */
export async function notifySubjectStudents({
  subjectId,
  senderId,
  kind,
  build,
  actionUrl,
}: {
  subjectId: string;
  senderId?: string | null;
  kind: NotificationKind;
  build: (subjectName: string) => { title: string; message: string };
  actionUrl: string;
}) {
  try {
    const [{ data: subject }, studentIds] = await Promise.all([
      supabaseAdmin.from('subjects').select('name').eq('id', subjectId).maybeSingle(),
      getEnrolledStudentIds(subjectId),
    ]);
    if (studentIds.length === 0) return;
    const { title, message } = build(subject?.name || 'tu materia');
    await notifyUsers({ userIds: studentIds, title, message, kind, actionUrl, senderId });
  } catch (err) {
    console.error('[notify] error avisando a la materia:', err);
  }
}

/** "BARRAUD, MACARENA" -> "Macarena Barraud" */
export function displayName(raw?: string | null) {
  if (!raw) return 'Tu profesor';
  const [last, first] = raw.includes(',') ? raw.split(',').map((s) => s.trim()) : ['', raw.trim()];
  return [first, last]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** 10/12 a las 23:59 (hora de Argentina) */
export function formatDue(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const tz = 'America/Argentina/Buenos_Aires';
  const day = date.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', timeZone: tz });
  const time = date.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz });
  return `${day} a las ${time}`;
}
