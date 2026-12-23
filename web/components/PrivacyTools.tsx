"use client";
// Diritti del giocatore (GDPR artt. 15, 17, 20): scarica i miei dati, chiedi la cancellazione dell'account.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { gameConfirm } from "@/lib/confirm";

export default function PrivacyTools() {
  const [logged, setLogged] = useState<boolean | null>(null);
  const [requested, setRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setLogged(!!data.session);
      if (data.session) {
        const r = await supabase.rpc("my_privacy_status");
        if (r.data?.deletion_requested) setRequested(true);
      }
    });
  }, []);

  async function exportData() {
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.rpc("my_data_export");
    setBusy(false);
    if (error) { setMsg("Non sono riuscito a preparare il file, riprova tra poco."); return; }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `fantasoccorritore-miei-dati-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function askDeletion() {
    const ok = await gameConfirm("Chiudere l'account?\nChiederai la cancellazione del tuo account e dei tuoi dati personali. La richiesta verrà eseguita entro 30 giorni; fino ad allora puoi annullarla scrivendo al gestore.");
    if (!ok) return;
    setBusy(true);
    const { error } = await supabase.rpc("request_account_deletion", { p_note: "Richiesta dalla pagina Privacy" });
    setBusy(false);
    if (error) { setMsg("Non sono riuscito a inviare la richiesta, riprova o scrivi all'email qui sopra."); return; }
    setRequested(true);
  }

  if (logged === null) return null;
  const box: React.CSSProperties = { background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 16, padding: 14, margin: "12px 0" };
  const btn: React.CSSProperties = { border: 0, borderRadius: 12, padding: "10px 14px", fontWeight: 800, cursor: "pointer", font: "inherit" };
  if (!logged) return <div style={box}>Accedi al gioco per scaricare i tuoi dati o chiedere la cancellazione dell&apos;account da questa pagina.</div>;
  return (
    <div style={box}>
      <b>I tuoi dati</b>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
        <button disabled={busy} onClick={exportData} style={{ ...btn, background: "#2563EB", color: "#fff" }}>⬇️ Scarica i miei dati</button>
        {requested
          ? <span style={{ alignSelf: "center", color: "#B45309", fontWeight: 700 }}>🕓 Richiesta di cancellazione inviata: verrà eseguita entro 30 giorni.</span>
          : <button disabled={busy} onClick={askDeletion} style={{ ...btn, background: "#FEE2E2", color: "#B91C1C" }}>🗑️ Chiedi la cancellazione dell&apos;account</button>}
      </div>
      {msg && <div style={{ marginTop: 8, color: "#B91C1C" }}>{msg}</div>}
    </div>
  );
}
