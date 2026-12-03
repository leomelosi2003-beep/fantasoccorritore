"use client";
// Errore che rompe tutto il sito: pagina di emergenza (con registrazione dell'errore).
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    try {
      const url = (process.env.NEXT_PUBLIC_SUPABASE_URL === "same-origin" ? "/sb" : process.env.NEXT_PUBLIC_SUPABASE_URL) + "/rest/v1/rpc/log_client_error";
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
      fetch(url, { method: "POST", headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
        body: JSON.stringify({ p_page: location.pathname + " (globale)", p_message: error?.message ?? String(error), p_stack: error?.stack ?? "", p_agent: navigator.userAgent }) }).catch(() => {});
    } catch { /* niente */ }
  }, [error]);
  return (
    <html lang="it"><body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#0B1226", color: "#fff" }}>
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
        <div style={{ maxWidth: 380 }}>
          <div style={{ fontSize: 54 }}>🚑💨</div>
          <h2 style={{ margin: "8px 0" }}>Ops, il gioco si è inceppato</h2>
          <p style={{ opacity: .85, margin: "0 0 16px" }}>Ho segnalato il problema. Riprova: di solito basta.</p>
          <button onClick={() => { try { reset(); } catch { location.reload(); } }} style={{ border: "none", borderRadius: 12, padding: "11px 18px", fontWeight: 800, background: "#fff", color: "#1E3A8A", cursor: "pointer" }}>↻ Riprova</button>
        </div>
      </div>
    </body></html>
  );
}
