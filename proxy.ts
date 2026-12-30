import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfig } from "@/lib/supabase/config";
import { appUrl, isBindingHost, privateHeaders } from "@/lib/supabase/request";
export async function proxy(request: NextRequest) {
  if (
    request.method === "GET" &&
    process.env.NEXT_PUBLIC_SITE_URL &&
    isBindingHost(request)
  ) {
    return NextResponse.redirect(
      appUrl(request, request.nextUrl.pathname + request.nextUrl.search),
      { status: 307, headers: privateHeaders },
    );
  }
  const config = supabaseConfig();
  if (!config) return NextResponse.next();
  let response = NextResponse.next({ request });
  const client = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (values, headers) => {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
      },
    },
  });
  await client.auth.getClaims();
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}
export const config = {
  matcher: ["/", "/login", "/auth/:path*", "/api/:path*"],
};
