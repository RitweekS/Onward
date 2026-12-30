import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CalendarDays, Flag, ShieldCheck } from "lucide-react";
import { verifiedAccount, googleSignInStatus } from "@/lib/supabase/server";
import { supabaseConfig } from "@/lib/supabase/config";
export const dynamic = "force-dynamic";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await verifiedAccount()) redirect("/");
  const configured = !!supabaseConfig(),
    error = (await searchParams).error;
  const googleStatus = await googleSignInStatus();
  return (
    <main className="auth-shell">
      <section className="auth-story">
        <Link href="/" className="brand">
          <span className="brand-mark">↗</span>onward.
        </Link>
        <div>
          <span className="eyebrow">YOUR PLANS, WHEREVER YOU ARE</span>
          <h1>
            A little closer,
            <br />
            <em>every day.</em>
          </h1>
          <p>
            Your resolutions, daily tasks, and learning notes.
            <br />
            Pick up where you left off on any device.
          </p>
          <div className="auth-features">
            <span>
              <Flag size={18} />
              Your yearly direction
            </span>
            <span>
              <CalendarDays size={18} />
              Your daily plans
            </span>
          </div>
        </div>
        <span className="auth-story-footer">Small steps. Your own pace.</span>
      </section>
      <section className="auth-form">
        <span className="eyebrow">WELCOME TO ONWARD</span>
        <h2>Make yourself at home.</h2>
        <p>
          Sign in to save your plans and access them on your phone or computer.
        </p>
        {error && (
          <div className="auth-message" role="alert">
            {error === "configuration"
              ? "Account sign-in is not configured yet."
              : "Google sign-in did not finish. Please try again."}
          </div>
        )}
        {!configured && (
          <div className="auth-message">
            Google sign-in will be available after the Supabase connection is
            configured. Your local workspace is still available.
          </div>
        )}
        {configured && googleStatus !== "enabled" && (
          <div className="auth-message">
            {googleStatus === "disabled"
              ? "The database is connected. Google sign-in still needs to be enabled in the Supabase dashboard."
              : "Google sign-in is temporarily unavailable. Please try again shortly."}
          </div>
        )}
        <form action="/auth/sign-in" method="post">
          <button
            className="google-button"
            type="submit"
            disabled={!configured || googleStatus !== "enabled"}
          >
            <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M21.6 12.2c0-.7-.1-1.5-.2-2.2H12v4.3h5.4a4.6 4.6 0 0 1-2 3v2.5h3.3c1.9-1.8 2.9-4.4 2.9-7.6Z"
              />
              <path
                fill="#34A853"
                d="M12 22c2.7 0 5-.9 6.7-2.5l-3.3-2.6c-.9.6-2 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2H2.9v2.6A10 10 0 0 0 12 22Z"
              />
              <path
                fill="#FBBC05"
                d="M6.3 13.7a6 6 0 0 1 0-3.4V7.7H2.9a10 10 0 0 0 0 8.6l3.4-2.6Z"
              />
              <path
                fill="#EA4335"
                d="M12 6.1c1.5 0 2.8.5 3.9 1.5L18.8 4A9.7 9.7 0 0 0 12 2a10 10 0 0 0-9.1 5.7l3.4 2.6C7.1 7.9 9.4 6.1 12 6.1Z"
              />
            </svg>
            Continue with Google
            <ArrowRight size={16} />
          </button>
        </form>
        <div className="auth-note">
          <ShieldCheck size={17} />
          <span>
            Your account keeps your plans separate from everyone else’s.
          </span>
        </div>
        {!configured && (
          <Link href="/" className="text-button">
            Return to my local workspace <ArrowRight size={14} />
          </Link>
        )}
        {configured && (
          <Link href="/local" className="text-button">
            Continue on this device <ArrowRight size={14} />
          </Link>
        )}
        <p className="caption">
          No password to create. You choose your display name inside the app.
        </p>
      </section>
    </main>
  );
}
