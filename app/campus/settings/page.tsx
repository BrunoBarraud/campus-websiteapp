import { redirect } from "next/navigation";

// La antigua página de "Configuración" era una lista de funciones planificadas.
// Todo lo administrativo vive ahora en el Panel admin.
export default function SettingsPage() {
  redirect("/campus/admin");
}
