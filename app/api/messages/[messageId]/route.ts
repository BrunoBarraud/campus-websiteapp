import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabaseClient";
import { requireSession, isConversationParticipant } from "@/app/lib/auth/routeGuards";

// GET: Obtener mensaje por ID (solo participantes de la conversación)
export async function GET(_request: NextRequest, context: { params: Promise<{ messageId: string }> }) {
  const guard = await requireSession();
  if (!guard.ok) return guard.response;

  const { messageId } = await context.params;
  const { data, error } = await supabaseAdmin
    .from("messages")
    .select("*")
    .eq("id", messageId)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Mensaje no encontrado" }, { status: 404 });
  }

  if (!(await isConversationParticipant(guard.user, data.conversation_id))) {
    return NextResponse.json({ error: "No tenés acceso a este mensaje" }, { status: 403 });
  }

  return NextResponse.json(data);
}

// PATCH: Editar mensaje (redirige a /edit)
export async function PATCH() {
  return NextResponse.json({ error: "Usa /edit para editar mensajes" }, { status: 400 });
}

// DELETE: Eliminar mensaje (redirige a /delete)
export async function DELETE() {
  return NextResponse.json({ error: "Usa /delete para eliminar mensajes" }, { status: 400 });
}
