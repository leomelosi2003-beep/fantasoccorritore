// Impaginazione comune di Privacy e Regolamento (pagine pubbliche, leggibili anche senza accedere).
import Link from "next/link";
import type { ReactNode } from "react";

export default function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main style={{ minHeight: "100vh", background: "#F3F6FB", padding: "24px 14px 60px", fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif", color: "#0B1B33" }}>
      <article style={{ maxWidth: 760, margin: "0 auto", background: "#fff", borderRadius: 22, padding: "26px 22px", boxShadow: "0 10px 30px rgba(15,23,42,.08)", lineHeight: 1.6, fontSize: 15 }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 13, marginBottom: 10 }}>
          <Link href="/" style={{ color: "#2563EB", fontWeight: 700 }}>← Torna al gioco</Link>
          <Link href="/privacy" style={{ color: "#2563EB" }}>Privacy</Link>
          <Link href="/termini" style={{ color: "#2563EB" }}>Regolamento</Link>
        </div>
        <h1 style={{ margin: "0 0 4px", fontSize: 28 }}>{title}</h1>
        <div style={{ color: "#5B6B82", fontSize: 13, marginBottom: 18 }}>Ultimo aggiornamento: {updated}</div>
        <div className="fs-legal">{children}</div>
      </article>
      <style>{`.fs-legal h2{font-size:18px;margin:22px 0 6px}.fs-legal ul{padding-left:20px;margin:6px 0}.fs-legal li{margin:3px 0}.fs-legal table{border-collapse:collapse;width:100%;font-size:14px}.fs-legal td,.fs-legal th{border:1px solid #E2E8F0;padding:6px 8px;text-align:left;vertical-align:top}.fs-legal th{background:#F8FAFC}`}</style>
    </main>
  );
}
