import { supabaseAdmin } from '@/app/lib/supabaseClient';

/**
 * Sincroniza las inscripciones de una materia con los alumnos de su curso.
 *
 * Regla (la misma que usa el perfil del alumno al elegir año/división):
 * - Materia con división (ej: 3° A) → alumnos activos de 3° año, división A.
 * - Materia sin división (ej: 5° año) → todos los alumnos activos de ese año.
 *
 * Inscribe a los alumnos que correspondan y, si `removeOthers` es true, da de baja
 * a los que ya no corresponden (por ejemplo, si el admin cambió el año de la materia).
 */
export async function syncSubjectEnrollments(options: {
  subjectId: string;
  year: number;
  division?: string | null;
  schoolId?: string | null;
  removeOthers?: boolean;
}) {
  const { subjectId, year, division, schoolId, removeOthers = false } = options;

  let studentsQuery = supabaseAdmin
    .from('users')
    .select('id')
    .eq('role', 'student')
    .eq('is_active', true)
    .eq('year', year);

  if (division) studentsQuery = studentsQuery.eq('division', division);
  if (schoolId) studentsQuery = studentsQuery.eq('school_id', schoolId);

  const { data: students, error } = await studentsQuery;
  if (error) throw error;

  const studentIds = (students || []).map((s: { id: string }) => s.id);

  if (removeOthers) {
    const { data: current } = await supabaseAdmin
      .from('student_subjects')
      .select('student_id')
      .eq('subject_id', subjectId);

    const toRemove = (current || [])
      .map((row: { student_id: string }) => row.student_id)
      .filter((id: string) => !studentIds.includes(id));

    if (toRemove.length > 0) {
      await supabaseAdmin
        .from('student_subjects')
        .delete()
        .eq('subject_id', subjectId)
        .in('student_id', toRemove);
    }
  }

  if (studentIds.length > 0) {
    const { error: upsertError } = await supabaseAdmin
      .from('student_subjects')
      .upsert(
        studentIds.map((studentId: string) => ({ student_id: studentId, subject_id: subjectId })),
        { onConflict: 'student_id,subject_id', ignoreDuplicates: true }
      );
    if (upsertError) throw upsertError;
  }

  return { enrolled: studentIds.length };
}
