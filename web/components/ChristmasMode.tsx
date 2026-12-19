"use client";
// Versione di Natale (fino al 26/12): colori rosso/verde/oro, neve, luci in alto, avviso del regalo e regalo del 25 dicembre.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { isXmas, romeDay, XMAS_GIFT_DAY } from "@/lib/xmas";

const L = "html.fs-xmas:not(.dark)";
const D = "html.fs-xmas.dark";
const CSS = `
html.fs-xmas { --m-blue: #C8102E; --m-navy: #0F3D2E; --fs-navy: #0F3D2E; --fs-orange: #D4A017; --m-orange: #D4A017; }
${L} body { background: radial-gradient(circle at 10% 0%, #fff 0, transparent 40%), linear-gradient(180deg, #FBF4EC, #F1F7F2) fixed !important; }
/* barre in alto delle pagine: verde abete con riflesso rosso */
${L} main > div:first-child[style*="rgb(17, 17, 17)"], ${L} main > div:first-child[style*="background:#111"],
${D} main > div:first-child[style*="rgb(17, 17, 17)"], ${D} main > div:first-child[style*="background:#111"] {
  background: radial-gradient(circle at 85% -40%, rgba(255,215,120,.35), transparent 50%), linear-gradient(135deg, #B3122E, #0F3D2E 70%) !important;
  box-shadow: 0 12px 30px rgba(15,61,46,.3) !important; position: relative; }
/* tasti principali: rosso Babbo Natale */
html.fs-xmas main button[style*="rgb(17, 17, 17)"], html.fs-xmas main button[style*="background:#111"] {
  background: linear-gradient(135deg, #E23B4E, #A50E28) !important; box-shadow: 0 6px 16px rgba(200,16,46,.35) !important; }
/* menu laterale e barra in basso */
html.fs-xmas .fs-rail { background: linear-gradient(180deg, #0F3D2E, #0A2A20) !important; }
html.fs-xmas .fs-rail a, html.fs-xmas .fs-rail-h, html.fs-xmas .fs-rail small, html.fs-xmas .fs-rail b { color: #F6EBD9 !important; }
html.fs-xmas .fs-rail a.on { background: rgba(212,160,23,.22) !important; }
html.fs-xmas .fs-nav .on { color: #C8102E !important; }
html.fs-xmas .fs-help-fab { background: linear-gradient(135deg, #E23B4E, #A50E28) !important; }
/* schermata d'ingresso */
html.fs-xmas .fs-splash { background: radial-gradient(circle at 50% 30%, #1B5E45, #0A2A20 70%) !important; }
html.fs-xmas .fs-splash .glow.b { background: #D4A017 !important; }
html.fs-xmas .fs-splash .glow.r { background: #C8102E !important; }
/* luci di Natale in cima allo schermo */
.fs-xmas-lights { position: fixed; top: 0; left: 0; right: 0; height: 14px; z-index: 2500; pointer-events: none; display: flex; justify-content: space-around;
  background: linear-gradient(180deg, rgba(15,61,46,.55), transparent); }
.fs-xmas-lights i { width: 8px; height: 11px; border-radius: 50% 50% 50% 50% / 40% 40% 60% 60%; margin-top: 3px; animation: fsXmasBlink 1.6s ease-in-out infinite; }
.fs-xmas-lights i:nth-child(4n+1) { background: #FF3B4E; } .fs-xmas-lights i:nth-child(4n+2) { background: #FFD54A; animation-delay: .4s; }
.fs-xmas-lights i:nth-child(4n+3) { background: #36D27A; animation-delay: .8s; } .fs-xmas-lights i:nth-child(4n) { background: #4FA8FF; animation-delay: 1.2s; }
@keyframes fsXmasBlink { 0%,100% { opacity: 1; box-shadow: 0 0 8px currentColor; } 50% { opacity: .35; } }
/* neve */
.fs-snow { position: fixed; inset: 0; z-index: 2400; pointer-events: none; overflow: hidden; }
.fs-snow span { position: absolute; top: -20px; color: #fff; text-shadow: 0 0 4px rgba(120,160,200,.8); animation: fsSnow linear infinite; user-select: none; }
@keyframes fsSnow { 0% { transform: translate3d(0,-20px,0) rotate(0deg); } 100% { transform: translate3d(40px,105vh,0) rotate(300deg); } }
body.fs-lite .fs-snow, body.fs-lite .fs-xmas-lights i { animation: none !important; }
body.fs-lite .fs-snow { display: none; }
/* avviso del regalo */
.fs-xmas-pill { position: fixed; left: 50%; transform: translateX(-50%); top: 22px; z-index: 2600; background: linear-gradient(135deg, #C8102E, #8E0B21); color: #fff;
  border: 2px solid #D4A017; border-radius: 999px; padding: 8px 14px 8px 12px; font: 700 13px/1.2 Inter, system-ui, sans-serif; box-shadow: 0 10px 26px rgba(0,0,0,.25);
  display: flex; gap: 8px; align-items: center; max-width: calc(100vw - 24px); }
.fs-xmas-pill button { background: rgba(255,255,255,.2); border: 0; color: #fff; border-radius: 999px; width: 22px; height: 22px; cursor: pointer; flex: none; }
/* regalo */
.fs-xmas-bg { position: fixed; inset: 0; z-index: 60000; background: rgba(5,25,18,.72); display: grid; place-items: center; padding: 16px; backdrop-filter: blur(3px); }
.fs-xmas-card { width: min(380px, 100%); background: linear-gradient(180deg, #FFFDF8, #F3EBDD); border-radius: 26px; padding: 26px 22px 20px; text-align: center;
  border: 3px solid #D4A017; box-shadow: 0 30px 80px rgba(0,0,0,.45); font-family: Inter, system-ui, sans-serif; color: #2A1A10; }
.fs-xmas-box { font-size: 84px; line-height: 1; display: inline-block; animation: fsGift 1.2s ease-in-out infinite; cursor: pointer; }
.fs-xmas-box.open { animation: fsGiftOpen .6s ease-out forwards; }
@keyframes fsGift { 0%,100% { transform: rotate(-6deg) scale(1); } 50% { transform: rotate(6deg) scale(1.06); } }
@keyframes fsGiftOpen { to { transform: scale(1.5) rotate(12deg); opacity: 0; } }
.fs-xmas-amount { font-size: 34px; font-weight: 900; color: #0F7A3D; margin: 6px 0; animation: fsPop .5s ease-out; }
@keyframes fsPop { from { transform: scale(.4); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.fs-xmas-card .go { margin-top: 16px; width: 100%; padding: 12px; border: 0; border-radius: 14px; font: 800 15px Inter, system-ui, sans-serif; color: #fff;
  background: linear-gradient(135deg, #E23B4E, #A50E28); cursor: pointer; }
`;

const FLAKES = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 37) % 100, size: 9 + ((i * 7) % 12), dur: 9 + ((i * 13) % 11), delay: -((i * 17) % 20), ch: i % 3 === 0 ? "❅" : i % 3 === 1 ? "❄" : "•",
}));

type Gift = { amount: number; given_at: string } | null;

export default function ChristmasMode() {
  const [on, setOn] = useState(false);
  const [pill, setPill] = useState(false);
  const [gift, setGift] = useState<Gift>(null);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    const check = () => {
      const x = isXmas();
      setOn(x);
      document.documentElement.classList.toggle("fs-xmas", x);
    };
    check();
    const t = setInterval(check, 60_000);   // a mezzanotte del 27 il tema sparisce anche con la pagina aperta
    return () => { clearInterval(t); document.documentElement.classList.remove("fs-xmas"); };
  }, []);

  // avviso "il 25 arriva un regalo" (una volta al giorno, prima di Natale)
  useEffect(() => {
    if (!on) return;
    const day = romeDay();
    if (day >= XMAS_GIFT_DAY) return;
    try { if (localStorage.getItem("fs_xmas_pill") !== day) setPill(true); } catch { /* */ }
  }, [on]);

  // regalo: dal 25 in poi, finché il giocatore non l'ha aperto
  useEffect(() => {
    if (!on || romeDay() < XMAS_GIFT_DAY) return;
    let stop = false;
    const look = async () => {
      try { if (localStorage.getItem("fs_xmas_gift_2026") === "1") return; } catch { /* */ }
      const { data } = await supabase.rpc("my_xmas_gift");
      const g = Array.isArray(data) ? data[0] : data;
      if (!stop && g && g.amount) setGift(g as Gift);
    };
    look();
    const t = setInterval(look, 5 * 60_000);
    return () => { stop = true; clearInterval(t); };
  }, [on]);

  if (!on) return null;
  const closePill = () => { setPill(false); try { localStorage.setItem("fs_xmas_pill", romeDay()); } catch { /* */ } };
  const closeGift = () => { setGift(null); try { localStorage.setItem("fs_xmas_gift_2026", "1"); } catch { /* */ } };
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="fs-xmas-lights" aria-hidden>{Array.from({ length: 24 }, (_, i) => <i key={i} />)}</div>
      <div className="fs-snow" aria-hidden>
        {FLAKES.map((f, i) => (
          <span key={i} style={{ left: `${f.left}%`, fontSize: f.size, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`, opacity: 0.55 + (i % 4) * 0.1 }}>{f.ch}</span>
        ))}
      </div>
      {pill && (
        <div className="fs-xmas-pill" role="status">
          <span>🎄 Buone Feste! Il 25 dicembre Babbo Natale porta un regalo a tutte le associazioni 🎁</span>
          <button onClick={closePill} aria-label="Chiudi">✕</button>
        </div>
      )}
      {gift && (
        <div className="fs-xmas-bg" onClick={opened ? closeGift : undefined}>
          <div className="fs-xmas-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: ".08em", color: "#A50E28" }}>🎅 BUON NATALE!</div>
            {!opened ? (
              <>
                <h2 style={{ margin: "8px 0 14px", fontSize: 22 }}>Babbo Natale ti ha lasciato un regalo</h2>
                <div className="fs-xmas-box" onClick={() => setOpened(true)} role="button" aria-label="Apri il regalo">🎁</div>
                <p style={{ margin: "12px 0 0", color: "#6B5A4A", fontSize: 14 }}>Tocca il pacco per aprirlo</p>
              </>
            ) : (
              <>
                <div style={{ fontSize: 64, marginTop: 6 }}>🎄</div>
                <div className="fs-xmas-amount">+{Math.round(gift.amount).toLocaleString("it-IT")} €</div>
                <p style={{ margin: 0, color: "#4A3A2A", fontSize: 14, lineHeight: 1.45 }}>
                  Sono già nella cassa della tua associazione. Grazie per tutti i servizi di quest&apos;anno, buone feste a te e ai tuoi volontari!
                </p>
                <button className="go" onClick={closeGift}>Grazie Babbo Natale! 🎅</button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
