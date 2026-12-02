import { redirect } from "next/navigation";

// Esta pantalla simulaba guardar ajustes que no se usaban en ningún lado; se retiró.
export default function GeneralSettingsPage() {
  redirect("/campus/admin");
}
