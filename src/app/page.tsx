import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Get9Landing from "@/components/Get9Landing";

export default async function Home() {
  const cookieStore = await cookies();
  const session = cookieStore.get("__session")?.value;

  if (session) {
    redirect("/home");
  }

  return <Get9Landing />;
}
