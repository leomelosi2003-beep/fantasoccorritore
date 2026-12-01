"use client";

import { useEffect, useRef, useState } from "react";

const BUILD = process.env.NEXT_PUBLIC_BUILD_SHA ?? "dev";

// 1) Se è uscita una nuova versione del gioco, la pagina si ricarica da sola.
// 2) Se il server non risponde (aggiornamento in corso, riavvio), mostra una schermata animata "Stiamo aggiornando"
//    e riprova da sola ogni pochi secondi; appena il server torna, sparisce (o ricarica se c'è la versione nuova).
export default function VersionCheck() {
  const [down, setDown] = useState(false);
  const fails = useRef(0);
  const downRef = useRef(false);

  useEffect(() => {
    try { localStorage.removeItem("fs-roads-v1"); } catch { /* niente */ }
    let timer: ReturnType<typeof setTimeout> | null = null;
    const setD = (d: boolean) => { downRef.current = d; setDown(d); };
    const check = async () => {
      if (document.visibilityState !== "visible" && !downRef.current) return schedule();
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const { v } = await r.json();
        fails.current = 0;
        if (BUILD !== "dev" && v && v !== "dev" && v !== BUILD) { location.reload(); return; }
        if (downRef.current) setD(false);
      } catch {
        fails.current += 1;
        if (fails.current >= 2 && navigator.onLine !== false) setD(true);
      }
      schedule();
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(check, downRef.current || fails.current ? 4000 : 30_000);
    };
    // se le chiamate al gioco falliscono (errore del server), controllo subito
    const orig = window.fetch;
    const wrapped: typeof fetch = async (...args) => {
      try {
        const r = await orig(...args);
        if ([502, 503, 504].includes(r.status) && !String(args[0]).includes("/api/version")) { if (timer) clearTimeout(timer); timer = setTimeout(check, 300); }
        return r;
      } catch (e) {
        if (!String(args[0]).includes("/api/version") && navigator.onLine !== false) { if (timer) clearTimeout(timer); timer = setTimeout(check, 300); }
        throw e;
      }
    };
    window.fetch = wrapped;
    const onVis = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVis);
    schedule();
    return () => { if (timer) clearTimeout(timer); window.fetch = orig; document.removeEventListener("visibilitychange", onVis); };
  }, []);

  if (!down) return null;
  return (
    <div className="fs-upd" role="alert">
      <style>{`
        .fs-upd { position: fixed; inset: 0; z-index: 99999; display: grid; place-items: center; padding: 20px;
          background: radial-gradient(circle at 30% 20%, #1E3A8A, #0B1226 70%); color: #fff; font-family: inherit; text-align: center; }
        .fs-upd-box { width: min(420px, 100%); }
        .fs-upd-scene { position: relative; height: 120px; overflow: hidden; margin-bottom: 18px; }
        .fs-upd-road { position: absolute; left: 0; right: 0; bottom: 18px; height: 6px; background: repeating-linear-gradient(90deg, #FDE68A 0 28px, transparent 28px 52px);
          animation: fsUpdRoad .6s linear infinite; opacity: .8; }
        .fs-upd-amb { position: absolute; bottom: 26px; left: 50%; font-size: 58px; transform: translateX(-50%) scaleX(-1); animation: fsUpdBump .35s ease-in-out infinite alternate; }
        .fs-upd-light { position: absolute; bottom: 92px; left: calc(50% - 6px); width: 14px; height: 14px; border-radius: 50%; background: #3B82F6;
          box-shadow: 0 0 18px 8px rgba(59,130,246,.8); animation: fsUpdBlink .5s steps(2) infinite; }
        .fs-upd-gear { position: absolute; top: 2px; right: 12%; font-size: 34px; animation: fsUpdSpin 2.4s linear infinite; }
        .fs-upd-gear.b { right: auto; left: 12%; top: 22px; font-size: 24px; animation-direction: reverse; animation-duration: 1.8s; }
        .fs-upd h2 { margin: 0 0 8px; font-size: 24px; font-weight: 900; letter-spacing: -.02em; }
        .fs-upd p { margin: 0; opacity: .85; font-size: 15px; line-height: 1.45; }
        .fs-upd-dots { display: flex; gap: 8px; justify-content: center; margin-top: 18px; }
        .fs-upd-dots i { width: 10px; height: 10px; border-radius: 50%; background: #fff; animation: fsUpdDot 1.2s ease-in-out infinite; }
        .fs-upd-dots i:nth-child(2) { animation-delay: .2s; } .fs-upd-dots i:nth-child(3) { animation-delay: .4s; }
        .fs-upd button { margin-top: 20px; border: none; border-radius: 12px; padding: 10px 18px; font: inherit; font-weight: 800; background: rgba(255,255,255,.15); color: #fff; cursor: pointer; }
        @keyframes fsUpdRoad { to { background-position: -52px 0; } }
        @keyframes fsUpdBump { to { transform: translateX(-50%) scaleX(-1) translateY(-3px); } }
        @keyframes fsUpdBlink { 50% { background: #EF4444; box-shadow: 0 0 18px 8px rgba(239,68,68,.8); } }
        @keyframes fsUpdSpin { to { transform: rotate(360deg); } }
        @keyframes fsUpdDot { 0%, 100% { opacity: .25; transform: translateY(0); } 50% { opacity: 1; transform: translateY(-6px); } }
        @media (prefers-reduced-motion: reduce) { .fs-upd * { animation: none !important; } }
      `}</style>
      <div className="fs-upd-box">
        <div className="fs-upd-scene">
          <span className="fs-upd-gear">⚙️</span><span className="fs-upd-gear b">🔧</span>
          <span className="fs-upd-light" /><span className="fs-upd-amb">🚑</span>
          <div className="fs-upd-road" />
        </div>
        <h2>Stiamo aggiornando il gioco</h2>
        <p>Il server si sta riavviando con le novità.<br />Torna tutto tra pochi secondi: la pagina riparte da sola.</p>
        <div className="fs-upd-dots"><i /><i /><i /></div>
        <button onClick={() => location.reload()}>↻ Riprova adesso</button>
      </div>
    </div>
  );
}
