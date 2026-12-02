import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabaseClient";
import { requireRole } from "@/app/lib/auth";
import {
  requireSession,
  canManageSubject,
  canViewSubject,
} from "@/app/lib/auth/routeGuards";
import { notifyUsers } from "@/app/lib/notifications/notify";

/**
 * Verifica que la tarea exista y pertenezca a la materia de la URL.
 * Evita que alguien combine una materia propia con una tarea de otra materia.
 */
async function assignmentBelongsToSubject(assignmentId: string, subjectId: string) {
  const { data } = await supabaseAdmin
    .from("assignments")
    .select("id")
    .eq("id", assignmentId)
    .eq("subject_id", subjectId)
    .maybeSingle();
  return !!data;
}

const normalizeSubmission = (submission: any) => {
  if (!submission) return submission;
  return {
    ...submission,
    content: submission.submission_text ?? "",
  };
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; assignmentId: string }> }
) {
  try {
    const guard = await requireSession(["admin", "teacher", "student"]);
    if (!guard.ok) return guard.response;
    const currentUser = guard.user;
    const { id: subjectId, assignmentId } = await params;

    if (!(await assignmentBelongsToSubject(assignmentId, subjectId))) {
      return NextResponse.json({ error: "Tarea no encontrada" }, { status: 404 });
    }

    if (currentUser.role === "student") {
      if (!(await canViewSubject(currentUser, subjectId))) {
        return NextResponse.json({ error: "No estás inscripto en esta materia" }, { status: 403 });
      }

      const { data: submission, error } = await supabaseAdmin
        .from("assignment_submissions")
        .select(
          `
          id,
          assignment_id,
          student_id,
          submission_text,
          file_url,
          file_name,
          submitted_at,
          score,
          feedback,
          status
        `
        )
        .eq("assignment_id", assignmentId)
        .eq("student_id", currentUser.id)
        .single();

      if (error && error.code !== "PGRST116") {
        return NextResponse.json(
          { error: "Error al obtener la entrega" },
          { status: 500 }
        );
      }

      return NextResponse.json(normalizeSubmission(submission || null));
    }

    // Profesor: solo puede ver las entregas de sus propias materias
    if (!(await canManageSubject(currentUser, subjectId))) {
      return NextResponse.json({ error: "No sos el profesor de esta materia" }, { status: 403 });
    }

    const { data: submissions, error } = await supabaseAdmin
      .from("assignment_submissions")
      .select(
        `
        id,
        assignment_id,
        student_id,
        submission_text,
        file_url,
        file_name,
        submitted_at,
        score,
        feedback,
        status,
        student:users!assignment_submissions_student_id_fkey(id, name, email, avatar_url)
      `
      )
      .eq("assignment_id", assignmentId)
      .order("submitted_at", { ascending: false });

    if (error) {
      return NextResponse.json(
        { error: "Error al obtener las entregas" },
        { status: 500 }
      );
    }

    return NextResponse.json((submissions || []).map(normalizeSubmission));
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Error interno del servidor";
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; assignmentId: string }> }
) {
  try {
    const currentUser = await requireRole(["student"]);
    const { id: subjectId, assignmentId } = await params;

    if (!(await canViewSubject({ id: currentUser.id, role: currentUser.role }, subjectId))) {
      return NextResponse.json({ error: "No estás inscripto en esta materia" }, { status: 403 });
    }

    const { data: assignment, error: assignmentError } = await supabaseAdmin
      .from("assignments")
      .select("id, due_date, is_active")
      .eq("id", assignmentId)
      .eq("subject_id", subjectId)
      .single();

    if (assignmentError || !assignment || !assignment.is_active) {
      return NextResponse.json(
        { error: "Tarea no encontrada o inactiva" },
        { status: 404 }
      );
    }

    const { data: existingSubmission, error: existingSubmissionError } =
      await supabaseAdmin
        .from("assignment_submissions")
        .select("id, file_url, file_name")
        .eq("assignment_id", assignmentId)
        .eq("student_id", currentUser.id)
        .single();

    if (existingSubmissionError && existingSubmissionError.code !== "PGRST116") {
      return NextResponse.json(
        { error: "Error al verificar la entrega existente" },
        { status: 500 }
      );
    }

    const contentType = request.headers.get("content-type") || "";
    let submissionText: string | null = null;
    let file: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      submissionText =
        (formData.get("submission_text") as string | null) ??
        (formData.get("content") as string | null);
      file = formData.get("file") as File | null;
    } else {
      const body = await request.json().catch(() => ({}));
      submissionText =
        typeof body?.submission_text === "string"
          ? body.submission_text
          : typeof body?.content === "string"
            ? body.content
            : null;
    }

    if ((!submissionText || submissionText.trim() === "") && (!file || file.size === 0)) {
      return NextResponse.json(
        { error: "Debes proporcionar contenido de texto o un archivo" },
        { status: 400 }
      );
    }

    let fileUrl: string | null = null;
    let fileName: string | null = null;

    if (file && file.size > 0) {
      try {
        const fileExtension = file.name.split(".").pop();
        const uniqueFileName = `${Date.now()}-${Math.random()
          .toString(36)
          .substring(2)}.${fileExtension}`;
        const filePath = `submissions/${assignmentId}/${currentUser.id}/${uniqueFileName}`;

        const arrayBuffer = await file.arrayBuffer();
        const buffer = new Uint8Array(arrayBuffer);

        const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
          .from("submission-files")
          .upload(filePath, buffer, {
            contentType: file.type,
            upsert: false,
          });

        if (uploadError) {
          return NextResponse.json(
            { error: "Error al subir el archivo" },
            { status: 500 }
          );
        }

        const { data: urlData } = supabaseAdmin.storage
          .from("submission-files")
          .getPublicUrl(uploadData.path);

        fileUrl = urlData.publicUrl;
        fileName = file.name;
      } catch {
        return NextResponse.json(
          { error: "Error al procesar el archivo" },
          { status: 500 }
        );
      }
    }

    const submissionData = {
      assignment_id: assignmentId,
      student_id: currentUser.id,
      submission_text: submissionText?.trim() || "",
      file_url: fileUrl ?? existingSubmission?.file_url ?? null,
      file_name: fileName ?? existingSubmission?.file_name ?? null,
      submitted_at: new Date().toISOString(),
      status: "submitted",
    };

    const operation = existingSubmission
      ? supabaseAdmin
          .from("assignment_submissions")
          .update(submissionData)
          .eq("id", existingSubmission.id)
          .select("*")
          .single()
      : supabaseAdmin
          .from("assignment_submissions")
          .insert([submissionData])
          .select("*")
          .single();

    const { data, error } = await operation;

    if (error || !data) {
      return NextResponse.json(
        { error: "Error al guardar la entrega" },
        { status: 500 }
      );
    }

    return NextResponse.json(normalizeSubmission(data), { status: 201 });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Error interno del servidor";
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; assignmentId: string }> }
) {
  try {
    const guard = await requireSession(["admin", "teacher"]);
    if (!guard.ok) return guard.response;
    const { id: subjectId, assignmentId } = await params;

    // Solo el profesor de la materia (o un admin) puede calificar
    if (!(await canManageSubject(guard.user, subjectId))) {
      return NextResponse.json({ error: "No sos el profesor de esta materia" }, { status: 403 });
    }

    if (!(await assignmentBelongsToSubject(assignmentId, subjectId))) {
      return NextResponse.json({ error: "Tarea no encontrada" }, { status: 404 });
    }

    const { submission_id, score: rawScore, feedback } = await request.json();
    const score =
      rawScore === null || rawScore === undefined || rawScore === "" ? null : Number(rawScore);

    if (score !== null && !Number.isFinite(score)) {
      return NextResponse.json({ error: "La calificación debe ser un número" }, { status: 400 });
    }

    if (!submission_id) {
      return NextResponse.json(
        { error: "ID de entrega es requerido" },
        { status: 400 }
      );
    }

    const { data: assignmentInfo, error: assignmentInfoError } =
      await supabaseAdmin
        .from("assignments")
        .select("max_score, title")
        .eq("id", assignmentId)
        .single();

    if (assignmentInfoError || !assignmentInfo) {
      return NextResponse.json(
        { error: "Tarea no encontrada" },
        { status: 404 }
      );
    }

    const { data: submission, error: submissionError } = await supabaseAdmin
      .from("assignment_submissions")
      .select("id, assignment_id")
      .eq("id", submission_id)
      .eq("assignment_id", assignmentId)
      .single();

    if (submissionError || !submission) {
      return NextResponse.json(
        { error: "Entrega no encontrada" },
        { status: 404 }
      );
    }

    const maxScore = assignmentInfo.max_score;
    if (score !== null && maxScore && (score < 0 || score > maxScore)) {
      return NextResponse.json(
        { error: `La calificación debe estar entre 0 y ${maxScore}` },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("assignment_submissions")
      .update({
        score,
        feedback: feedback || null,
      })
      .eq("id", submission_id)
      .select(
        `
        id,
        assignment_id,
        student_id,
        submission_text,
        submitted_at,
        score,
        feedback,
        student:users!assignment_submissions_student_id_fkey(id, name, email)
      `
      )
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Error al calificar la entrega" },
        { status: 500 }
      );
    }

    // Avisarle al alumno que ya tiene nota
    if (score !== null && data?.student_id) {
      const comment = feedback ? ` · "${String(feedback).slice(0, 100)}"` : "";
      await notifyUsers({
        userIds: [data.student_id],
        senderId: guard.user.id,
        kind: "task_graded",
        title: `Te calificaron "${assignmentInfo.title}"`,
        message: `Nota: ${score}${maxScore ? `/${maxScore}` : ""}${comment}`,
        actionUrl: `/campus/student/subjects/${subjectId}/assignments`,
      });
    }

    return NextResponse.json(normalizeSubmission(data));
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Error interno del servidor";
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
