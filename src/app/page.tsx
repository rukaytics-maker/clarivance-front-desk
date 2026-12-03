import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getSessionUser } from "@/lib/auth";

export default async function Home() {
  await connection();
  if (!isSupabaseConfigured) redirect("/setup");
  const user = await getSessionUser();
  redirect(user ? "/dashboard" : "/login");
}
