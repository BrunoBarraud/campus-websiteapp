import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/app/lib/supabaseClient';
import {
  requireSession,
  canManageSubject,
  canViewSubject,
} from '@/app/lib/auth/routeGuards';
import { notifySubjectStudents, formatDue } from '@/app/lib/notifications/notify';

// Campos que devuelve el listado de tareas
const ASSIGNMENT_FIELDS = `
  id,
  title,
  description,
  instructions,
  due_date,
  max_score,
  is_active,
  unit_id,
  subject_id,
  created_by,
  created_at,
  updated_at,
  unit:subject_units(title),
  subject:subjects(name)
`;

// Campos que el profesor puede modificar al editar una tarea
const EDITABLE_FIELDS = [
  'title',
  'description',
  'instructions',
  'due_date',
  'max_score',
  'unit_id',
  'is_active',
] as const;

type SubmissionRow = { assignment_id: string; status: string | null; score: number | null };

// GET - Obtener las tareas de una materia (o solo una, filtrando con ?assignmentId=...)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const guard = await requireSession(['admin', 'admin_director', 'teacher', 'student']);
    if (!guard.ok) return guard.response;
    const { user } = guard;
    const { id: subjectId } = await params;

    // admin_director puede ver todo en modo lectura; el resto según su relación con la materia
    if (user.role !== 'admin_director' && !(await canViewSubject(user, subjectId))) {
      return NextResponse.json({ error: 'No tenés acceso a esta materia' }, { status: 403 });
    }

    const assignmentId = request.nextUrl.searchParams.get('assignmentId');

    let query = supabaseAdmin
      .from('assignments')
      .select(ASSIGNMENT_FIELDS)
      .eq('subject_id', subjectId);

    if (assignmentId) query = query.eq('id', assignmentId);

    // Los alumnos solo ven las tareas activas
    if (user.role === 'student') query = query.eq('is_active', true);

    const { data: assignments, error } = await query.order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching assignments:', error);
      return NextResponse.json({ error: 'Error al obtener las tareas' }, { status: 500 });
    }

    let result = ((assignments || []) as unknown) as Record<string, unknown>[];

    // Para profesor/admin: agregar cuántas entregas tiene cada tarea y cuántas están calificadas
    if (user.role !== 'student' && result.length > 0) {
      const ids = result.map((a) => a.id as string);
      const { data: submissions } = await supabaseAdmin
        .from('assignment_submissions')
        .select('assignment_id, status, score')
        .in('assignment_id', ids);

      const counts = new Map<string, { submissions_count: number; graded_count: number }>();
      for (const s of ((submissions || []) as unknown) as SubmissionRow[]) {
        const c = counts.get(s.assignment_id) || { submissions_count: 0, graded_count: 0 };
        c.submissions_count++;
        if (s.status === 'graded' || s.score !== null) c.graded_count++;
        counts.set(s.assignment_id, c);
      }

      result = result.map((a) => ({
        ...a,
        ...(counts.get(a.id as string) || { submissions_count: 0, graded_count: 0 }),
      }));
    }

    // Con ?assignmentId= se devuelve un arreglo con esa única tarea (la página de entregas usa data[0])
    if (assignmentId && result.length === 0) {
      return NextResponse.json({ error: 'Tarea no encontrada' }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error('Error in assignments GET:', error);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}

// POST - Crear una tarea (profesor de la materia o admin)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const guard = await requireSession(['admin', 'teacher']);
    if (!guard.ok) return guard.response;
    const { user } = guard;
    const { id: subjectId } = await params;

    if (!(await canManageSubject(user, subjectId))) {
      return NextResponse.json({ error: 'No sos el profesor de esta materia' }, { status: 403 });
    }

    const body = await request.json();
    const {
      title,
      description,
      due_date,
      max_score = 100,
      instructions,
      unit_id,
      is_active = true,
    } = body;

    if (!title || !description || !due_date) {
      return NextResponse.json(
        { error: 'Título, descripción y fecha de entrega son requeridos' },
        { status: 400 }
      );
    }

    const dueDate = new Date(due_date);
    if (isNaN(dueDate.getTime()) || dueDate < new Date()) {
      return NextResponse.json(
        { error: 'La fecha de entrega debe ser válida y futura' },
        { status: 400 }
      );
    }

    const score = Number(max_score);
    if (!Number.isFinite(score) || score <= 0) {
      return NextResponse.json({ error: 'La puntuación máxima debe ser mayor a 0' }, { status: 400 });
    }

    const unitId = unit_id && unit_id !== 'null' ? unit_id : null;

    // Si se indica una unidad, tiene que pertenecer a esta materia
    if (unitId) {
      const { data: unit } = await supabaseAdmin
        .from('subject_units')
        .select('id')
        .eq('id', unitId)
        .eq('subject_id', subjectId)
        .maybeSingle();

      if (!unit) {
        return NextResponse.json({ error: 'Unidad no encontrada' }, { status: 400 });
      }
    }

    const { data: assignment, error } = await supabaseAdmin
      .from('assignments')
      .insert([
        {
          subject_id: subjectId,
          title,
          description,
          due_date: dueDate.toISOString(),
          max_score: score,
          instructions: instructions || null,
          unit_id: unitId,
          is_active: !!is_active,
          created_by: user.id,
        },
      ])
      .select(ASSIGNMENT_FIELDS)
      .single();

    if (error) {
      console.error('Error creating assignment:', error);
      return NextResponse.json({ error: 'Error al crear la tarea' }, { status: 500 });
    }

    // Avisar a los alumnos (solo si la tarea está publicada)
    if (is_active) {
      await notifySubjectStudents({
        subjectId,
        senderId: user.id,
        kind: 'task_created',
        actionUrl: `/campus/student/subjects/${subjectId}/assignments`,
        build: (subjectName) => ({
          title: `Nueva tarea en ${subjectName}`,
          message: `"${title}" · vence el ${formatDue(dueDate.toISOString())}`,
        }),
      });
    }

    return NextResponse.json(assignment, { status: 201 });
  } catch (error) {
    console.error('Error in POST /api/subjects/[id]/assignments:', error);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}

// PUT - Editar una tarea (profesor de la materia o admin)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const guard = await requireSession(['admin', 'teacher']);
    if (!guard.ok) return guard.response;
    const { user } = guard;
    const { id: subjectId } = await params;

    if (!(await canManageSubject(user, subjectId))) {
      return NextResponse.json({ error: 'No sos el profesor de esta materia' }, { status: 403 });
    }

    const body = await request.json();
    const assignmentId = body.id;

    if (!assignmentId) {
      return NextResponse.json({ error: 'ID de tarea es requerido' }, { status: 400 });
    }

    const { data: existing } = await supabaseAdmin
      .from('assignments')
      .select('id')
      .eq('id', assignmentId)
      .eq('subject_id', subjectId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: 'Tarea no encontrada' }, { status: 404 });
    }

    // Solo se copian los campos permitidos (no se puede mover la tarea a otra materia, etc.)
    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const field of EDITABLE_FIELDS) {
      if (field in body) updateData[field] = body[field];
    }

    if ('due_date' in updateData) {
      const dueDate = new Date(updateData.due_date as string);
      if (isNaN(dueDate.getTime())) {
        return NextResponse.json({ error: 'Fecha de entrega inválida' }, { status: 400 });
      }
      updateData.due_date = dueDate.toISOString();
    }

    if ('unit_id' in updateData && (!updateData.unit_id || updateData.unit_id === 'null')) {
      updateData.unit_id = null;
    }

    const { data, error } = await supabaseAdmin
      .from('assignments')
      .update(updateData)
      .eq('id', assignmentId)
      .select(ASSIGNMENT_FIELDS)
      .single();

    if (error) {
      console.error('Error updating assignment:', error);
      return NextResponse.json({ error: 'Error al actualizar la tarea' }, { status: 500 });
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('Error in PUT /api/subjects/[id]/assignments:', error);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}

// DELETE - Eliminar una tarea y sus entregas (profesor de la materia o admin)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const guard = await requireSession(['admin', 'teacher']);
    if (!guard.ok) return guard.response;
    const { user } = guard;
    const { id: subjectId } = await params;

    if (!(await canManageSubject(user, subjectId))) {
      return NextResponse.json({ error: 'No sos el profesor de esta materia' }, { status: 403 });
    }

    const { id: assignmentId } = await request.json();

    if (!assignmentId) {
      return NextResponse.json({ error: 'ID de tarea es requerido' }, { status: 400 });
    }

    const { data: existing } = await supabaseAdmin
      .from('assignments')
      .select('id')
      .eq('id', assignmentId)
      .eq('subject_id', subjectId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: 'Tarea no encontrada' }, { status: 404 });
    }

    // Primero las entregas (dependen de la tarea por clave foránea)
    const { error: subsError } = await supabaseAdmin
      .from('assignment_submissions')
      .delete()
      .eq('assignment_id', assignmentId);

    if (subsError) {
      console.error('Error deleting submissions:', subsError);
      return NextResponse.json({ error: 'Error al eliminar las entregas de la tarea' }, { status: 500 });
    }

    const { error } = await supabaseAdmin.from('assignments').delete().eq('id', assignmentId);

    if (error) {
      console.error('Error deleting assignment:', error);
      return NextResponse.json({ error: 'Error al eliminar la tarea' }, { status: 500 });
    }

    return NextResponse.json({ message: 'Tarea eliminada exitosamente' });
  } catch (error) {
    console.error('Error in DELETE /api/subjects/[id]/assignments:', error);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
