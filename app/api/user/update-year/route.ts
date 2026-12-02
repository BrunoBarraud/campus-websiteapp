import { NextResponse } from 'next/server';

// Endpoint retirado: el año y la división se cargan una sola vez desde el perfil
// (/api/user/profile), que bloquea cambios posteriores. Este endpoint permitía
// cambiar de año en cualquier momento y auto-inscribirse en materias de otro curso.
export async function POST() {
  return NextResponse.json(
    { error: 'Este endpoint ya no está disponible. El año se configura desde el perfil.' },
    { status: 410 }
  );
}
