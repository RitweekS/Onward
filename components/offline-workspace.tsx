"use client";
import { useEffect, useState } from "react";
import Planner from "./planner";
import type { Account } from "@/lib/sync/types";
import { supabaseConfig } from "@/lib/supabase/config";
export default function OfflineWorkspace() {
  const [account, setAccount] = useState<Account | null>(null),
    [ready, setReady] = useState(false),
    [guest, setGuest] = useState(false);
  useEffect(() => {
    if (navigator.onLine) {
      window.location.replace("/");
      return;
    }
    try {
      const local = localStorage.getItem("onward:workspace-mode") === "local";
      setGuest(local);
      const saved = local
        ? null
        : localStorage.getItem("onward:offline-account");
      if (saved) {
        const value = JSON.parse(saved);
        if (
          typeof value.id === "string" &&
          typeof value.email === "string" &&
          typeof value.name === "string"
        )
          setAccount(value);
      }
    } catch {}
    setReady(true);
  }, []);
  if (!ready)
    return (
      <div className="loading">
        <h2>Opening your offline workspace…</h2>
      </div>
    );
  if (supabaseConfig() && !account && !guest)
    return (
      <div className="loading">
        <h2>Connect to sign in.</h2>
        <p>
          Open Onward online once to make your account available on this device.
        </p>
        <a className="primary" href="/">
          Try again
        </a>
      </div>
    );
  return <Planner account={account} offlineOnly />;
}
