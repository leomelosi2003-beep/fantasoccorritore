"use client";
// Avviso una tantum ai giocatori già iscritti: informativa privacy e regolamento da leggere e accettare (versione in lib/legal.ts).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { PRIVACY_VERSION } from "@/lib/legal";

export default function PrivacyNotice() {
  const [show, setShow] = useState(false);
  const path = usePathname();

  useEffect(() => {
    let stop = false;
    try { if (localStorage.getItem("fs_privacy_ok") === PRIVACY_VERSION) return; } catch { /* */ }
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session || stop) return;
      const r = await supabase.rpc("my_privacy_status");
      const v: string[] = r.data?.versions ?? [];
      if (r.error) return;
      if (v.includes(PRIVACY_VERSION)) { try { localStorage.setItem("fs_privacy_ok", PRIVACY_VERSION); } catch { /* */ } return; }
      if (!stop) setShow(true);
    });
    return () => { stop = true; };
  }, []);

  if (!show || path === "/privacy" || path === "/termini" || path === "/login") return null;
  async function accept() {
    await supabase.rpc("accept_privacy", { p_version: PRIVACY_VERSION });
    try { localStorage.setItem("fs_privacy_ok", PRIVACY_VERSION); } catch { /* */ }
    setShow(false);
  }
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 59000, background: "rgba(8,15,30,.6)", display: "grid", placeItems: "center", padding: 16 }}>
      <div role="dialog" aria-modal="true" style={{ width: "min(420px,100%)", background: "#fff", borderRadius: 22, padding: 22, fontFamily: "system-ui, sans-serif", color: "#0B1B33", boxShadow: "0 30px 80px rgba(0,0,0,.4)" }}>
        <div style={{ fontSize: 34 }}>🔒</div>
        <h2 style={{ margin: "6px 0 8px", fontSize: 20 }}>Privacy e regolamento</h2>
        <p style={{ margin: 0, lineHeight: 1.5, fontSize: 14.5, color: "#334155" }}>
          Abbiamo scritto l&apos;<Link href="/privacy" style={{ color: "#2563EB", fontWeight: 700 }}>informativa privacy</Link> e
          il <Link href="/termini" style={{ color: "#2563EB", fontWeight: 700 }}>regolamento del gioco</Link>: dicono quali dati raccogliamo
          (solo email e dati di gioco), come proteggerli e le regole per giocare insieme. Dalla pagina Privacy puoi anche scaricare i tuoi dati o chiudere l&apos;account.
        </p>
        <button onClick={accept} style={{ marginTop: 16, width: "100%", border: 0, borderRadius: 14, padding: 12, fontWeight: 800, fontSize: 15, color: "#fff", background: "#2563EB", cursor: "pointer" }}>
          Ho letto e accetto
        </button>
      </div>
    </div>
  );
}
