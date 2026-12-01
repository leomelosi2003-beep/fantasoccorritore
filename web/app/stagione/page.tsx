"use client";
// Stagioni passate: riepilogo della mia associazione e classifica completa di ogni mese, consultabili quando si vuole.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import PageHeader from "@/components/PageHeader";
import { recapPages, RECAP_CSS, monthName, nf, euroF, Logo, type Recap, type SeasonRow } from "@/components/SeasonRecap";

type Sort = { key: keyof SeasonRow; label: string; fmt?: (v: number) => string };
const SORTS: Sort[] = [
  { key: "points", label: "🏁 Punti" }, { key: "per_vehicle", label: "🌱 Per mezzo" }, { key: "services", label: "🚑 Servizi" },
  { key: "reds", label: "🔴 Rossi" }, { key: "maxi", label: "🆘 Maxi" }, { key: "fires", label: "🔥 Incendi" }, { key: "mare", label: "🌊 Mare" },
  { key: "pc", label: "🦺 PC" }, { key: "earned", label: "💶 Incassi", fmt: euroF },
];
const medal = (r: number) => (r === 1 ? "🥇" : r === 2 ? "🥈" : r === 3 ? "🥉" : `${r}`);

export default function Stagione() {
  const [seasons, setSeasons] = useState<{ season: string; orgs: number; mine: boolean }[]>([]);
  const [s, setS] = useState<string | null>(null);
  const [recap, setRecap] = useState<Recap | null>(null);
  const [rows, setRows] = useState<SeasonRow[] | null>(null);
  const [tab, setTab] = useState<"riepilogo" | "classifica">("riepilogo");
  const [sort, setSort] = useState<Sort>(SORTS[0]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [myOrg, setMyOrg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc("season_list");
      const list = (data ?? []) as { season: string; orgs: number; mine: boolean }[];
      setSeasons(list);
      let want: string | null = null;
      try { want = new URLSearchParams(window.location.search).get("s"); } catch {}
      setS(list.find((x) => x.season === want)?.season ?? list[0]?.season ?? null);
    })();
  }, []);
  useEffect(() => {
    if (!s) return;
    setRows(null); setRecap(null);
    supabase.rpc("season_recap", { p_season: s }).then(({ data }) => { setRecap(data as Recap); setMyOrg((data as Recap)?.me?.org_id ?? null); });
    supabase.from("season_final").select("*").eq("season", s).then(({ data }) => setRows((data ?? []) as SeasonRow[]));
    try { history.replaceState(null, "", `/stagione?s=${s}`); } catch {}
  }, [s]);

  const sorted = useMemo(() => {
    if (!rows) return [];
    const k = sort.key;
    const all = [...rows].sort((a, b) => Number(b[k] ?? 0) - Number(a[k] ?? 0) || b.points - a.points)
      .map((r, i, arr) => ({ r, pos: i > 0 && Number(arr[i - 1].r?.[k] ?? -1) === Number(r[k]) ? -1 : i + 1 }));
    // posizioni a pari merito
    let last = 1;
    const withPos = all.map((x, i) => { if (x.pos !== -1) last = i + 1; return { r: x.r, pos: last }; });
    const t = q.trim().toLowerCase();
    return t ? withPos.filter((x) => x.r.name?.toLowerCase().includes(t)) : withPos;
  }, [rows, sort, q]);

  return (
    <main style={{ maxWidth: 900, margin: "0 auto", paddingBottom: 90 }}>
      <style>{RECAP_CSS + `
        .fs-st-chips { display: flex; gap: 6px; overflow-x: auto; padding: 0 14px 8px; scrollbar-width: none; }
        .fs-st-chip { flex-shrink: 0; border: 1px solid #CBD5E1; background: #fff; color: #13294B; border-radius: 999px; padding: 7px 14px; font: inherit; font-weight: 800; font-size: 14px; cursor: pointer; text-transform: capitalize; }
        .fs-st-chip.on { background: #7C3AED; border-color: #7C3AED; color: #fff; }
        .fs-st-pages { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr)); gap: 12px; padding: 0 14px; }
        .fs-st-pages .fs-rc-card { min-height: 0; }
        .fs-st-list { margin: 0 14px; background: #fff; border-radius: 18px; overflow: hidden; box-shadow: 0 6px 20px rgba(15,23,42,.08); }
        .fs-st-row { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-top: 1px solid #F1F5F9; cursor: pointer; color: #13294B; }
        .fs-st-row.me { background: #F5F3FF; box-shadow: inset 4px 0 0 #7C3AED; }
        .fs-st-pos { width: 32px; text-align: center; font-weight: 900; font-variant-numeric: tabular-nums; flex-shrink: 0; }
        .fs-st-name { flex: 1; min-width: 0; font-weight: 800; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .fs-st-val { font-weight: 900; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .fs-st-det { display: grid; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); gap: 6px; padding: 4px 12px 12px 54px; font-size: 13px; color: #334155; }
        .fs-st-sorts { display: flex; gap: 6px; overflow-x: auto; padding: 0 14px 8px; scrollbar-width: none; }
        .fs-st-sort { flex-shrink: 0; border: 1px solid #E2E8F0; background: #fff; border-radius: 999px; padding: 6px 11px; font: inherit; font-weight: 700; font-size: 13px; cursor: pointer; color: #334155; }
        .fs-st-sort.on { background: #13294B; color: #fff; border-color: #13294B; }
        html.dark .fs-st-list, html.dark .fs-st-chip, html.dark .fs-st-sort { background: #111827; color: #E5E7EB; border-color: #334155; }
        html.dark .fs-st-row { color: #E5E7EB; border-color: #1F2937; } html.dark .fs-st-row.me { background: #2E1065; }
        html.dark .fs-st-det { color: #CBD5E1; }
      `}</style>
      <PageHeader icon="🏅" title="Stagioni" sub="Com'è andato ogni mese: il tuo riepilogo e la classifica finale" back tone="purple"
                  tabs={[{ key: "riepilogo", label: "📜 Riepilogo" }, { key: "classifica", label: "🏆 Classifica finale" }]}
                  tab={tab} onTab={(k) => setTab(k as "riepilogo" | "classifica")} />

      {seasons.length === 0 ? (
        <div style={{ padding: 20, textAlign: "center", color: "#64748B" }}>Nessuna stagione chiusa per ora.</div>
      ) : <>
        <div className="fs-st-chips">
          {seasons.map((x) => (
            <button key={x.season} className={`fs-st-chip${x.season === s ? " on" : ""}`} onClick={() => setS(x.season)}>
              {monthName(x.season)}{x.mine ? " ⭐" : ""}</button>
          ))}
        </div>

        {tab === "riepilogo" && (recap ? (
          <div className="fs-st-pages">
            {recapPages(recap).map((p) => <div key={p.key} className="fs-rc-card" style={{ background: p.tone }}>{p.body}</div>)}
          </div>
        ) : <div style={{ padding: 20, textAlign: "center", color: "#64748B" }}>Carico…</div>)}

        {tab === "classifica" && <>
          <div className="fs-st-sorts">
            {SORTS.map((x) => <button key={x.key} className={`fs-st-sort${x.key === sort.key ? " on" : ""}`} onClick={() => setSort(x)}>{x.label}</button>)}
          </div>
          <div style={{ padding: "0 14px 8px" }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔎 Cerca un'associazione…"
                   style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 12, border: "1px solid #CBD5E1", font: "inherit" }} />
          </div>
          <div className="fs-st-list">
            {!rows ? <div style={{ padding: 16 }}>Carico…</div> : sorted.length === 0 ? <div style={{ padding: 16 }}>Nessuna associazione.</div> :
              sorted.map(({ r, pos }) => {
                const v = Number(r[sort.key] ?? 0);
                return (
                  <div key={r.org_id}>
                    <div className={`fs-st-row${r.org_id === myOrg ? " me" : ""}`} onClick={() => setOpen(open === r.org_id ? null : r.org_id)}>
                      <span className="fs-st-pos">{medal(pos)}</span>
                      <Logo src={r.logo_url} size={32} />
                      <span className="fs-st-name">{r.name}</span>
                      <span className="fs-st-val">{sort.fmt ? sort.fmt(v) : nf(v)}</span>
                    </div>
                    {open === r.org_id && (
                      <div className="fs-st-det">
                        <span>🏁 {nf(r.points)} punti</span><span>🌱 {nf(r.per_vehicle)}/mezzo</span><span>🚑 {nf(r.services)} servizi</span>
                        <span>🔴 {nf(r.reds)}</span><span>🟡 {nf(r.yellows)}</span><span>🟢 {nf(r.greens)}</span>
                        <span>🆘 {nf(r.maxi)} maxi</span><span>🔥 {nf(r.fires)} incendi</span><span>🌊 {nf(r.mare)} mare</span>
                        <span>🦺 {nf(r.pc)} PC</span><span>🎯 {nf(r.objectives)} obiettivi</span><span>💶 {euroF(r.earned)}</span>
                        <span>🚐 {nf(r.vehicles)} mezzi</span><span>🛣️ {nf(r.km)} km</span>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </>}
      </>}
    </main>
  );
}
