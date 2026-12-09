"use client";
import { useRef, useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { clearAdminCache } from "@/lib/admin/cache-events";

export function SignOut({ label = "Đăng xuất" }: { label?: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  return <div className="sign-out-control">
    <button type="button" className="text-link" disabled={pending} onClick={async () => {
      if (lock.current) return;
      lock.current = true;
      setPending(true); setError("");
      try {
        const { error } = await createBrowserSupabase().auth.signOut({ scope: "local" });
        if (error) throw error;
        clearAdminCache();
        // A document navigation discards all private React/router state, keeping the guest cart.
        window.location.replace("/");
      } catch {
        setError("Chưa thể đăng xuất. Vui lòng thử lại.");
        setPending(false); lock.current = false;
      }
    }}>{pending ? "Đang đăng xuất…" : label}</button>
    {error ? <p className="field-error" role="alert">{error}</p> : null}
  </div>;
}
