// Resumen para la campanita: avisos sin leer + lo que está pendiente según el rol.
//  - Alumno: tareas por entregar (no vencidas)
//  - Profesor: entregas sin nota en sus materias
//  - Admin: alumnos que esperan aprobación
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/app/lib/supabaseClient';
import { requireSession } from '@/app/lib/auth/routeGuards';

type PendingItem = {
  id: string;
  title: string;
  detail: string;
  href: string;
  dueDate?: string | null;
  count?: number;
};

type Pending = {
  kind: 'student_tasks' | 'teacher_grading' | 'admin_approvals' | null;
  count: number;
  items: PendingItem[];
};

const NONE: Pending = { kind: null, count: 0, items: [] };

async function studentPending(userId: string): Promise<Pending> {
  const { data: relations } = await supabaseAdmin
    .from('student_subjects')
    .select('subject_id')
    .eq('student_id', userId)
    .eq('is_active', true);

  const subjectIds = (relations ?? []).map((r: any) => r.subject_id).filter(Boolean);
  if (subjectIds.length === 0) return { ...NONE, kind: 'student_tasks' };

  const { data: assignments } = await supabaseAdmin
    .from('assignments')
    .select('id, title, due_date, subject_id, subject:subjects(name)')
    .in('subject_id', subjectIds)
    .eq('is_active', true)
    .gte('due_date', new Date().toISOString())
    .order('due_date', { ascending: true });

  const list = assignments ?? [];
  if (list.length === 0) return { ...NONE, kind: 'student_tasks' };

  const { data: submissions } = await supabaseAdmin
    .from('assignment_submissions')
    .select('assignment_id')
    .eq('student_id', userId)
    .in('assignment_id', list.map((a: any) => a.id));

  const delivered = new Set((submissions ?? []).map((s: any) => s.assignment_id));
  const pending = list.filter((a: any) => !delivered.has(a.id));

  return {
    kind: 'student_tasks',
    count: pending.length,
    items: pending.slice(0, 5).map((a: any) => {
      const subject = Array.isArray(a.subject) ? a.subject[0] : a.subject;
      return {
        id: a.id,
        title: a.title,
        detail: subject?.name || 'Materia',
        dueDate: a.due_date,
        href: `/campus/student/subjects/${a.subject_id}/assignments`,
      };
    }),
  };
}

async function teacherPending(userId: string): Promise<Pending> {
  const { data: subjects } = await supabaseAdmin
    .from('subjects')
    .select('id, name, year, division')
    .eq('teacher_id', userId)
    .eq('is_active', true);

  const subjectMap = new Map((subjects ?? []).map((s: any) => [s.id, s]));
  if (subjectMap.size === 0) return { ...NONE, kind: 'teacher_grading' };

  const { data: assignments } = await supabaseAdmin
    .from('assignments')
    .select('id, title, subject_id')
    .in('subject_id', Array.from(subjectMap.keys()));

  const assignmentMap = new Map((assignments ?? []).map((a: any) => [a.id, a]));
  if (assignmentMap.size === 0) return { ...NONE, kind: 'teacher_grading' };

  const { data: ungraded } = await supabaseAdmin
    .from('assignment_submissions')
    .select('assignment_id')
    .in('assignment_id', Array.from(assignmentMap.keys()))
    .is('score', null);

  // Agrupar por tarea: "TP Célula · 3 entregas"
  const perAssignment = new Map<string, number>();
  (ungraded ?? []).forEach((s: any) => perAssignment.set(s.assignment_id, (perAssignment.get(s.assignment_id) || 0) + 1));

  const items = Array.from(perAssignment.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([assignmentId, count]) => {
      const assignment: any = assignmentMap.get(assignmentId);
      const subject: any = subjectMap.get(assignment?.subject_id);
      const course = subject ? `${subject.year}°${subject.division ? ` ${subject.division}` : ''}` : '';
      return {
        id: assignmentId,
        title: assignment?.title || 'Tarea',
        detail: `${subject?.name || 'Materia'}${course ? ` · ${course}` : ''}`,
        count,
        href: `/campus/teacher/subjects/${assignment?.subject_id}/assignments/${assignmentId}/submissions`,
      };
    });

  return {
    kind: 'teacher_grading',
    count: (ungraded ?? []).length,
    items: items.slice(0, 5),
  };
}

// Mismo criterio que /api/admin/students/pending (el contador del panel admin)
async function adminPending(): Promise<Pending> {
  const { count } = await supabaseAdmin
    .from('users')
    .select('id', { count: 'exact', head: true })
    .eq('role', 'student')
    .eq('approval_status', 'pending');
  const total = count || 0;
  return {
    kind: 'admin_approvals',
    count: total,
    items: total
      ? [{ id: 'approvals', title: 'Alumnos esperando aprobación', detail: `${total} pendientes`, href: '/campus/admin/students', count: total }]
      : [],
  };
}

export async function GET() {
  const guard = await requireSession();
  if (!guard.ok) return guard.response;
  const { user } = guard;

  try {
    const [unreadRes, recentRes, pending] = await Promise.all([
      supabaseAdmin
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_read', false),
      supabaseAdmin
        .from('notifications')
        .select('id, title, message, type, action_url, is_read, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(8),
      (user.role === 'student'
        ? studentPending(user.id)
        : user.role === 'teacher'
          ? teacherPending(user.id)
          : user.role === 'admin' || user.role === 'admin_director'
            ? adminPending()
            : Promise.resolve(NONE)
      ).catch((err) => {
        console.error('[notifications/summary] pendientes:', err);
        return NONE;
      }),
    ]);

    return NextResponse.json({
      unread: unreadRes.count || 0,
      recent: recentRes.data || [],
      pending,
    });
  } catch (error) {
    console.error('Error in GET /api/notifications/summary:', error);
    return NextResponse.json({ error: 'Error al obtener notificaciones' }, { status: 500 });
  }
}
