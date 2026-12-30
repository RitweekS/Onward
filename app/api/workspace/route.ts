import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseConfig } from "@/lib/supabase/config";
import { privateHeaders, sameOrigin } from "@/lib/supabase/request";
import { changesSchema } from "@/lib/sync/schema";
export const dynamic = "force-dynamic";
async function authenticatedClient() {
  if (!supabaseConfig()) return null;
  const client = await createClient();
  const { data, error } = await client.auth.getUser();
  return error || !data.user ? null : { client, user: data.user };
}
export async function GET() {
  const auth = await authenticatedClient();
  if (!auth)
    return NextResponse.json(
      { error: "Sign in to access your workspace." },
      { status: 401, headers: privateHeaders },
    );
  const records = [];
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await auth.client
      .from("onward_records")
      .select("kind,record_id,value,deleted,version,updated_at")
      .eq("user_id", auth.user.id)
      .order("kind")
      .order("record_id")
      .range(from, from + 999);
    if (error)
      return NextResponse.json(
        {
          error:
            "Cloud storage is unavailable. Check that the database migration has been applied.",
        },
        { status: 503, headers: privateHeaders },
      );
    records.push(
      ...data.map(({ record_id, ...r }) => ({ ...r, id: record_id })),
    );
    if (data.length < 1000)
      return NextResponse.json(
        { userId: auth.user.id, records },
        { headers: privateHeaders },
      );
  }
  return NextResponse.json(
    {
      error:
        "Workspace is too large to load in one request. Export and contact support.",
    },
    { status: 413, headers: privateHeaders },
  );
}
export async function POST(request: Request) {
  if (!sameOrigin(request))
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403, headers: privateHeaders },
    );
  const auth = await authenticatedClient();
  if (!auth)
    return NextResponse.json(
      { error: "Sign in to save your workspace." },
      { status: 401, headers: privateHeaders },
    );
  if (!request.headers.get("content-type")?.includes("application/json"))
    return NextResponse.json(
      { error: "Expected JSON." },
      { status: 415, headers: privateHeaders },
    );
  const limit = 2_500_000;
  if (Number(request.headers.get("content-length") ?? 0) > limit)
    return NextResponse.json(
      { error: "Upload is too large." },
      { status: 413, headers: privateHeaders },
    );
  let parsed;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).length > limit)
      return NextResponse.json(
        { error: "Upload is too large." },
        { status: 413, headers: privateHeaders },
      );
    parsed = changesSchema.safeParse(JSON.parse(text));
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON." },
      { status: 400, headers: privateHeaders },
    );
  }
  if (!parsed.success)
    return NextResponse.json(
      { error: "Invalid workspace changes." },
      { status: 400, headers: privateHeaders },
    );
  const { data, error } = await auth.client.rpc("onward_apply_changes", {
    changes: parsed.data.changes,
  });
  if (error)
    return NextResponse.json(
      { error: "Could not save changes. Check database setup and try again." },
      { status: 503, headers: privateHeaders },
    );
  return NextResponse.json(
    { userId: auth.user.id, ...data },
    { status: data.ok ? 200 : 409, headers: privateHeaders },
  );
}
