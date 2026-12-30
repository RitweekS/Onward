import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseConfig } from "@/lib/supabase/config";
import { privateHeaders, sameOrigin, appUrl } from "@/lib/supabase/request";
export async function POST(request: Request) {
  if (!sameOrigin(request))
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403, headers: privateHeaders },
    );
  if (!supabaseConfig())
    return NextResponse.redirect(
      appUrl(request, "/login?error=configuration"),
      303,
    );
  const client = await createClient();
  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: appUrl(request, "/auth/callback").href,
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url)
    return NextResponse.redirect(appUrl(request, "/login?error=oauth"), 303);
  return NextResponse.redirect(data.url, {
    status: 303,
    headers: privateHeaders,
  });
}
