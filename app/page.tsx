import { redirect } from "next/navigation";
import Planner from "@/components/planner";
import { verifiedAccount } from "@/lib/supabase/server";
import { supabaseConfig } from "@/lib/supabase/config";
export const dynamic = "force-dynamic";
export default async function Page() {
  const account = await verifiedAccount();
  if (supabaseConfig() && !account) redirect("/login");
  return <Planner account={account} />;
}
