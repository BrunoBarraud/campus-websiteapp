"use client";

import { SessionProvider } from "next-auth/react";
import { useEffect, useState } from "react";

export function NextAuthProvider({ children }: { children: React.ReactNode }) {
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  if (!hasMounted) {
    return null;
  }

  // No volver a pedir la sesión cada vez que la pestaña recupera el foco:
  // cada refetch crea un objeto `session` nuevo y todas las páginas que
  // dependen de él volvían a cargar sus datos (spinner + se cerraban las unidades).
  return (
    <SessionProvider refetchOnWindowFocus={false} refetchInterval={0}>
      {children}
    </SessionProvider>
  );
}
