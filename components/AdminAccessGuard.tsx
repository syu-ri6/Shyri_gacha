"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";

export default function AdminAccessGuard({ children }: { children: React.ReactNode }) {
  const supabase = getSupabase();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setChecking(false);
      return;
    }

    let alive = true;
    const verify = async (accessToken?: string) => {
      setChecking(true);
      if (!accessToken) {
        if (alive) {
          setAllowed(false);
          setChecking(false);
        }
        return;
      }

      const { data, error } = await supabase.rpc("shuri_is_gift_mission_admin");
      if (alive) {
        setAllowed(!error && data === true);
        setChecking(false);
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      void verify(data.session?.access_token);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => void verify(session?.access_token), 0);
    });

    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  if (checking) {
    return <main className="admin-page"><section className="admin-panel">管理者権限を確認しています…</section></main>;
  }

  if (!allowed) {
    return (
      <main className="admin-page">
        <section className="admin-panel">
          <h1>このページは管理者専用です</h1>
          <p className="muted">管理者アカウントでログインしてください。</p>
          <Link href="/" className="btn">ホームへ戻る</Link>
        </section>
      </main>
    );
  }

  return <>{children}</>;
}
