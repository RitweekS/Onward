import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { privateHeaders, sameOrigin } from "@/lib/supabase/request";
import { supabaseConfig } from "@/lib/supabase/config";
export async function POST(request: Request) {
  if (!sameOrigin(request))
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403, headers: privateHeaders },
    );
  if (supabaseConfig()) {
    const client = await createClient();
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error)
      return NextResponse.json(
        { error: "Sign-out failed. Please try again." },
        { status: 503, headers: privateHeaders },
      );
  }
  return NextResponse.json({ ok: true }, { headers: privateHeaders });
}
