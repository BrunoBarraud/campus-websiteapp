import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabaseClient";
import {
  requireSession,
  canManageSubject,
  canViewSubject,
} from "@/app/lib/auth/routeGuards";
import { v4 as uuidv4 } from "uuid";
import { getUnitSections } from "@/app/lib/subjects/unitSections";
import { notifySubjectStudents, formatDue, displayName } from "@/app/lib/notifications/notify";

// Devuelve el subject_id de la unidad (o null si no existe)
async function getUnitSubjectId(unitId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("subject_units")
    .select("subject_id")
    .eq("id", unitId)
    .maybeSingle();
  return data?.subject_id ?? null;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ unitId: string }> }
) {
  try {
    const guard = await requireSession();
    if (!guard.ok) return guard.response;

    const { unitId } = await context.params;
    if (!unitId) {
      return NextResponse.json(
        { error: "Falta el ID de la unidad" },
        { status: 400 }
      );
    }

    const subjectId = await getUnitSubjectId(unitId);
    if (!subjectId) {
      return NextResponse.json({ error: "Unidad no encontrada" }, { status: 404 });
    }

    // Solo quien tiene acceso a la materia (profe, alumno inscripto, admin o directivo)
    if (guard.user.role !== "admin_director" && !(await canViewSubject(guard.user, subjectId))) {
      return NextResponse.json({ error: "No tenés acceso a esta materia" }, { status: 403 });
    }

    const sections = await getUnitSections(unitId);
    return NextResponse.json(sections);
  } catch (error) {
    console.error("Error interno del servidor en GET:", error);
    return NextResponse.json(
      { error: "Error interno del servidor" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ unitId: string }> }
) {
  try {
    const guard = await requireSession(["teacher", "admin"]);
    if (!guard.ok) return guard.response;
    const user = guard.user;
    const { unitId } = await context.params;

    if (!unitId) {
      return NextResponse.json(
        { error: "Falta el ID de la unidad" },
        { status: 400 }
      );
    }

    const { data: unitData, error: unitError } = await supabaseAdmin
      .from("subject_units")
      .select("subject_id, title, is_visible")
      .eq("id", unitId)
      .single();

    if (unitError || !unitData) {
      return NextResponse.json(
        { error: "Unidad no encontrada" },
        { status: 404 }
      );
    }

    // Solo el profesor de la materia (o un admin) puede agregar contenido
    if (!(await canManageSubject(user, unitData.subject_id))) {
      return NextResponse.json(
        { error: "No sos el profesor de esta materia" },
        { status: 403 }
      );
    }

    const formData = await request.formData();

    const title = formData.get("title") as string;
    const content_type = formData.get("content_type") as string;
    const content = formData.get("content") as string;
    const file = formData.get("file") as File | null;

    if (!title || !content_type) {
      return NextResponse.json(
        { error: "Faltan campos requeridos (título, tipo de contenido)" },
        { status: 400 }
      );
    }

    const allowedContentTypes = ["assignment", "document", "video", "link"];
    if (!allowedContentTypes.includes(content_type)) {
      return NextResponse.json(
        { error: "Tipo de contenido no válido" },
        { status: 400 }
      );
    }

    // Validar la fecha ANTES de subir archivos o insertar, para no dejar contenido huérfano
    if (content_type === "assignment") {
      const dueDateRaw = formData.get("due_date") as string | null;
      if (dueDateRaw && new Date(dueDateRaw) < new Date()) {
        return NextResponse.json(
          { error: "La fecha de vencimiento no puede ser anterior a la fecha actual" },
          { status: 400 }
        );
      }
    }

    let file_url = null;
    let file_name = null;

    if (file) {
      const bucket = content_type === "assignment" ? "assignment-files" : "documents";
      const sanitizedFileName = file.name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, "_")
        .replace(/[^a-zA-Z0-9_.\-]/g, "");
      const filePath = `subject_content/${unitId}/${uuidv4()}-${sanitizedFileName}`;

      const { error: uploadError } = await supabaseAdmin.storage
        .from(bucket)
        .upload(filePath, file);

      if (uploadError) {
        return NextResponse.json(
          { error: "Error al subir el archivo", detalle: uploadError.message },
          { status: 500 }
        );
      }

      const { data: publicUrlData } = supabaseAdmin.storage
        .from(bucket)
        .getPublicUrl(filePath);

      file_url = publicUrlData.publicUrl;
      file_name = file.name;
    }

    const { data: newContent, error: insertError } = await supabaseAdmin
      .from("subject_content")
      .insert({
        subject_id: unitData.subject_id,
        unit_id: unitId,
        title,
        content_type,
        content,
        file_url,
        file_name,
        created_by: user.id,
      })
      .select()
      .single();

    if (insertError) {
      return NextResponse.json(
        {
          error: "Error al crear el contenido en la base de datos",
          detalle: insertError.message,
        },
        { status: 500 }
      );
    }

    if (content_type === "assignment") {
      const due_date = formData.get("due_date") as string | null;
      const is_active = formData.get("is_active") === "true";

      const { error: assignmentError } = await supabaseAdmin
        .from("assignments")
        .insert({
          title,
          description: content,
          subject_id: unitData.subject_id,
          unit_id: unitId,
          created_by: user.id,
          is_active,
          due_date,
          subject_content_id: newContent.id,
        });

      if (assignmentError) {
        // Deshacer el contenido recién creado para no dejarlo huérfano
        await supabaseAdmin.from("subject_content").delete().eq("id", newContent.id);
        return NextResponse.json(
          {
            error: "No se pudo crear la tarea asociada.",
            detalle: assignmentError.message,
          },
          { status: 500 }
        );
      }
    }

    if (!newContent) {
      return NextResponse.json(
        { error: "Contenido creado pero no se pudo recuperar la información." },
        { status: 500 }
      );
    }

    // Avisar a los alumnos, salvo que la unidad esté oculta o la tarea sin publicar
    const isAssignment = content_type === "assignment";
    const published = !isAssignment || formData.get("is_active") === "true";
    if (unitData.is_visible !== false && published) {
      const subjectId = unitData.subject_id as string;
      const unitTitle = (unitData as any).title || "una unidad";
      const dueRaw = formData.get("due_date") as string | null;
      await notifySubjectStudents({
        subjectId,
        senderId: user.id,
        kind: isAssignment ? "task_created" : "section_created",
        actionUrl: isAssignment
          ? `/campus/student/subjects/${subjectId}/assignments`
          : `/campus/student/subjects/${subjectId}`,
        build: (subjectName) =>
          isAssignment
            ? {
                title: `Nueva tarea en ${subjectName}`,
                message: `"${title}" en ${unitTitle}${dueRaw ? ` · vence el ${formatDue(dueRaw)}` : ""}`,
              }
            : {
                title: `Nuevo material en ${subjectName}`,
                message: `${displayName(user.name)} subió "${title}" en ${unitTitle}`,
              },
      });
    }

    return NextResponse.json(newContent, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: "Error interno del servidor", detalle: error?.message },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ unitId: string }> }
) {
  try {
    const guard = await requireSession(["teacher", "admin"]);
    if (!guard.ok) return guard.response;
    const { unitId } = await context.params;
    const { searchParams } = new URL(request.url);
    const subjectContentId = searchParams.get("assignmentId");

    if (!unitId || !subjectContentId) {
      return NextResponse.json(
        { error: "Faltan parámetros unitId o assignmentId" },
        { status: 400 }
      );
    }

    const subjectId = await getUnitSubjectId(unitId);
    if (!subjectId || !(await canManageSubject(guard.user, subjectId))) {
      return NextResponse.json(
        { error: "No sos el profesor de esta materia" },
        { status: 403 }
      );
    }

    // El contenido tiene que pertenecer a esta unidad
    const { data: contentData, error: contentFetchError } = await supabaseAdmin
      .from("subject_content")
      .select("id, content_type")
      .eq("id", subjectContentId)
      .eq("unit_id", unitId)
      .single();

    if (contentFetchError || !contentData) {
      return NextResponse.json(
        { error: "Contenido no encontrado" },
        { status: 404 }
      );
    }

    if (contentData.content_type === "assignment") {
      // Primero las entregas de esa tarea (dependen de ella por clave foránea)
      const { data: linkedAssignments } = await supabaseAdmin
        .from("assignments")
        .select("id")
        .eq("subject_content_id", subjectContentId);

      const linkedIds = (linkedAssignments || []).map((a: { id: string }) => a.id);
      if (linkedIds.length > 0) {
        await supabaseAdmin
          .from("assignment_submissions")
          .delete()
          .in("assignment_id", linkedIds);
      }

      const { error: assignmentDeleteError } = await supabaseAdmin
        .from("assignments")
        .delete()
        .eq("subject_content_id", subjectContentId);

      if (assignmentDeleteError) {
        return NextResponse.json(
          { error: assignmentDeleteError.message || "Error al eliminar la tarea" },
          { status: 500 }
        );
      }
    }

    const { error: contentDeleteError } = await supabaseAdmin
      .from("subject_content")
      .delete()
      .eq("id", subjectContentId);

    if (contentDeleteError) {
      return NextResponse.json(
        { error: contentDeleteError.message || "Error al eliminar el contenido" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE Error: Error interno del servidor", error);
    return NextResponse.json(
      { error: "Error interno del servidor" },
      { status: 500 }
    );
  }
}
