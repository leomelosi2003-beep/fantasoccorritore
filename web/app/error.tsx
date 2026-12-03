"use client";
// Se una pagina si rompe: messaggio chiaro invece di "Application error", e l'errore viene registrato per poterlo correggere.
import { useEffect } from "react";
import { supabase } from "@/lib/supabase";

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    try {
      supabase.rpc("log_client_error", { p_page: location.pathname, p_message: error?.message ?? String(error),
        p_stack: (error?.stack ?? "") + (error?.digest ? `\ndigest ${error.digest}` : ""), p_agent: navigator.userAgent }).then(() => {});
    } catch { /* niente */ }
  }, [error]);
  return (
    <div style={{ minHeight: "70vh", display: "grid", placeItems: "center", padding: 24, textAlign: "center", fontFamily: "inherit" }}>
      <div style={{ maxWidth: 380 }}>
        <div style={{ fontSize: 54 }}>🚑💨</div>
        <h2 style={{ margin: "8px 0", color: "#13294B" }}>Ops, questa pagina si è inceppata</h2>
        <p style={{ color: "#475569", margin: "0 0 16px" }}>Ho segnalato il problema. Riprova: di solito basta.</p>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          <button onClick={() => reset()} style={{ border: "none", borderRadius: 12, padding: "11px 18px", fontWeight: 800, background: "#1D4ED8", color: "#fff", cursor: "pointer" }}>↻ Riprova</button>
          <button onClick={() => { location.href = "/"; }} style={{ border: "none", borderRadius: 12, padding: "11px 18px", fontWeight: 800, background: "#E2E8F0", color: "#13294B", cursor: "pointer" }}>🗺️ Torna alla mappa</button>
        </div>
      </div>
    </div>
  );
}
