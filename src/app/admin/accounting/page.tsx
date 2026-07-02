import { redirect } from "next/navigation";

export default function AdminAccountingRedirect() {
  redirect("/admin?tab=accounting");
}
