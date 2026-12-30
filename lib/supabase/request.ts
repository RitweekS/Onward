export const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};

/** Next.js may use its listening address in request.url. OAuth must use the public origin. */
export function appOrigin(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const origin = new URL(configured || request.url);
  if (!["http:", "https:"].includes(origin.protocol))
    throw new Error("Invalid application URL.");
  return origin.origin;
}

export function appUrl(request: Request, path: string): URL {
  if (!path.startsWith("/") || path.startsWith("//"))
    throw new Error("Expected an application-relative path.");
  const origin = appOrigin(request);
  const url = new URL(path, origin);
  if (url.origin !== origin)
    throw new Error("External redirects are not allowed.");
  return url;
}

export function isBindingHost(request: Request): boolean {
  // Inspect the browser-facing Host, not request.url, which may contain 0.0.0.0 internally.
  const host = request.headers.get("host");
  if (!host) return false;
  try {
    return ["0.0.0.0", "[::]"].includes(new URL(`http://${host}`).hostname);
  } catch {
    return false;
  }
}

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin !== null && origin === appOrigin(request);
}
