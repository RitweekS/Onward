import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseConfig } from "@/lib/supabase/config";
import { privateHeaders, appUrl } from "@/lib/supabase/request";
export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code");
  if (code && supabaseConfig()) {
    const client = await createClient();
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (!error)
      return NextResponse.redirect(appUrl(request, "/"), {
        status: 303,
        headers: privateHeaders,
      });
  }
  return NextResponse.redirect(appUrl(request, "/login?error=oauth"), {
    status: 303,
    headers: privateHeaders,
  });
}
