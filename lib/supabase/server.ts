import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseConfig } from "./config";
export async function createClient() {
  const config = supabaseConfig();
  if (!config) throw new Error("Supabase is not configured.");
  const jar = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (values) => {
        try {
          values.forEach(({ name, value, options }) =>
            jar.set(name, value, options),
          );
        } catch {
          /* Proxy refreshes cookies for Server Components. */
        }
      },
    },
  });
}
export async function verifiedAccount() {
  if (!supabaseConfig()) return null;
  const client = await createClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return null;
  return {
    id: data.user.id,
    email: data.user.email ?? "",
    name:
      typeof data.user.user_metadata?.full_name === "string"
        ? data.user.user_metadata.full_name
        : "",
  };
}

export async function googleSignInStatus(): Promise<
  "enabled" | "disabled" | "unavailable"
> {
  const config = supabaseConfig();
  if (!config) return "disabled";
  try {
    const response = await fetch(`${config.url}/auth/v1/settings`, {
      headers: { apikey: config.key },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return "unavailable";
    const settings = await response.json();
    return settings.external?.google === true ? "enabled" : "disabled";
  } catch {
    return "unavailable";
  }
}
