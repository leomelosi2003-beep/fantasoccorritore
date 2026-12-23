"use client";
// Pagina admin: richieste di cancellazione account (GDPR art. 17). Vanno evase entro 30 giorni; poi si segna "fatta".
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Req = { id: number; created_at: string; email: string | null; associazione: string | null; note: string | null; status: string; done_at: string | null };

export default function AdminPrivacyRequests() {
  const [list, setList] = useState<Req[] | null>(null);
  const load = () => supabase.rpc("admin_privacy_requests").then(({ data }) => setList((data as Req[]) ?? []));
  useEffect(() => { load(); }, []);
  if (!list) return null;
  return (
    <div style={{ margin: "24px 0", padding: 14, border: "1px solid #E2E8F0", borderRadius: 14, background: "#fff" }}>
      <h2 style={{ margin: "0 0 8px" }}>🔒 Richieste privacy ({list.filter((r) => r.status === "da_fare").length} da fare)</h2>
      {list.length === 0 && <div style={{ color: "#666" }}>Nessuna richiesta.</div>}
      {list.map((r) => {
        const days = Math.floor((Date.now() - new Date(r.created_at).getTime()) / 86400000);
        return (
          <div key={r.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "6px 0", borderTop: "1px solid #F1F5F9", flexWrap: "wrap" }}>
            <span style={{ flex: 1, minWidth: 220 }}>
              <b>{r.associazione ?? "—"}</b> · {r.email ?? "?"} · {new Date(r.created_at).toLocaleDateString("it-IT")}
              {r.status === "da_fare" && <span style={{ color: days >= 25 ? "#B91C1C" : "#B45309", fontWeight: 700 }}> · {30 - days} giorni rimasti</span>}
            </span>
            {r.status === "da_fare"
              ? <button onClick={async () => { await supabase.rpc("admin_privacy_request_done", { p_id: r.id }); load(); }}
                        style={{ border: 0, borderRadius: 10, padding: "6px 10px", background: "#111", color: "#fff", cursor: "pointer" }}>Segna fatta</button>
              : <span style={{ color: "#15803D" }}>✅ fatta {r.done_at ? new Date(r.done_at).toLocaleDateString("it-IT") : ""}</span>}
          </div>
        );
      })}
    </div>
  );
}
