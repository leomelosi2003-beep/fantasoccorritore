"use client";
// Riepilogo di fine stagione: avviso a tutta pagina (una volta per stagione, nei primi 14 giorni del mese dopo)
// e scheda riutilizzata nella pagina /stagione.
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export type SeasonRow = {
  season: string; org_id: string; name: string; logo_url: string | null; type: string | null; rank: number; rank_pv: number;
  points: number; per_vehicle: number; vehicles: number; services: number; reds: number; yellows: number; greens: number;
  maxi: number; fires: number; mare: number; pc: number; objectives: number; earned: number; km: number; best_day: string | null; best_day_n: number | null;
};
export type Recap = {
  season: string; orgs: number; me: SeasonRow | null;
  podium: { org_id: string; name: string; logo_url: string | null; points: number; rank: number }[];
  revelation: { name: string; logo_url: string | null; per_vehicle: number } | null;
  totals: { services: number; reds: number; maxi: number; fires: number; mare: number; earned: number };
  prizes: Record<string, unknown>[];
  divisions: { week: string; from: string; to: string; rank: number }[];
  tournaments: { won: number; final: number };
  division_now: string | null;
};

export const monthName = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("it-IT", { month: "long", year: "numeric" });
export const nf = (x: number | null | undefined) => Number(x ?? 0).toLocaleString("it-IT");
export const euroF = (x: number | null | undefined) => Number(x ?? 0).toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const CAT: Record<string, string> = { punti: "🏁 Stagione", rivelazione: "🌱 Rivelazione", reputazione: "⭐ Reputazione", rossi: "🔴 Codici rossi",
  maxi: "🆘 Maxi emergenze", mare: "🌊 Mare", incendi: "🔥 Antincendio", pc: "🦺 Protezione Civile" };
const medal = (r: number) => (r === 1 ? "🥇" : r === 2 ? "🥈" : r === 3 ? "🥉" : `${r}°`);

export function Logo({ src, size = 36 }: { src: string | null | undefined; size?: number }) {
  return src ? <img src={src} alt="" style={{ width: size, height: size, borderRadius: size / 3.5, objectFit: "cover", flexShrink: 0, background: "#fff" }} />
    : <div style={{ width: size, height: size, borderRadius: size / 3.5, background: "rgba(255,255,255,.25)", flexShrink: 0, display: "grid", placeItems: "center", fontSize: size * 0.5 }}>🚑</div>;
}

function Stat({ icon, label, value }: { icon: string; label: string; value: ReactNode }) {
  return (
    <div className="fs-rc-stat">
      <div className="fs-rc-stat-v">{value}</div>
      <div className="fs-rc-stat-l">{icon} {label}</div>
    </div>
  );
}

// pagine del riepilogo (usate sia nell'avviso sia nella pagina della stagione)
export function recapPages(r: Recap): { key: string; tone: string; body: ReactNode }[] {
  const me = r.me;
  const pct = me ? Math.max(1, Math.round((me.rank / Math.max(1, r.orgs)) * 100)) : 0;
  const pages: { key: string; tone: string; body: ReactNode }[] = [];
  pages.push({ key: "intro", tone: "linear-gradient(150deg,#7C3AED,#1D4ED8)", body: (
    <div style={{ textAlign: "center" }}>
      <div className="fs-rc-kick">🏁 Stagione conclusa</div>
      <h2 className="fs-rc-h">{monthName(r.season)}</h2>
      {me ? <>
        <div className="fs-rc-big">{medal(me.rank)}</div>
        <div style={{ fontSize: 17, fontWeight: 800 }}>{me.rank <= 3 ? "Sul podio!" : `${me.rank}° su ${r.orgs} associazioni`}</div>
        <div style={{ opacity: .9, marginTop: 4 }}>{nf(me.points)} punti · {pct <= 50 ? `nel primo ${pct}%` : `${me.rank_pv}° per punti a mezzo`}</div>
      </> : <div style={{ marginTop: 18, fontSize: 16, opacity: .95 }}>Questa stagione non hai completato servizi.<br />Ecco com'è andata per tutti.</div>}
    </div>) });
  if (me) pages.push({ key: "numeri", tone: "linear-gradient(150deg,#E11D48,#F97316)", body: (
    <div>
      <div className="fs-rc-kick">📊 I tuoi numeri</div>
      <h2 className="fs-rc-h">{me.name}</h2>
      <div className="fs-rc-grid">
        <Stat icon="🚑" label="Servizi" value={nf(me.services)} />
        <Stat icon="🔴" label="Rossi" value={nf(me.reds)} />
        <Stat icon="🟡" label="Gialli" value={nf(me.yellows)} />
        <Stat icon="🟢" label="Verdi" value={nf(me.greens)} />
        <Stat icon="🆘" label="Maxi" value={nf(me.maxi)} />
        <Stat icon="🔥" label="Incendi" value={nf(me.fires)} />
        <Stat icon="🌊" label="Mare" value={nf(me.mare)} />
        <Stat icon="🎯" label="Obiettivi" value={nf(me.objectives)} />
        <Stat icon="🛣️" label="Km" value={nf(me.km)} />
      </div>
      <div className="fs-rc-line">💶 Incassato dai servizi: <b>{euroF(me.earned)}</b></div>
      {me.best_day && <div className="fs-rc-line">📅 Giorno migliore: <b>{new Date(me.best_day + "T12:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric" })}</b> con {nf(me.best_day_n)} servizi</div>}
    </div>) });
  if (me) pages.push({ key: "premi", tone: "linear-gradient(150deg,#D97706,#B45309)", body: (
    <div>
      <div className="fs-rc-kick">🏆 Premi, tornei e serie</div>
      {r.prizes.length ? r.prizes.map((p, i) => {
        const cat = String(p.category ?? p.cat ?? ""); const rk = Number(p.rank ?? 0); const amt = Number(p.prize ?? p.amount ?? p.prize_funds ?? 0);
        return <div key={i} className="fs-rc-row"><span>{medal(rk)} {CAT[cat] ?? cat}</span>{amt > 0 && <b>{euroF(amt)}</b>}</div>;
      }) : <div className="fs-rc-row"><span>Nessun premio di classifica questa volta</span></div>}
      <div className="fs-rc-row"><span>⚔️ Tornei vinti</span><b>{r.tournaments.won}</b></div>
      <div className="fs-rc-row"><span>🥈 Finali perse</span><b>{r.tournaments.final}</b></div>
      {r.divisions.filter((d) => d.from !== d.to).map((d, i) => (
        <div key={i} className="fs-rc-row"><span>{d.to < d.from ? "⬆️ Promosso" : "⬇️ Retrocesso"} in serie {d.to}</span><small>{new Date(d.week + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" })}</small></div>
      ))}
      {r.division_now && <div className="fs-rc-line" style={{ textAlign: "center", marginTop: 12 }}>Adesso giochi in <b>serie {r.division_now}</b></div>}
    </div>) });
  pages.push({ key: "podio", tone: "linear-gradient(150deg,#0D9488,#1E3A8A)", body: (
    <div>
      <div className="fs-rc-kick">👑 Il podio di {monthName(r.season).split(" ")[0]}</div>
      <div className="fs-rc-podium">
        {[1, 0, 2].map((i) => r.podium[i] && (
          <div key={i} className={`fs-rc-step s${i + 1}`}>
            <Logo src={r.podium[i].logo_url} size={i === 0 ? 54 : 42} />
            <div className="fs-rc-pname">{r.podium[i].name}</div>
            <div className="fs-rc-ppts">{nf(r.podium[i].points)} pt</div>
            <div className="fs-rc-pblock">{medal(i + 1)}</div>
          </div>
        ))}
      </div>
      {r.revelation && <div className="fs-rc-row"><span>🌱 Rivelazione: <b>{r.revelation.name}</b></span><small>{nf(r.revelation.per_vehicle)} pt/mezzo</small></div>}
      <div className="fs-rc-line" style={{ textAlign: "center" }}>
        In tutto: <b>{nf(r.totals.services)}</b> servizi, <b>{nf(r.totals.reds)}</b> rossi, <b>{nf(r.totals.maxi)}</b> maxi, <b>{nf(r.totals.fires)}</b> incendi
      </div>
    </div>) });
  return pages;
}

export const RECAP_CSS = `
.fs-rc-card { color: #fff; border-radius: 24px; padding: 22px 18px; min-height: 330px; box-sizing: border-box; box-shadow: 0 18px 40px rgba(15,23,42,.35); }
.fs-rc-kick { font-size: 12px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; opacity: .85; }
.fs-rc-h { margin: 4px 0 12px; font-size: 24px; font-weight: 900; letter-spacing: -.02em; text-transform: capitalize; line-height: 1.15; overflow-wrap: anywhere; }
.fs-rc-big { font-size: 74px; line-height: 1.05; margin: 8px 0; font-weight: 900; }
.fs-rc-grid { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 8px; }
.fs-rc-stat { background: rgba(255,255,255,.16); border-radius: 14px; padding: 9px 6px; text-align: center; }
.fs-rc-stat-v { font-size: 20px; font-weight: 900; font-variant-numeric: tabular-nums; }
.fs-rc-stat-l { font-size: 11.5px; font-weight: 700; opacity: .9; }
.fs-rc-line { margin-top: 10px; font-size: 14px; line-height: 1.4; }
.fs-rc-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; background: rgba(255,255,255,.15); border-radius: 12px;
  padding: 10px 12px; margin-top: 8px; font-size: 14.5px; font-weight: 700; }
.fs-rc-podium { display: flex; align-items: flex-end; justify-content: center; gap: 8px; margin: 10px 0 6px; }
.fs-rc-step { flex: 1; max-width: 120px; display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center; min-width: 0; }
.fs-rc-pname { font-size: 12.5px; font-weight: 800; line-height: 1.2; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.fs-rc-ppts { font-size: 12px; opacity: .9; }
.fs-rc-pblock { width: 100%; border-radius: 12px 12px 4px 4px; background: rgba(255,255,255,.22); display: grid; place-items: center; font-size: 26px; }
.fs-rc-step.s1 .fs-rc-pblock { height: 82px; background: rgba(253,224,71,.45); } .fs-rc-step.s2 .fs-rc-pblock { height: 60px; } .fs-rc-step.s3 .fs-rc-pblock { height: 46px; }
.fs-rc-dots { display: flex; justify-content: center; gap: 6px; margin: 12px 0 4px; }
.fs-rc-dots i { width: 8px; height: 8px; border-radius: 99px; background: rgba(255,255,255,.4); transition: width .2s; }
.fs-rc-dots i.on { width: 22px; background: #fff; }
.fs-rc-wrap { position: fixed; inset: 0; z-index: 3000; background: rgba(15,23,42,.72); display: grid; place-items: center; padding: 16px; }
.fs-rc-box { width: min(420px, 100%); }
.fs-rc-btns { display: flex; gap: 8px; margin-top: 12px; }
.fs-rc-btns button { flex: 1; border: none; border-radius: 14px; padding: 12px; font: inherit; font-weight: 800; font-size: 15px; cursor: pointer; }
`;

// avviso a tutta pagina: una volta per stagione, nei primi 14 giorni dopo la chiusura
export default function SeasonRecapModal() {
  const router = useRouter();
  const [r, setR] = useState<Recap | null>(null);
  const [i, setI] = useState(0);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc("season_recap");
      const rc = data as Recap | null;
      if (!rc?.season) return;
      const end = new Date(rc.season + "T00:00:00"); end.setMonth(end.getMonth() + 1);
      if (Date.now() - end.getTime() > 14 * 864e5) return;
      try { if (localStorage.getItem("fs_recap_seen") === rc.season) return; } catch {}
      setR(rc);
    })();
  }, []);
  if (!r) return null;
  const pages = recapPages(r);
  const p = pages[Math.min(i, pages.length - 1)];
  const close = () => { try { localStorage.setItem("fs_recap_seen", r.season); } catch {} setR(null); };
  const last = i >= pages.length - 1;
  const btnL: CSSProperties = { background: "rgba(255,255,255,.18)", color: "#fff" };
  return (
    <div className="fs-rc-wrap" data-tut-hide onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <style>{RECAP_CSS}</style>
      <div className="fs-rc-box">
        <div className="fs-rc-card" style={{ background: p.tone }} onClick={() => !last && setI(i + 1)}>
          {p.body}
          <div className="fs-rc-dots">{pages.map((x, k) => <i key={x.key} className={k === i ? "on" : ""} />)}</div>
        </div>
        <div className="fs-rc-btns">
          {i > 0 ? <button style={btnL} onClick={() => setI(i - 1)}>‹ Indietro</button> : <button style={btnL} onClick={close}>Chiudi</button>}
          {last ? <button style={{ background: "#fff", color: "#1E3A8A" }} onClick={() => { close(); router.push(`/stagione?s=${r.season}`); }}>📜 Tutta la stagione</button>
                : <button style={{ background: "#fff", color: "#1E3A8A" }} onClick={() => setI(i + 1)}>Avanti ›</button>}
        </div>
      </div>
    </div>
  );
}
