"use client";

import { isXmas } from "@/lib/xmas";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { NOVITA, novitaUnseen } from "@/lib/novita";
import { gameConfirm } from "@/lib/confirm";
import { useRouter } from "next/navigation";
import { MapContainer, TileLayer, CircleMarker, Circle, Marker, Popup, Polyline, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { supabase, livery, type MissionPin, type BasePin, type Organization } from "@/lib/supabase";
import FactionEmblem, { emblemSvg } from "@/components/FactionEmblem";
import { AllyChip, loadOrgAlliances, type AllyBadge } from "@/components/AllianceExtras";
import MissionPanel from "@/components/MissionPanel";
import FleetPanel from "@/components/FleetPanel";
import ChatPanel from "@/components/ChatPanel";
import AcquisitionModal from "@/components/AcquisitionModal";
import OfferOutcomeModal from "@/components/OfferOutcomeModal";
import SeasonRecapModal from "@/components/SeasonRecap";
import OneFingerZoom from "@/components/ThumbZoom";
import ThemeToggle from "@/components/ThemeToggle";
import TutorialCoach from "@/components/TutorialCoach";
import { playSound, soundOn, setSoundOn } from "@/lib/sound";
import { getPerfMode, setPerfMode, autoLiteRemembered, rememberAutoLite, applyLite, watchFps, type PerfMode } from "@/lib/perf";
import { shuttleState, shuttleTravelS, distKm } from "@/lib/maxiShuttle";
import { notify, notifyOn, notifySupported, setNotifyOn } from "@/lib/notify";
import { useLiveries, vehicleImg } from "@/lib/liveries";
import { fetchLeg, getLeg, legKey, onRoadsLoaded, pointAt, slice, type LatLng } from "@/components/roads";
import AppIcon from "@/components/AppIcon";
import { BetaChip } from "@/components/AlphaBadge";
import { MENU } from "@/lib/menu";

type RoutePoint = { lat: number; lng: number; t: string; label: string };
type Hospital = { id: string; name: string; capabilities: string[]; lat: number; lng: number };

// Orologio del server: se l'orologio del telefono è avanti o indietro, i mezzi veloci (barca, elisoccorso)
// sembrerebbero già arrivati o fermi. Tutte le animazioni usano l'ora del server.
let clockOffset = 0;
const serverNow = () => Date.now() + clockOffset;
async function syncClock() {
  try {
    const t0 = Date.now();
    const { data } = await supabase.rpc("server_now");
    const t1 = Date.now();
    if (data) clockOffset = new Date(data as string).getTime() - (t0 + t1) / 2;
  } catch { /* rete assente: resta l'ora del telefono */ }
}

// Posizione dell'ambulanza lungo il percorso (sede → posto → ospedale → sede) e cosa sta facendo
function alongRoute(route: RoutePoint[], now: number) {
  const pts = route.map((p) => ({ ...p, ms: new Date(p.t).getTime() }));
  if (now <= pts[0].ms) return { lat: pts[0].lat, lng: pts[0].lng, moving: false, text: "In partenza", until: pts[0].ms, leg: 0, f: 0 };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (now <= b.ms) {
      const f = (now - a.ms) / Math.max(1, b.ms - a.ms);
      const still = a.lat === b.lat && a.lng === b.lng;
      // i punti "Rotta" della barca sono solo curve della rotta: il testo guarda la tappa vera
      const la = a.label === "Rotta" ? ([...pts.slice(0, i + 1)].reverse().find((x) => x.label !== "Rotta")?.label ?? a.label) : a.label;
      const lb = b.label === "Rotta" ? (pts.slice(i + 1).find((x) => x.label !== "Rotta")?.label ?? b.label) : b.label;
      const hhmm = (ms: number) => new Date(ms).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
      const text = still && la.startsWith("✈️ Imbarco") ? `✈️ In aeroporto: carico sul C-130H, decolla alle ${hhmm(b.ms)}`
        : still && la.startsWith("✈️ Sbarco") ? "✈️ Scarico dal C-130H"
        : !still && lb.startsWith("✈️ Sbarco") ? `✈️ In volo sul C-130H verso ${lb.replace("✈️ Sbarco: ", "")}`
        : !still && lb.startsWith("✈️ Imbarco") ? `Verso l'aeroporto (${lb.replace("✈️ Imbarco C-130: ", "")})`
        : still && la.startsWith("⛴ Imbarco") ? `⛴ Al porto: aspetta il traghetto delle ${hhmm(b.ms)}`
        : still && la.startsWith("⛴ Sbarco") ? "⛴ Sbarca dal traghetto"
        : !still && lb.startsWith("⛴ Sbarco") ? `⛴ In traghetto verso ${lb.replace("⛴ Sbarco: ", "")}`
        : !still && lb.startsWith("⛴ Imbarco") ? `Verso il porto per l'imbarco (${lb.replace("⛴ Imbarco: ", "")})`
        : still
        ? (la === "Elisoccorso sul posto" ? "🚁 Elisoccorso: soccorso sul posto" : la.startsWith("Eliporto") ? `🚁 Consegna il paziente · ${la.replace("Eliporto: ", "")}`
          : la === "In mare" ? "Soccorso in mare" : la.startsWith("Approdo") ? "In porto: consegna il paziente all'ambulanza"
          : la.startsWith("Al porto") ? "Al porto: aspetta la barca e carica il paziente" : la === "Sul posto" ? "Soccorso in corso" : la === "A casa del paziente" ? "Accompagna il paziente in casa" : `In ospedale · ${la}`)
        : la === lb ? (i > 0 && pts[i - 1].lat === a.lat && pts[i - 1].lng === a.lng ? "Esce dall'ospedale" : "Entra al Pronto Soccorso")
        : lb === "Elisoccorso sul posto" ? "🚁 In volo verso il posto" : lb.startsWith("Eliporto") ? `🚁 In volo verso ${lb.replace("Eliporto: ", "")}`
        : lb.startsWith("Elibase") ? `🚁 Rientro alla base ${lb.replace("Elibase: ", "")}`
        : lb === "Ormeggio" ? "Rientro all'ormeggio"
        : lb.startsWith("Al porto") ? `In viaggio verso il porto (${lb.replace("Al porto: ", "")})` : lb === "In mare" ? "In navigazione verso il posto"
        : lb.startsWith("Approdo") ? `Porta il paziente in porto (${lb.replace("Approdo: ", "")})`
        : lb === "Sede" ? "Rientro in sede" : lb === "Sul posto" ? "In viaggio verso il posto"
        : la === "Sede" ? `In viaggio verso ${lb}`
        : lb === "A casa del paziente" ? "Riporta il paziente a casa" : `Trasporto verso ${lb}`;
      if (!still) {
        const road = getLeg(legKey(a, b));
        if (road) { const [lat, lng] = pointAt(road, f); return { lat, lng, moving: true, text, until: b.ms, leg: i, f }; }
        // strada non ancora scaricata: niente linea dritta (taglierebbe campi e mare), il mezzo aspetta all'inizio del tratto
        const sea = isSea(a) || isSea(b) || ferrySeg(a, b) || la.startsWith("✈️") || lb.startsWith("✈️") || lb.startsWith("Eli") || la.startsWith("Eli") || lb === "Elisoccorso sul posto";
        if (!sea && Math.abs(a.lat - b.lat) + Math.abs(a.lng - b.lng) > 0.004) return { lat: a.lat, lng: a.lng, moving: true, text, until: b.ms, leg: i, f };
      }
      return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f, moving: !still, text, until: b.ms, leg: i, f };
    }
  }
  const last = pts[pts.length - 1];
  return { lat: last.lat, lng: last.lng, moving: false, text: "In sede", until: last.ms, leg: pts.length, f: 1 };
}

const isHeli = (a: { vehicle_image?: string | null }) => !!a.vehicle_image?.includes("h-pegaso");
const isBoat = (a: { vehicle_image?: string | null }) => /\/b-(marlin|sprint)/.test(a.vehicle_image ?? "");
type HeliRow = { id: string; status: string; route: RoutePoint[] | null; arrives_at: string; route_ends_at: string; lat: number; lng: number;
  title: string; hospital: string | null; vehicle_image: string | null; org_name: string; org_type: string | null; call_sign: string; mine: boolean; vehicle_id?: string | null };
const boatIcons = new Map<string, L.DivIcon>();
function boatMoveIcon(img: string, facingRight: boolean, w: number, moving: boolean, badge = "⛵ IN MARE") {
  const k = `${img}|${facingRight}|${w}|${moving}|${badge}`;
  let ic = boatIcons.get(k);
  if (!ic) {
    const small = img.replace(/\.png$/, "-map.png");
    ic = L.divIcon({
      className: "",
      html: `<div style="position:relative;width:${w}px">
               ${moving ? `<div style="position:absolute;bottom:-4px;${facingRight ? "left" : "right"}:-14px;width:30px;height:8px;border-radius:50%;
                               background:radial-gradient(ellipse at center,rgba(255,255,255,.95),rgba(186,230,253,.4) 60%,transparent 70%);animation:boat-wake .8s ease-in-out infinite"></div>` : ""}
               <img src="${small}" style="width:${w}px;height:auto;display:block;transform:scaleX(${facingRight ? -1 : 1});filter:drop-shadow(0 2px 2px rgba(0,0,0,.5))" alt=""/>
               <div style="position:absolute;top:-13px;left:50%;transform:translateX(-50%);background:#0369A1;color:#fff;font:700 10px system-ui;
                           padding:1px 5px;border-radius:999px;white-space:nowrap">${badge}</div>
             </div>`,
      iconSize: [w, Math.round(w * 0.4)], iconAnchor: [w / 2, Math.round(w * 0.2)],
    });
    boatIcons.set(k, ic);
  }
  return ic;
}

const shortEuro = (n: number) => n >= 1e6 ? `${(n / 1e6).toLocaleString("it-IT", { maximumFractionDigits: 1 })} mln` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${Math.round(n)} €`;

// tratti della barca: niente strade
// tratto in traghetto: dal porto d'imbarco (alla partenza) alla rotta della nave e allo sbarco
const ferrySeg = (p: RoutePoint, q: RoutePoint) => (p.label.startsWith("⛴ Imbarco") && (q.label === "Rotta" || q.label.startsWith("⛴ Sbarco")))
  || (p.label.startsWith("✈️ Imbarco") && q.label.startsWith("✈️ Sbarco"));   // traghetto o aereo: linea dritta
const isSea = (p: RoutePoint) => p.label === "Ormeggio" || p.label === "In mare" || p.label === "Rotta" || p.label.startsWith("Approdo")
  || p.label.startsWith("Eli"); // anche l'elisoccorso vola in linea retta
const heliIcon = L.divIcon({
  className: "",
  html: `<div style="width:24px;height:24px;border-radius:999px;background:#FFF7ED;border:2px solid #EA580C;display:flex;
         align-items:center;justify-content:center;font-size:13px;box-shadow:0 1px 3px rgba(0,0,0,.35)">🚁</div>`,
  iconSize: [24, 24], iconAnchor: [12, 12],
});

// Clic sulla mappa per scegliere il punto di ormeggio della barca
function MooringPicker({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}
type Boat = { id: string; call_sign: string; status: string; moor_lat: number | null; moor_lng: number | null; vehicle_image: string | null };
type Port = { id: number; name: string; lat: number; lng: number };
const portIcon = L.divIcon({
  className: "",
  html: `<div style="width:22px;height:22px;border-radius:6px;background:#E0F2FE;border:2px solid #0369A1;display:flex;
         align-items:center;justify-content:center;font-size:13px;box-shadow:0 1px 3px rgba(0,0,0,.35)">⚓</div>`,
  iconSize: [22, 22], iconAnchor: [11, 11],
});
type Handoff = { boat_assignment: string; boat_call_sign: string; port_id: number; port_name: string; at_port: string; wait_until: string;
                 id: string; lat: number; lng: number };
// Cache delle icone: se l'icona è uguale riuso lo stesso oggetto (Leaflet altrimenti rifà il simbolo da capo)
const iconCache = new Map<string, L.DivIcon>();
function memoIcon(key: string, make: () => L.DivIcon): L.DivIcon {
  let ic = iconCache.get(key);
  if (!ic) { ic = make(); if (iconCache.size > 2000) iconCache.clear(); iconCache.set(key, ic); }
  return ic;
}

// Porto con una mia barca che aspetta l'ambulanza: bandierina rossa con "!" che pulsa
function handoffIcon(n: number) {
  return memoIcon(`handoff|${n}`, () => L.divIcon({
    className: "",
    html: `<div class="fs-handoff-pin" style="position:relative;width:34px;height:34px;border-radius:50%;background:#DC2626;border:3px solid #fff;
           display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900;font-size:20px;font-family:system-ui">!
           <span style="position:absolute;right:-8px;bottom:-6px;background:#E0F2FE;border:2px solid #0369A1;border-radius:6px;font-size:11px;
           padding:0 2px;line-height:14px">⚓${n > 1 ? n : ""}</span></div>`,
    iconSize: [34, 34], iconAnchor: [17, 17],
  }));
}
function boatIcon(img: string | null) {
  return memoIcon(`boat|${img}`, () => L.divIcon({
    className: "",
    html: `<div style="position:relative"><img src="${(img ?? "/vehicles/b-marlin.png").replace(/\.png$/, "-map.png")}" style="width:54px;height:auto;display:block" alt=""/>
           <span style="position:absolute;right:-4px;top:-6px;background:#0369A1;color:#fff;border-radius:999px;font-size:10px;padding:0 4px">⚓</span></div>`,
    iconSize: [54, 34], iconAnchor: [27, 30],
  }));
}

// Strada ancora da fare: resto del tratto attuale + tratti successivi
function remainingPath(route: RoutePoint[], leg: number, f: number): LatLng[][] {
  const out: LatLng[][] = [];
  for (let i = leg; i < route.length - 1; i++) {
    const a = route[i], b = route[i + 1];
    if (a.lat === b.lat && a.lng === b.lng) continue;
    const from = i === leg ? f : 0;
    if (isSea(a) || isSea(b) || ferrySeg(a, b)) { out.push([[a.lat + (b.lat - a.lat) * from, a.lng + (b.lng - a.lng) * from], [b.lat, b.lng]]); continue; }
    const road = getLeg(legKey(a, b));
    if (road) out.push(slice(road, from));      // senza strada scaricata non si disegna una linea dritta
  }
  return out;
}

const hospitalIcon = L.divIcon({
  className: "",
  html: `<div style="width:30px;height:30px;border-radius:8px;background:#fff;border:2px solid #DC2626;display:flex;
         align-items:center;justify-content:center;font-size:18px;box-shadow:0 1px 4px rgba(0,0,0,.4)">🏥</div>`,
  iconSize: [30, 30], iconAnchor: [15, 15],
});

type Assignment = {
  id: string; status: string; assigned_at: string; arrives_at: string; completes_at: string;
  completed_at: string | null; reward_funds: number | null; title: string; code: MissionPin["code"];
  call_sign: string; base_lat: number; base_lng: number; lat: number; lng: number;
  route: RoutePoint[] | null; hospital: string | null; vehicle_image: string | null;
  vehicle_id: string; route_ends_at: string; transport: string | null;
};

type BaseCar = { call_sign: string; image_url: string | null; state: "sede" | "servizio" | "rientro" | "officina"; electric: boolean | null };
const CAR_STATE: Record<BaseCar["state"], [string, string]> = {
  sede: ["✅ in sede", "#15803D"], servizio: ["🚨 in servizio", "#DC2626"], rientro: ["↩️ in rientro", "#B45309"], officina: ["🔧 officina", "#6B7280"],
};

type Responder = { org_name: string; org_type: BasePin["org_type"]; logo_url: string | null; call_sign: string;
  status: string; arrives_at: string; mine: boolean; pos: number; slots: number; lost: boolean; automedica?: boolean; companion?: boolean };

type OtherAmbulance = {
  id: string; status: string; assigned_at: string; arrives_at: string; completes_at: string; route: RoutePoint[] | null;
  title: string; code: MissionPin["code"]; call_sign: string; vehicle_image: string | null;
  org_id: string; org_name: string; org_type: BasePin["org_type"]; logo_url: string | null; hospital: string | null;
  vehicle_id: string; route_ends_at: string;
  base_lat: number; base_lng: number; lat: number; lng: number;
};

type UpcomingEvent = { id: string; title: string; kind: string; starts_at: string; show_at: string | null;
  time_confirmed: boolean; venue: string; slots: number; reward_funds: number; lat: number; lng: number };
const KIND_ICON: Record<string, string> = { calcio: "⚽", basket: "🏀", concerto: "🎤", teatro: "🎭", altro: "🎪" };

// Icona dei grandi eventi: emoji del tipo su cerchio (viola se prenotabile, grigio se apre più tardi)
function eventIcon(kind: string, open: boolean) {
  const s = open ? 40 : 32;
  return memoIcon(`ev|${kind}|${open}`, () => L.divIcon({
    className: "",
    html: `<div style="width:${s}px;height:${s}px;border-radius:50%;display:flex;align-items:center;justify-content:center;
           font-size:${open ? 22 : 17}px;background:${open ? "#7C3AED" : "#fff"};border:3px solid ${open ? "#fff" : "#7C3AED"};
           box-shadow:0 2px 6px rgba(0,0,0,.4);${open ? "animation:ev-pulse 1.4s infinite" : "opacity:.85"}">${KIND_ICON[kind] ?? "🎪"}</div>`,
    iconSize: [s, s], iconAnchor: [s / 2, s / 2],
  }));
}

// Icona dell'incendio boschivo.
function fireIcon() {
  const s = 50;
  return memoIcon("fire", () => L.divIcon({
    className: "",
    html: `<div class="fs-fire-pin" style="width:${s}px;height:${s}px;border-radius:50%;display:flex;align-items:center;justify-content:center;
           font-size:26px;background:radial-gradient(circle at 50% 32%,#FDBA74,#C2410C 70%);border:3px solid #fff;">🔥</div>`,
    iconSize: [s, s], iconAnchor: [s / 2, s / 2],
  }));
}

// Icona speciale della maxi-emergenza: grande, rossa, pulsante.
function pcIcon() {
  const s = 48;
  return memoIcon("pc", () => L.divIcon({
    className: "",
    html: `<div style="width:${s}px;height:${s}px;border-radius:14px;display:flex;align-items:center;justify-content:center;transform:rotate(45deg);
           background:linear-gradient(135deg,#FACC15,#EA6A1F);border:3px solid #13294B;box-shadow:0 3px 10px rgba(0,0,0,.35)">
           <span style="transform:rotate(-45deg);font-size:24px">🦺</span></div>`,
    iconSize: [s, s], iconAnchor: [s / 2, s / 2],
  }));
}
function maxiIcon() {
  const s = 54;
  return memoIcon("maxi", () => L.divIcon({
    className: "",
    html: `<div class="fs-maxi-pin" style="width:${s}px;height:${s}px;border-radius:50%;display:flex;align-items:center;justify-content:center;
           font-size:27px;background:radial-gradient(circle at 50% 32%,#FCA5A5,#DC2626 70%);border:3px solid #fff;">🆘</div>`,
    iconSize: [s, s], iconAnchor: [s / 2, s / 2],
  }));
}

// Ambulanza in movimento: lampeggia se in viaggio, ferma sul posto durante l'intervento
// Ambulanza ferma sul posto del servizio: non la disegniamo (coprirebbe il puntino), la contiamo nel badge
function nearM(aLat: number, aLng: number, bLat: number, bLng: number) {
  const dy = (aLat - bLat) * 111_000, dx = (aLng - bLng) * 111_000 * Math.cos(aLat * Math.PI / 180);
  return Math.sqrt(dx * dx + dy * dy);
}
function routeOf(a: { route: RoutePoint[] | null; base_lat: number; base_lng: number; lat: number; lng: number;
  assigned_at: string; arrives_at: string; completes_at: string }): RoutePoint[] {
  return a.route?.length ? a.route : [
    { lat: a.base_lat, lng: a.base_lng, t: a.assigned_at, label: "Sede" },
    { lat: a.lat, lng: a.lng, t: a.arrives_at, label: "Sul posto" },
    { lat: a.lat, lng: a.lng, t: a.completes_at, label: "Sul posto" },
  ];
}
function onScene(a: Parameters<typeof routeOf>[0], now: number) {
  const pos = alongRoute(routeOf(a), now);
  return !pos.moving && nearM(pos.lat, pos.lng, a.lat, a.lng) < 40;
}
type SceneOrg = { type: BasePin["org_type"]; logo: string | null; n: number };
function sceneBadge(orgs: SceneOrg[]) {
  const chips = orgs.map((o) =>
    `<span style="display:inline-flex;align-items:center;gap:3px;background:#fff;color:#111;border-radius:999px;padding:1px 6px 1px 2px;
       box-shadow:0 1px 3px rgba(0,0,0,.4);font:800 12px system-ui">
       <span style="display:inline-flex;width:16px;height:16px;border-radius:50%;overflow:hidden;align-items:center;justify-content:center">${emblemSvg(o.type, 16, o.logo)}</span>🚑${o.n}</span>`).join("");
  return memoIcon("scene|" + chips, () => L.divIcon({
    className: "",
    html: `<div style="display:flex;gap:3px;white-space:nowrap;pointer-events:none">${chips}</div>`,
    iconSize: [60 * orgs.length, 20], iconAnchor: [-6, 26],
  }));
}

// Per ogni mezzo, solo il servizio più recente, finché il percorso (rientro compreso) non è finito
function onTheRoad<T extends { vehicle_id: string; assigned_at: string; route_ends_at: string }>(list: T[], now: number) {
  const latest = new Map<string, T>();
  for (const a of list) {
    const key = a.vehicle_id ?? String((a as { id?: string }).id ?? ""); // l'elisoccorso non ha un mezzo nel garage
    const cur = latest.get(key);
    if (!cur || a.assigned_at > cur.assigned_at) latest.set(key, a);
  }
  return Array.from(latest.values()).filter((a) => now < new Date(a.route_ends_at).getTime() + 10_000);
}

// Lampeggianti accesi solo nei codici giallo e rosso, mentre viaggia (non al rientro in sede)
function sirens(code: string, pos: { moving: boolean; text: string }) {
  return (code === "giallo" || code === "rosso") && pos.moving && pos.text !== "Rientro in sede";
}

// Ambulanza che si muove in modo fluido: una volta al secondo le si dà la posizione che avrà tra 1 s
// e lo scorrimento lo fa la scheda grafica (transizione CSS su .fs-mv), quindi resta fluido anche se la pagina è impegnata.
// L'icona cambia solo quando cambia verso o lampeggianti.
// passo del movimento: corto, così tra un punto e l'altro il mezzo resta sulla strada anche nelle curve
const STEP_MS = 250;
// da lontano il mezzo è un puntino del colore del codice (i miei col bordo bianco, quelli degli altri più piccoli)
const dotIcons: Record<string, L.DivIcon> = {};
// pallino del mezzo quando la mappa è lontana: colori scelti dall'associazione nel profilo (altrimenti colore del codice)
function dotIcon(code: string, mine: boolean, fill?: string | null, border?: string | null) {
  const k = `${code}|${mine}|${fill ?? ""}|${border ?? ""}`;
  if (!dotIcons[k]) { const d = mine ? 13 : 9;
    const bg = fill ?? (CODE_COLOR as Record<string, string>)[code] ?? "#64748B";
    const bd = border ?? (mine ? "#ffffff" : "rgba(255,255,255,.85)");
    dotIcons[k] = L.divIcon({ className: "", iconSize: [d, d], iconAnchor: [d / 2, d / 2],
      html: `<span style="display:block;width:${d}px;height:${d}px;border-radius:50%;background:${bg};border:${mine ? 2.5 : 2}px solid ${bd};box-shadow:0 0 0 1px rgba(0,0,0,.4)${mine ? ",0 0 6px rgba(37,99,235,.7)" : ""}"></span>` }); }
  return dotIcons[k];
}
// colori dei pallini di tutte le associazioni (caricati una volta ogni 5 minuti)
let dotColors: Record<string, { fill: string | null; border: string | null }> = {};
let dotColorsAt = 0;
async function loadDotColors() {
  if (Date.now() - dotColorsAt < 300_000) return;
  dotColorsAt = Date.now();
  const { data } = await supabase.rpc("org_dot_colors");
  const m: typeof dotColors = {};
  for (const r of (data ?? []) as { org_id: string; fill: string | null; border: string | null }[]) m[r.org_id] = { fill: r.fill, border: r.border };
  dotColors = m;
}
// servizio visto da lontano: triangolino all'ingiù del colore del codice (bordo scuro se ci va un mio mezzo)
function triIcon(color: string, mine: boolean) {
  const w = mine ? 15 : 11, h = Math.round(w * 0.9);
  return memoIcon(`tri|${color}|${mine}`, () => L.divIcon({ className: "", iconSize: [w, h], iconAnchor: [w / 2, h / 2],
    html: `<svg width="${w}" height="${h}" viewBox="0 0 20 18" style="display:block;overflow:visible;filter:drop-shadow(0 0 1px rgba(0,0,0,.6))"><path d="M1.5 1.5 L18.5 1.5 L10 16.5 Z" fill="${color}" stroke="${mine ? "#1D4ED8" : "#fff"}" stroke-width="${mine ? 3 : 2}" stroke-linejoin="round"/></svg>` }));
}
// sede vista da lontano: quadratino coi colori dei pallini dell'associazione
function squareIcon(fill: string, border: string, d: number) {
  return memoIcon(`sq|${fill}|${border}|${d}`, () => L.divIcon({ className: "", iconSize: [d, d], iconAnchor: [d / 2, d / 2],
    html: `<span style="display:block;width:${d}px;height:${d}px;border-radius:${Math.max(2, d / 5)}px;background:${fill};border:2px solid ${border};box-shadow:0 0 0 1px rgba(0,0,0,.4);box-sizing:border-box"></span>` }));
}
// la mia sede a zoom medio: solo il logo, piccolo
function smallLogoIcon(type: BasePin["org_type"], logo: string | null | undefined, hq: boolean) {
  const d = hq ? 30 : 24;
  const bg = type === "rosso_bianco" ? "#DC2626" : type === "arancio_nero" ? "#EA580C" : "#1D4ED8";
  return memoIcon(`sl|${type}|${logo ?? ""}|${hq}`, () => L.divIcon({ className: "", iconSize: [d, d], iconAnchor: [d / 2, d / 2],
    html: `<span style="display:block;width:${d}px;height:${d}px;border-radius:50%;background:${logo ? `#fff center/cover url('${logo}')` : bg};border:2px solid ${hq ? "#F59E0B" : "#fff"};box-shadow:0 1px 4px rgba(0,0,0,.45)"></span>` }));
}
// C-130H visto dall'alto (muso a destra), girato nella direzione del volo
function planeIcon(deg: number, small: boolean) {
  const w = small ? 30 : 46;
  return memoIcon(`plane|${deg}|${small}`, () => L.divIcon({
    className: "",
    html: `<div title="In volo sul C-130H" style="width:${w}px;height:${w}px;transform:rotate(${-deg}deg);filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))">
      <svg viewBox="0 0 64 64" width="${w}" height="${w}">
        <path d="M6 30 L50 29 Q60 30 61 32 Q60 34 50 35 L6 34 Q3 32 6 30Z" fill="#6B7A5A" stroke="#2F3A28" stroke-width="1"/>
        <path d="M28 31 L22 4 L29 4 L38 31Z M28 33 L22 60 L29 60 L38 33Z" fill="#7C8B69" stroke="#2F3A28" stroke-width="1"/>
        <path d="M6 31 L2 20 L7 20 L12 31Z M6 33 L2 44 L7 44 L12 33Z" fill="#7C8B69" stroke="#2F3A28" stroke-width="1"/>
        <rect x="27" y="10" width="6" height="3" rx="1" fill="#2F3A28"/><rect x="28" y="20" width="6" height="3" rx="1" fill="#2F3A28"/>
        <rect x="27" y="51" width="6" height="3" rx="1" fill="#2F3A28"/><rect x="28" y="41" width="6" height="3" rx="1" fill="#2F3A28"/>
        <circle cx="40" cy="32" r="2.2" fill="#fff"/><circle cx="40" cy="32" r="1.3" fill="#2563EB"/><circle cx="40" cy="32" r=".5" fill="#DC2626"/>
      </svg></div>`,
    iconSize: [w, w], iconAnchor: [w / 2, w / 2],
  }));
}
const flying = (text: string) => text.startsWith("✈️ In volo");
const flightDeg = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.round((Math.atan2(b.lat - a.lat, (b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180)) * 180) / Math.PI / 10) * 10;

function MovingMarker({ route, code, makeIcon, zIndexOffset, children, small, mine, dot }: {
  dot?: { fill: string | null; border: string | null } | null;
  route: RoutePoint[]; code: string; zIndexOffset?: number; children?: ReactNode; small?: boolean; mine?: boolean;
  makeIcon: (onScene: boolean, facingRight: boolean) => L.DivIcon;
}) {
  const ref = useRef<L.Marker | null>(null);
  const routeRef = useRef(route); routeRef.current = route;
  const makeRef = useRef(makeIcon); makeRef.current = (sc: boolean, fr: boolean) => (small ? dotIcon(code, !!mine, dot?.fill, dot?.border) : makeIcon(sc, fr));
  const [start] = useState(() => {
    const t = serverNow(); const p = alongRoute(route, t); const ah = alongRoute(route, t + 4000);
    const fl = flying(p.text);
    return { pos: [p.lat, p.lng] as [number, number], key: fl ? `plane|${flightDeg(p, ah)}|${!!small}` : `${!!small}${small ? (dot?.fill ?? "") + (dot?.border ?? "") : ""}|${!sirens(code, p)}|${ah.lng > p.lng}`,
             icon: fl ? planeIcon(flightDeg(p, ah), !!small) : makeRef.current(!sirens(code, p), ah.lng > p.lng) };
  });
  const keyRef = useRef(start.key);
  useEffect(() => {
    const tick = () => {
      const m = ref.current; if (!m) return;
      const t = serverNow();
      const p = alongRoute(routeRef.current, t);
      const ah = alongRoute(routeRef.current, t + 4000);
      const facing = Math.abs(ah.lng - p.lng) < 1e-7 ? keyRef.current.endsWith("true") : ah.lng > p.lng;
      const fl = flying(p.text);   // in volo sul C-130H: si vede l'aereo
      const key = fl ? `plane|${flightDeg(p, ah)}|${!!small}` : `${!!small}${small ? (dot?.fill ?? "") + (dot?.border ?? "") : ""}|${!sirens(code, p)}|${facing}`;
      if (key !== keyRef.current) { keyRef.current = key; m.setIcon(fl ? planeIcon(flightDeg(p, ah), !!small) : makeRef.current(!sirens(code, p), facing)); }
      m.getElement()?.classList.add("fs-mv");
      const next = alongRoute(routeRef.current, t + STEP_MS);
      m.setLatLng([next.lat, next.lng]);
    };
    const first = requestAnimationFrame(tick); // dopo il primo disegno, così la transizione parte
    const iv = setInterval(tick, STEP_MS);
    return () => { cancelAnimationFrame(first); clearInterval(iv); };
  }, [code, small]);
  return <Marker ref={ref} position={start.pos} icon={start.icon} zIndexOffset={zIndexOffset}>{children}</Marker>;
}

// Ambulanza di un altro giocatore: più piccola, con lo stemma della sua associazione
// Lampeggianti accesi: solo le luci sul tetto si illuminano (non tutto il mezzo)
function lightsHtml(w: number) {
  const d = Math.max(4, Math.round(w / 10));
  const dot = (x: number, phase: "a" | "b") =>
    `<span style="position:absolute;top:${Math.round(-d / 3)}px;left:${Math.round(w * x - d / 2)}px;width:${d}px;height:${Math.round(d * 0.7)}px;
      border-radius:${d}px;animation:amb-light-${phase} .5s steps(1) infinite;pointer-events:none"></span>`;
  return dot(0.31, "a") + dot(0.47, "b") + dot(0.52, "a") + dot(0.92, "b");
}

// due stemmi affiancati sopra il mezzo che parte da una sede in gemellaggio
type LogoPair = [{ type: BasePin["org_type"]; logo: string | null }, { type: BasePin["org_type"]; logo: string | null }];
function twinBadgeHtml(p: LogoPair) {
  const one = (x: LogoPair[number]) => `<span style="width:18px;height:18px;border-radius:50%;background:#fff;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 0 2px rgba(0,0,0,.5)">${emblemSvg(x.type, 14, x.logo)}</span>`;
  return `<div style="position:absolute;top:-10px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:1px;white-space:nowrap">${one(p[0])}<span style="font-size:9px">🤝</span>${one(p[1])}</div>`;
}
function otherAmbulanceIcon(onScene: boolean, img: string | null, facingRight: boolean, type: BasePin["org_type"], logo: string | null, pair?: LogoPair | null) {
  if (img && img.includes("h-pegaso")) {
    return L.divIcon({ className: "", html: heliIconHtml(img, facingRight, 78), iconSize: [78, 30], iconAnchor: [39, 15] });
  }
  const pic = img
    ? `<div style="position:relative;transform:scaleX(${facingRight ? -1 : 1})">
         <img src="${img.replace(/\.png$/, "-map.png")}" style="width:48px;height:auto;display:block;opacity:.92" alt=""/>
         ${onScene ? "" : lightsHtml(48)}</div>`
    : `<div style="font-size:22px">🚑</div>`;
  return L.divIcon({
    className: "",
    html: `<div style="position:relative;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))">
             ${pic}
             ${pair ? twinBadgeHtml(pair) : `<div style="position:absolute;top:-8px;left:50%;transform:translateX(-50%);width:18px;height:18px;border-radius:50%;
                         background:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 0 2px rgba(0,0,0,.5)">${emblemSvg(type, 14, logo)}</div>`}
           </div>`,
    iconSize: [48, 26], iconAnchor: [24, 13],
  });
}

// Elisoccorso in volo: più grande, con il rotore che gira e l'ombra a terra
function heliIconHtml(img: string, facingRight: boolean, w: number) {
  const small = img.replace(/-(mis|cri)\.png$/, ".png").replace(/\.png$/, "-map.png");
  return `<div style="position:relative;width:${w}px;animation:heli-bob 1.6s ease-in-out infinite">
            <div style="position:absolute;left:12%;right:12%;bottom:-10px;height:7px;border-radius:50%;background:rgba(0,0,0,.28);filter:blur(2px)"></div>
            <div style="transform:scaleX(${facingRight ? -1 : 1});position:relative">
              <img src="${small}" style="width:${w}px;height:auto;display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.55))" alt=""/>
              <div style="position:absolute;top:${Math.round(w * 0.02)}px;left:${Math.round(w * 0.06)}px;width:${Math.round(w * 0.62)}px;height:3px;
                          border-radius:3px;background:rgba(40,40,40,.55);animation:heli-rotor .18s linear infinite;transform-origin:50% 50%"></div>
            </div>
            <div style="position:absolute;top:-14px;left:50%;transform:translateX(-50%);background:#EA580C;color:#fff;font:700 10px system-ui;
                        padding:1px 5px;border-radius:999px;white-space:nowrap">🚁 ELISOCCORSO</div>
          </div>`;
}

const heliIcons = new Map<string, L.DivIcon>();
function heliMarkerIcon(facingRight: boolean, w: number) {
  const k = `${facingRight}|${w}`;
  let ic = heliIcons.get(k);
  if (!ic) { ic = L.divIcon({ className: "", html: heliIconHtml("/vehicles/h-pegaso.png", facingRight, w), iconSize: [w, Math.round(w * 0.37)], iconAnchor: [w / 2, Math.round(w * 0.18)] }); heliIcons.set(k, ic); }
  return ic;
}

// Ambulanza vista di profilo (immagine del modello), girata verso dove sta andando
function ambulanceIcon(onScene: boolean, img: string | null, facingRight: boolean, pair?: LogoPair | null) {
  if (img && img.includes("h-pegaso")) {
    return L.divIcon({ className: "", html: heliIconHtml(img, facingRight, 92), iconSize: [92, 34], iconAnchor: [46, 17] });
  }
  if (!img) {
    return L.divIcon({
      className: "",
      html: `<div style="font-size:26px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5));
             ${onScene ? "" : "animation:amb-blink .6s steps(1) infinite"}">🚑</div>`,
      iconSize: [30, 30], iconAnchor: [15, 15],
    });
  }
  const small = img.replace(/\.png$/, "-map.png");
  return L.divIcon({
    className: "",
    html: `<div style="position:relative;width:60px;transform:scaleX(${facingRight ? -1 : 1})">
             <img src="${small}" style="width:60px;height:auto;display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))" alt=""/>
             ${onScene ? "" : lightsHtml(60)}
           </div>${pair ? `<div style="position:absolute;inset:0">${twinBadgeHtml(pair)}</div>` : ""}`,
    iconSize: [60, 30], iconAnchor: [30, 15],
  });
}

const REQ: Record<string, string> = {
  ecg: "cardiomonitor (ECG)", defib: "defibrillatore", spinale: "tavola spinale adulti",
  spinale_ped: "tavola spinale pediatrica", collare: "collari cervicali", ked: "KED",
  cucchiaio: "barella a cucchiaio", steccobende: "steccobende",
};

const CODE_COLOR: Record<MissionPin["code"], string> = {
  nessuno: "#3B82F6", verde: "#16A34A", giallo: "#EAB308", rosso: "#DC2626",
};
const CODE_DARK: Record<MissionPin["code"], string> = { nessuno: "#1E40AF", verde: "#14532D", giallo: "#A16207", rosso: "#881337" };

// "5 min fa", "2 ore fa", "3 giorni fa"
function lastSeen(t: string) {
  const m = Math.max(1, Math.round((Date.now() - new Date(t).getTime()) / 60000));
  if (m < 60) return `${m} min fa`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ${h === 1 ? "ora" : "ore"} fa`;
  const d = Math.round(h / 24);
  return `${d} ${d === 1 ? "giorno" : "giorni"} fa`;
}

// Icona della sede: stemma in un quadrato arrotondato con la casetta (i servizi invece sono "gocce"),
// stella sulla sede principale, pallino verde se il proprietario è online
type TwinOrg = { name: string; type: BasePin["org_type"]; logo: string | null };
const XMAS = typeof window !== "undefined" && isXmas();
function baseIcon(type: BasePin["org_type"], mine: boolean, logo?: string | null, online = false, hq = false, color?: string | null, twin?: TwinOrg | null, ally?: AllyBadge | null) {
  const em = mine ? (logo ? 36 : 28) : (logo ? 28 : 20);
  const svg = emblemSvg(type, em, logo);
  const s = mine ? 44 : 34;
  // sede condivisa in gemellaggio: i due loghi affiancati con la stretta di mano in mezzo
  const tw = twin ? emblemSvg(twin.type, mine ? (twin.logo ? 36 : 28) : (twin.logo ? 28 : 20), twin.logo) : "";
  const w = twin ? Math.round(s * 1.9) : s;
  // logo dell'alleanza nell'angolo in basso a destra della sede
  const al = ally ? (ally.logo_url
    ? `<img src="${ally.logo_url}" style="position:absolute;right:-8px;bottom:-8px;width:18px;height:18px;border-radius:50%;object-fit:cover;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.4);background:#fff" />`
    : `<span style="position:absolute;right:-8px;bottom:-8px;width:18px;height:18px;border-radius:50%;background:#EA6A1F;color:#fff;font:900 8px/18px system-ui;text-align:center;border:2px solid #fff">${ally.name.slice(0, 2).toUpperCase()}</span>`) : "";
  return memoIcon(`base|${XMAS}|${type}|${mine}|${logo}|${online}|${hq}|${color ?? ""}|${twin ? twin.type + twin.logo : ""}|${ally ? ally.name + ally.logo_url : ""}`, () => L.divIcon({
    className: "",
    html: `<div class="fs-bpin${mine ? " mine" : ""}" style="position:relative;width:${w}px;height:${s}px;border-radius:${mine ? 14 : 11}px;background:${color ?? "#fff"};display:flex;gap:1px;
           align-items:center;justify-content:center;
           border:${mine ? "3px solid #2563EB" : "2px solid #94A3B8"}">${svg}${twin ? `<span style="font-size:11px;line-height:1">🤝</span>${tw}` : ""}
           <span style="position:absolute;left:-7px;top:-8px;background:${mine ? "linear-gradient(135deg,#3B82F6,#1E3A8A)" : "#64748B"};color:#fff;border-radius:7px;
           font-size:10px;line-height:15px;padding:0 3px;border:1.5px solid #fff">${hq ? "⭐" : (XMAS ? "🎄" : "🏠")}</span>${XMAS && mine ? `<span style="position:absolute;left:50%;top:-15px;transform:translateX(-50%) rotate(-12deg);font-size:16px;line-height:1">🎅</span>` : ""}${online
           ? `<span title="Online" style="position:absolute;top:-3px;right:-3px;width:12px;height:12px;border-radius:50%;
              background:#22C55E;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.25)"></span>` : ""}${al}</div>`,
    iconSize: [w, s], iconAnchor: [w / 2, s / 2],
  }));
}

// Icona del servizio: "goccia" che punta il luogo, colore = codice, simbolo = tipo di servizio
export function missionKind(m: Pick<MissionPin, "category" | "transport">) {
  if (m.transport === "trasferimento") return { glyph: "⇄", label: "Trasferimento tra ospedali" };
  if (m.category === "mare") return { glyph: "≈", label: "Soccorso in mare" };
  if (m.category === "ordinario") return { glyph: "O", label: "Ordinario / dimissione" };
  return { glyph: "✚", label: "Emergenza 118" };
}
const missionIcons = new Map<string, L.DivIcon>();
function missionIcon(m: MissionPin, mineGoing: boolean) {
  const k = `${m.code}|${missionKind(m).glyph}|${m.contestable ? 1 : 0}|${mineGoing ? 1 : 0}`;
  let ic = missionIcons.get(k);
  if (ic) return ic;
  const color = CODE_COLOR[m.code];
  const big = m.contestable ? 34 : 30;
  ic = L.divIcon({
    className: "",
    html: `<div class="fs-mpin c-${m.code}${m.contestable ? " ct" : ""}${mineGoing ? " mine" : ""}" style="width:${big}px;height:${big}px">
      ${m.code === "rosso" ? `<i class="fs-mpin-halo" style="animation-delay:-${(Math.abs(Math.round(m.lat * 1000 + m.lng * 1000)) % 18) / 10}s"></i>` : ""}
      <i class="fs-mpin-drop" style="background:linear-gradient(135deg, ${color}, ${CODE_DARK[m.code]})"></i>
      <b class="fs-mpin-in" style="color:${color === "#EAB308" ? "#854D0E" : color};font-size:${m.category === "mare" ? 17 : 13}px">${missionKind(m).glyph}</b>
      ${m.contestable ? `<span class="fs-mpin-ct">⚔️</span>` : ""}
      ${mineGoing ? `<span class="fs-mpin-me">🚑</span>` : ""}</div>`,
    iconSize: [big, big], iconAnchor: [big / 2, Math.round(big * 1.2)], popupAnchor: [0, -big],
  });
  missionIcons.set(k, ic);
  return ic;
}

// Filtri della mappa (salvati sul dispositivo): servizi per codice/tipo, sedi, mezzi degli altri, punti fissi
type MapFilters = {
  codes: Record<"rosso" | "giallo" | "verde" | "nessuno", boolean>;
  kinds: Record<"e118" | "ordinario" | "trasf" | "mare", boolean>;
  onlyFree: boolean; bases: "tutte" | "alleati" | "mie"; othersVehicles: boolean;
  hospitals: boolean; ports: boolean; events: boolean;
};
const DEFAULT_FILTERS: MapFilters = {
  codes: { rosso: true, giallo: true, verde: true, nessuno: true },
  kinds: { e118: true, ordinario: true, trasf: true, mare: true },
  onlyFree: false, bases: "tutte", othersVehicles: true, hospitals: true, ports: true, events: true,
};
const kindOf = (m: Pick<MissionPin, "category" | "transport">): keyof MapFilters["kinds"] =>
  m.transport === "trasferimento" ? "trasf" : m.category === "mare" ? "mare" : m.category === "ordinario" ? "ordinario" : "e118";

function ZoomGuard() {
  useMapEvents({
    zoomstart: (e) => { e.target.getContainer().classList.add("fs-zooming"); },
    zoomend: (e) => { const c = e.target.getContainer(); requestAnimationFrame(() => requestAnimationFrame(() => c.classList.remove("fs-zooming"))); },
  });
  return null;
}

// Orari dei traghetti nel popup del porto (si caricano quando apri il popup)
function FerryTimes({ portId }: { portId: number }) {
  const [rows, setRows] = useState<{ to_name: string; company: string; departs_at: string; arrives_at: string; minutes: number }[] | null>(null);
  useEffect(() => { supabase.rpc("port_ferries", { p_port: portId }).then(({ data }) => setRows((data as never[]) ?? [])); }, [portId]);
  if (!rows || rows.length === 0) return null;
  const hm = (s: string) => new Date(s).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  const dur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}′` : ""}` : `${m}′`);
  const tomorrow = (s: string) => new Date(s).getDate() !== new Date().getDate();
  return (
    <div style={{ marginTop: 8, borderTop: "1px solid #E2E8F0", paddingTop: 6, minWidth: 220 }}>
      <div style={{ fontWeight: 800, color: "#13294B", marginBottom: 4 }}>⛴ Prossimi traghetti</div>
      {rows.map((r, i) => (
        <div key={i} style={{ display: "flex", gap: 8, fontSize: 12.5, padding: "2px 0", borderBottom: i < rows.length - 1 ? "1px dashed #E2E8F0" : "none" }}>
          <b style={{ width: 42, color: "#EA6A1F" }}>{hm(r.departs_at)}</b>
          <span style={{ flex: 1 }}>→ {r.to_name.replace(/^Porto di /, "")}<br /><span style={{ color: "#64748B", fontSize: 11 }}>{r.company} · {dur(r.minutes)} · arriva {hm(r.arrives_at)}{tomorrow(r.departs_at) ? " (domani)" : ""}</span></span>
        </div>
      ))}
      <div style={{ fontSize: 11, color: "#64748B", marginTop: 4 }}>Le ambulanze s&apos;imbarcano da sole quando una missione di Protezione Civile, un grande evento o un trasferimento è oltre il mare.</div>
    </div>
  );
}

// Zoom e area visibile: aggiornati solo a fine movimento, così la mappa disegna solo quello che si vede
// e da lontano usa puntini leggeri invece di centinaia di simboli.
const FAR_ZOOM = 9.6;
const DOT_ZOOM = 11.5;   // le ambulanze diventano pallini già da qui (più leggero)
function ViewWatcher({ onView }: { onView: (v: { z: number; b: L.LatLngBounds }) => void }) {
  const tm = useRef<ReturnType<typeof setTimeout> | null>(null);
  const map = useMapEvents({
    moveend: () => { if (tm.current) clearTimeout(tm.current); tm.current = setTimeout(() => onView({ z: map.getZoom(), b: map.getBounds().pad(0.5) }), 60); },
  });
  useEffect(() => { onView({ z: map.getZoom(), b: map.getBounds().pad(0.3) }); }, [map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function GameMap() {
  useLiveries();   // livree personalizzate dei mezzi (di tutti)
  const router = useRouter();
  const [missions, setMissions] = useState<MissionPin[]>([]);
  const [fires, setFires] = useState<{ mission_id: string; lat: number; lng: number; severity: number; intensity: number; radius_m: number }[]>([]);
  const [bases, setBases] = useState<BasePin[]>([]);
  const [org, setOrg] = useState<Organization | null>(null);
  const [notes, setNotes] = useState<{ id: string; text: string; href: string; menu?: boolean }[]>([]);
  const [shownFunds, setShownFunds] = useState<number | null>(null);

  const [hiddenNotes, setHiddenNotes] = useState<string[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<MissionPin | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuQ, setMenuQ] = useState("");
  // la barra in basso del telefono ("Altro") apre il menu; da un'altra pagina arriva con ?menu=1
  useEffect(() => {
    const open = () => setMenuOpen(true);
    window.addEventListener("fs-open-menu", open);
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("menu") === "1") {
      setMenuOpen(true); window.history.replaceState(null, "", "/");
    }
    return () => window.removeEventListener("fs-open-menu", open);
  }, []);
  const [legendOpen, setLegendOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [flt, setFlt] = useState<MapFilters>(DEFAULT_FILTERS);
  useEffect(() => { try { const v = localStorage.getItem("fs_map_filters"); if (v) setFlt({ ...DEFAULT_FILTERS, ...JSON.parse(v) }); } catch {} }, []);
  const saveFlt = (next: MapFilters) => { setFlt(next); try { localStorage.setItem("fs_map_filters", JSON.stringify(next)); } catch {} };
  const hiddenCount = Object.values(flt.codes).filter((v) => !v).length + Object.values(flt.kinds).filter((v) => !v).length
    + (flt.onlyFree ? 1 : 0) + (flt.bases !== "tutte" ? 1 : 0) + (flt.othersVehicles ? 0 : 1) + (flt.hospitals ? 0 : 1) + (flt.ports ? 0 : 1) + (flt.events ? 0 : 1);
  const [oneFinger, setOneFinger] = useState(true);
  useEffect(() => { try { if (localStorage.getItem("fs_onefinger") === "0") setOneFinger(false); } catch {} }, []);
  const [tutKey, setTutKey] = useState(0); // riapre il tutorial guidato dal menu
  const [sound, setSound] = useState(true);
  useEffect(() => { setSound(soundOn()); }, []);
  const [notif, setNotif] = useState(false);
  useEffect(() => { setNotif(notifyOn()); }, []);
  // Modalità leggera: si attiva da sola se la mappa va a scatti
  const [perfMode, setPerfModeState] = useState<PerfMode>("auto");
  const [lite, setLite] = useState(false);
  const liteRef = useRef(false);
  useEffect(() => { const m = getPerfMode(); setPerfModeState(m); setLite(m === "on" || (m === "auto" && autoLiteRemembered())); }, []);
  useEffect(() => { liteRef.current = lite; applyLite(lite); }, [lite]);
  useEffect(() => {
    if (perfMode !== "auto" || lite) return;
    return watchFps(() => {
      rememberAutoLite(); setLite(true);
      showToast("⚡ La mappa andava a scatti: ho attivato la modalità leggera (la cambi dal menu, Impostazioni).");
    });
  }, [perfMode, lite]); // eslint-disable-line react-hooks/exhaustive-deps
  const reloadRef = useRef<() => void>(() => {});
  // ambulanze di una sede: caricate quando apro il popup della sede
  const [baseCars, setBaseCars] = useState<Record<string, BaseCar[] | null>>({});
  async function loadBaseCars(id: string) {
    setBaseCars((r) => ({ ...r, [id]: r[id] ?? null }));
    const { data } = await supabase.rpc("base_vehicles", { p_base: id });
    setBaseCars((r) => ({ ...r, [id]: (data as BaseCar[]) ?? [] }));
  }
  // chi sta andando su un servizio: caricato solo quando apro il popup del servizio
  const [responders, setResponders] = useState<Record<string, Responder[] | null>>({});
  const [openMission, setOpenMission] = useState<string | null>(null);
  async function loadResponders(id: string) {
    setResponders((r) => ({ ...r, [id]: r[id] ?? null }));
    const { data } = await supabase.rpc("mission_race2", { p_mission: id });
    setResponders((r) => ({ ...r, [id]: (data as Responder[]) ?? [] }));
  }
  // classifica d'arrivo in tempo reale finché il popup del servizio è aperto
  useEffect(() => {
    if (!openMission) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") loadResponders(openMission); }, 8000);
    return () => clearInterval(t);
  }, [openMission]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [others, setOthers] = useState<OtherAmbulance[]>([]);
  // maxi emergenze senza PMA: ambulanze che fanno la spola con l'ospedale
  const [shuttles, setShuttles] = useState<{ id: string; vehicle_id: string; mission_id: string; call_sign: string; org_name: string; org_type: BasePin["org_type"];
    mine: boolean; vehicle_image: string | null; lat: number; lng: number; hospital: string; h_lat: number; h_lng: number; arrives_at: string; ends_at: string | null }[]>([]);
  const [fleetKey, setFleetKey] = useState(0);
  // carburante: cisterna dell'associazione (1.000 L per sede) e mezzi in riserva
  const [fuel, setFuel] = useState<{ stock: number; cap: number; tanks: number; tanksMax: number; empty: number } | null>(null);
  const fuelAt = useRef(0);
  // elettricità: compare appena hai almeno un'ambulanza elettrica
  const [noVehicles, setNoVehicles] = useState(false);
  const [elec, setElec] = useState<{ n: number; pct: number; charging: number; empty: number } | null>(null);
  const [, setRoadsLoaded] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [now, setNow] = useState(serverNow());
  const fastRef = useRef(false);
  // andamento nel riquadro del profilo: entrate/uscite dell'ultima ora e servizi rubati
  const [stats, setStats] = useState<{ net_1h: number; in_1h: number; out_1h: number; stolen_24h: number; lost_24h: number; services_1h: number } | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);
  // Tutorial guidato: parte da solo per le associazioni nuove (stato nel database); dal menu si ricomincia da capo.
  async function restartTutorial() {
    await supabase.rpc("tutorial_set", { p_step: 0, p_done: false });
    setTutKey((k) => k + 1);
  }
  useEffect(() => {
    if (!org?.id) return;
    const load = () => supabase.rpc("my_quick_stats").then(({ data }) => {
      const r = ((data as { net_1h: number; in_1h: number; out_1h: number; stolen_24h: number; lost_24h: number; services_1h: number }[]) ?? [])[0];
      if (r) setStats({ ...r, net_1h: Number(r.net_1h), in_1h: Number(r.in_1h), out_1h: Number(r.out_1h) });
    });
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000);
    return () => clearInterval(t);
  }, [org?.id]);
  // Donazioni dei cittadini (in base alla reputazione, ogni mattina alle 8)
  const [donation, setDonation] = useState<{ today: number | null; next: number; week: number } | null>(null);
  useEffect(() => {
    if (!org?.id) return;
    const load = () => supabase.rpc("my_donation_info").then(({ data }) => {
      const d = data as { today: number | null; next: number; week: number } | null;
      if (!d) return;
      setDonation(d);
      // la prima volta del giorno: avviso con la donazione ricevuta
      const day = new Date().toLocaleDateString("it-IT");
      try {
        if (d.today && localStorage.getItem("fs_don_seen") !== day) {
          localStorage.setItem("fs_don_seen", day);
          showToast(`💝 I cittadini hanno donato ${Number(d.today).toLocaleString("it-IT")} € grazie alla vostra reputazione!`);
        }
      } catch {}
    });
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 600_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org?.id]);

  // "Localizza": centra la mappa sul mezzo e lo evidenzia per qualche secondo
  const mapRef = useRef<L.Map | null>(null);
  const [mv, setMv] = useState<{ z: number; b: L.LatLngBounds } | null>(null);
  const far = !!mv && mv.z < FAR_ZOOM;
  const dots = !!mv && mv.z < DOT_ZOOM;   // ambulanze come pallini
  const [, setDotTick] = useState(0);
  useEffect(() => { loadDotColors().then(() => setDotTick((n) => n + 1)); const t = setInterval(() => loadDotColors().then(() => setDotTick((n) => n + 1)), 300_000); return () => clearInterval(t); }, []);
  const inView = (lat: number, lng: number) => !mv || mv.b.contains([lat, lng]);
  // un solo C-130H per volo: i mezzi sullo stesso volo (stessi aeroporti) mostrano un aereo solo
  const planeSeen = new Set<string>();
  const onPlaneAlready = (route: RoutePoint[], pos: { text: string; leg: number }) => {
    if (!pos.text.startsWith("✈️ In volo")) return false;
    const k = `${route[pos.leg]?.label}>${route[pos.leg + 1]?.label}`;
    if (planeSeen.has(k)) return true;
    planeSeen.add(k); return false;
  };
  const zoomTo = (lat: number, lng: number) => mapRef.current?.flyTo([lat, lng], 12, { duration: 0.6 });
  const [located, setLocated] = useState<{ vehicle: string; until: number } | null>(null);
  // percorso blu: solo del mezzo selezionato (tocco sul mezzo o "Localizza")
  const [routeFor, setRouteFor] = useState<string | null>(null);
  function locate(vehicleId: string) {
    const a = assignments.filter((x) => x.vehicle_id === vehicleId).sort((x, y) => (x.assigned_at < y.assigned_at ? 1 : -1))[0];
    if (!a) { showToast("Questo mezzo non è in servizio."); return; }
    const pos = alongRoute(routeOf(a), serverNow());
    mapRef.current?.flyTo([pos.lat, pos.lng], Math.max(mapRef.current.getZoom(), 14), { duration: 1.2 });
    setLocated({ vehicle: vehicleId, until: serverNow() + 8000 });
    setRouteFor(vehicleId);
    showToast(`📍 ${a.call_sign}: ${pos.text}`);
  }
  const [upcoming, setUpcoming] = useState<UpcomingEvent[]>([]);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [ports, setPorts] = useState<Port[]>([]);
  const [heliBases, setHeliBases] = useState<Port[]>([]);
  const [boats, setBoats] = useState<Boat[]>([]);
  const [mooring, setMooring] = useState<Boat | null>(null);
  // Barche che portano il paziente in porto e aspettano una mia ambulanza: bandierina "!" sul porto
  const [handoffs, setHandoffs] = useState<Handoff[]>([]);
  useEffect(() => {
    if (!org?.id) return;
    const load = () => supabase.rpc("my_port_handoffs").then(({ data }) => setHandoffs((data as Handoff[]) ?? []));
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 15_000);
    return () => clearInterval(t);
  }, [org?.id, selected]);
  useEffect(() => {
    supabase.rpc("ports_map").then(({ data }) => setPorts((data as Port[]) ?? []));
    supabase.rpc("heli_bases_map").then(({ data }) => setHeliBases((data as Port[]) ?? []));
  }, []);
  useEffect(() => {
    if (!org?.id) return;
    const load = () => supabase.from("my_fleet").select("id,call_sign,status,moor_lat,moor_lng,vehicle_image").eq("boat", true)
      .then(({ data }) => setBoats((data as Boat[]) ?? []));
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000);
    return () => clearInterval(t);
  }, [org?.id]);
  async function moorAt(lat: number, lng: number) {
    if (!mooring) return;
    const b = mooring; setMooring(null);
    const { error } = await supabase.rpc("set_boat_mooring", { p_vehicle: b.id, p_lat: lat, p_lng: lng });
    if (error) { setToast(error.message.includes("TOO_FAR_FROM_PORT") ? "⚓ Troppo lontano dalla costa: ormeggia entro 30 km da un porto."
                          : error.message.includes("VEHICLE_BUSY") ? "⚓ La barca è in servizio: spostala quando è libera." : error.message); return; }
    setBoats((all) => all.map((x) => (x.id === b.id ? { ...x, moor_lat: lat, moor_lng: lng } : x)));
    setToast(`⚓ ${b.call_sign} ormeggiata qui.`);
  }

  useEffect(() => {
    supabase.from("hospitals_map").select("*").then(({ data, error }) => { if (!error) setHospitals((data as Hospital[]) ?? []); });
  }, []);

  useEffect(() => {
    if (!org?.id) return;
    const loadFuel = () => {
    if (document.hidden || Date.now() - fuelAt.current < 20_000) return;
    fuelAt.current = Date.now();
    Promise.all([
      supabase.from("organizations").select("fuel_stock").eq("id", org.id).maybeSingle(),
      supabase.from("bases").select("id", { count: "exact", head: true }).eq("org_id", org.id),
      supabase.from("my_fleet").select("fuel_liters,tank_liters,mine,electric,battery_pct").eq("mine", true),
    ]).then(([o, b, f]) => {
      const all = (f.data as { fuel_liters: number; tank_liters: number; electric: boolean | null; battery_pct: number }[]) ?? [];
      setNoVehicles(!f.error && all.length === 0);
      const list = all.filter((v) => !v.electric);
      const ev = all.filter((v) => v.electric);
      setElec(ev.length ? {
        n: ev.length,
        pct: ev.reduce((t, v) => t + Number(v.battery_pct ?? 0), 0) / ev.length,
        charging: ev.filter((v) => Number(v.battery_pct ?? 0) < 100).length,
        empty: ev.filter((v) => Number(v.battery_pct ?? 0) < 15).length,
      } : null);
      setFuel({
        stock: Number(o.data?.fuel_stock ?? 0), cap: 1000 * Math.max(1, b.count ?? 1),
        tanks: list.reduce((t, v) => t + Number(v.fuel_liters ?? 0), 0),
        tanksMax: list.reduce((t, v) => t + Number(v.tank_liters ?? 80), 0),
        empty: list.filter((v) => Number(v.fuel_liters ?? 0) < 5).length,
      });
    });
    };
    fuelAt.current = 0;   // a ogni cambio (fleetKey) rileggo subito
    loadFuel();
    // la barra si aggiorna da sola: i mezzi consumano e l'automatico fa il pieno dalla cisterna
    const t = setInterval(loadFuel, 60_000);
    const onVis = () => { if (!document.hidden) loadFuel(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [org?.id, fleetKey]);

  // appena un'ambulanza arriva sul posto la corsa si chiude: ricarico subito per vedere chi l'ha persa
  useEffect(() => {
    const t0 = Date.now();
    const next = [...assignments, ...others]
      .filter((a) => a.status === "in_viaggio")
      .map((a) => new Date(a.arrives_at).getTime())
      .filter((t) => t > t0)
      .sort((a, b) => a - b)[0];
    if (!next) return;
    const id = setTimeout(() => reloadRef.current(), Math.min(next - t0 + 6000, 2_147_000_000));
    return () => clearTimeout(id);
  }, [assignments, others]);

  async function refreshOrg() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const { data } = await supabase.from("organizations")
      .select("id,name,type,funds,reputation,logo_url,auto_enabled").eq("owner_id", session.user.id).maybeSingle();
    if (data) setOrg(data as Organization);
  }

  function showToast(text: string) {
    setToast(text);
    setTimeout(() => setToast((t) => (t === text ? null : t)), 6000);
  }

  // Le mie missioni: animazione dell'ambulanza e avviso a fine servizio
  useEffect(() => {
    let prev = new Map<string, string>();
    async function loadAssignments() {
      const { data } = await supabase.from("my_assignments").select("*");
      const list = (data as Assignment[]) ?? [];
      let earned = false;
      for (const a of list) {
        if (prev.get(a.id) && prev.get(a.id) !== "annullata" && prev.get(a.id) !== "conclusa" && a.status === "annullata"
            && !a.route?.some((p) => p.label === "Viaggio annullato")) {
          showToast(`⚔️ ${a.call_sign}: servizio perso, un'altra ambulanza è arrivata prima. Rientra in sede.`);
        }
        // servizio concluso: niente avvisi né animazioni, solo il saldo aggiornato (una richiesta sola)
        if (prev.get(a.id) && prev.get(a.id) !== "conclusa" && a.status === "conclusa") earned = true;
      }
      if (earned) refreshOrg();
      prev = new Map(list.map((a) => [a.id, a.status]));
      fastRef.current = list.some((a) => (isBoat(a) || isHeli(a)) && serverNow() < new Date(a.route_ends_at).getTime());
      setAssignments(list);
      setFleetKey((k) => k + 1);
      // ambulanze degli altri giocatori
      const { data: o } = await supabase.from("live_ambulances").select("*");
      setOthers((o as OtherAmbulance[]) ?? []);
      const { data: sh } = await supabase.rpc("maxi_shuttles");
      setShuttles((sh as typeof shuttles) ?? []);
    }
    loadAssignments();
    reloadRef.current = loadAssignments;
    const t1 = setInterval(() => { if (document.visibilityState === "visible") loadAssignments(); }, 25_000);
    syncClock().then(() => setNow(serverNow()));
    let sec = 0;
    const t2 = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (liteRef.current && ++sec % 3) return;
      setNow(serverNow());
    }, 1000);
    const t3 = setInterval(syncClock, 300_000);
    // con barche o elisoccorso in giro si aggiorna più spesso, per vederli partire subito
    const t4 = setInterval(() => { if (fastRef.current && document.visibilityState === "visible") loadAssignments(); }, 8_000);
    return () => { clearInterval(t1); clearInterval(t2); clearInterval(t3); clearInterval(t4); };
  }, []);

  // saldo in alto: si aggiorna direttamente (niente animazione, che ridisegnava tutta la mappa)
  useEffect(() => { if (org) setShownFunds(org.funds); }, [org?.funds]); // eslint-disable-line react-hooks/exhaustive-deps


  // Richieste e proposte per me (inviti in alleanza, offerte di acquisto): controllo ogni 20 secondi
  useEffect(() => {
    if (!org) return;
    const myId = org.id;
    async function loadNotes() {
      const [inv, off] = await Promise.all([
        supabase.from("alliance_invites").select("id,alliance_id,alliances(name)").eq("org_id", myId),
        supabase.from("acquisition_offers").select("id,price,buyer:organizations!acquisition_offers_buyer_org_fkey(name)")
          .eq("seller_org", myId).eq("status", "in_attesa"),
      ]);
      const list: { id: string; text: string; href: string; menu?: boolean }[] = [];
      for (const i of (inv.data as unknown as { id: string; alliances: { name: string } | null }[]) ?? [])
        list.push({ id: i.id, href: "/alleanza", text: `🤝 Sei invitato nell'alleanza «${i.alliances?.name ?? "?"}»` });
      for (const o of (off.data as unknown as { id: string; price: number; buyer: { name: string } | null }[]) ?? [])
        list.push({ id: o.id, href: "/offerte", text: `💼 ${o.buyer?.name ?? "Un'associazione"} vuole comprarti per ${o.price.toLocaleString("it-IT")} €` });
      // spareggio del concorso livree: avviso a tutti finché non hanno scelto in ogni gruppo
      const { data: ro } = await supabase.rpc("livery_runoff_state");
      const runs = (ro as { grp: number; my_vote: boolean; mine: boolean }[] | null) ?? [];
      const open = Array.from(new Set(runs.map((r) => r.grp))).filter((g) => !runs.some((r) => r.grp === g && r.my_vote) && runs.some((r) => r.grp === g && !r.mine));
      const { data: pr } = await supabase.rpc("my_press_request");
      if (((pr as unknown[]) ?? []).length) list.push({ id: "press-request", href: "/notizie", text: "🎙️ Il FantaGiornale 24 vuole intervistarvi: rispondete alle domande per finire in prima pagina!" });
      const { data: ca } = await supabase.rpc("my_contest_alerts");
      const al = (ca as { challenges_in: number; live: number } | null);
      if (al?.challenges_in) list.push({ id: "challenge-in", menu: true, href: "/tornei?tab=sfide", text: `⚔️ ${al.challenges_in === 1 ? "Un'associazione ti ha sfidato" : `Hai ${al.challenges_in} sfide`}: accetta entro 30 minuti!` });
      if (al?.live) list.push({ id: "contest-live", menu: true, href: "/tornei", text: `🔥 Hai ${al.live === 1 ? "un incontro" : `${al.live} incontri`} in corso: manda più servizi che puoi!` });
      // equipaggi: quanti autisti/soccorritori mancano per far uscire tutte le ambulanze
      const { data: cs } = await supabase.rpc("my_crew_shortage");
      const sh = cs as { vehicles: number; missing_drivers: number; missing_rescuers: number } | null;
      if (sh && (sh.missing_drivers > 0 || sh.missing_rescuers > 0))
        list.push({ id: "crew-shortage", href: "/squadra", text: `🧑‍✈️ Ti mancano ${[sh.missing_drivers ? `${sh.missing_drivers} autisti` : "", sh.missing_rescuers ? `${sh.missing_rescuers} soccorritori` : ""].filter(Boolean).join(" e ")} per far uscire tutte le tue ${sh.vehicles} ambulanze: compra volontari in Squadra` });
      if (open.length) list.push({ id: "livery-runoff", href: "/classifica?livree=1", text: "⚖️ Pareggio nel concorso livree: vota la più bella tra le livree a pari voti!" });
      setNotes(list);
    }
    loadNotes();
    const t = setInterval(() => { if (document.visibilityState === "visible") loadNotes(); }, 60_000);
    return () => clearInterval(t);
  }, [org]);

  // Meteo attuale (cambia ogni 3 ore): influisce su quanti servizi escono e su quanto pagano
  const [weather, setWeather] = useState<{ kind: string; icon: string; label: string; reward: number; night: boolean;
                                            night_bonus: number; ends_at: string } | null>(null);
  useEffect(() => {
    const load = () => supabase.rpc("current_weather").then(({ data }) => { if (data) setWeather(data); });
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 5 * 60_000);
    return () => clearInterval(t);
  }, []);

  // Notifiche: nuove maxi-emergenze/incendi, obiettivi pronti, nuove proposte (solo con la scheda in secondo piano)
  const seenBig = useRef<Set<string> | null>(null);
  useEffect(() => {
    const big = missions.filter((m) => m.category === "grande_evento" && !m.event_id && m.status === "aperta");
    if (seenBig.current === null) { seenBig.current = new Set(big.map((m) => m.id)); return; }
    for (const m of big) {
      if (seenBig.current.has(m.id)) continue;
      seenBig.current.add(m.id);
      notify(m.venue === "AIB" ? "🔥 Nuovo incendio boschivo" : "🆘 Maxi-emergenza!", m.title, m.id);
    }
  }, [missions]);
  const prevNotes = useRef(-1);
  useEffect(() => {
    if (notes.length > prevNotes.current && prevNotes.current >= 0) notify("📬 Nuova proposta", notes[notes.length - 1]?.text ?? "", "notes");
    prevNotes.current = notes.length;
  }, [notes]);

  // Officina: mezzi guasti + segnalazioni dei volontari non lette (pallino nel menu)
  const [shopAlerts, setShopAlerts] = useState(0);
  const [novUnseen, setNovUnseen] = useState(false);
  // richieste di personale delle altre associazioni: avviso sulla mappa + notifica del browser
  const [staffNew, setStaffNew] = useState(0);
  useEffect(() => {
    if (!org) return;
    let first = true;
    const shown = new Set<string>();
    const load = async () => {
      const { data } = await supabase.rpc("staff_requests_open");
      const list = ((data as { id: string; mine: boolean; org_name: string; roles: Record<string, number>; helped: number }[]) ?? []);
      let seen: string[] = []; try { seen = JSON.parse(localStorage.getItem("fs_staff_seen") ?? "[]"); } catch {}
      const others = list.filter((r) => !r.mine);
      const fresh = others.filter((r) => !seen.includes(r.id));
      setStaffNew(fresh.length);
      for (const r of fresh) if (!shown.has(r.id)) {
        shown.add(r.id);
        const n = (Object.values(r.roles) as number[]).reduce((a, b) => a + b, 0);
        const txt = `📢 ${r.org_name} è a corto di personale: servono ${n} volontari per far partire le ambulanze. Menu → Richieste di personale`;
        if (!first || fresh.length <= 2) showToast(txt);
        notify("📢 Serve personale", `${r.org_name} cerca ${n} volontari`, "staff-" + r.id);
      }
      const mine = list.find((r) => r.mine);
      if (mine) {
        const k = "fs_staff_helped_" + mine.id; const before = Number(localStorage.getItem(k) ?? "0");
        if (mine.helped > before) { showToast(`🙌 Ti hanno prestato ${mine.helped - before} volontari: li trovi in Squadra.`); localStorage.setItem(k, String(mine.helped)); }
      }
      first = false;
    };
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible" || notifyOn()) load(); }, 45_000);
    return () => clearInterval(t);
  }, [org?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [baseColors, setBaseColors] = useState<Record<string, string>>({});
  const [baseTwins, setBaseTwins] = useState<Record<string, TwinOrg>>({});
  const [orgAlly, setOrgAlly] = useState<Record<string, AllyBadge>>({});
  const twinPairs = useMemo(() => {
    const m: Record<string, LogoPair> = {};
    for (const b of bases) { const t = baseTwins[b.id]; if (t) m[`${b.lat.toFixed(4)},${b.lng.toFixed(4)}`] = [{ type: b.org_type, logo: b.logo_url ?? null }, { type: t.type, logo: t.logo }]; }
    return m;
  }, [bases, baseTwins]);
  const pairAt = (lat?: number | null, lng?: number | null) => (lat == null || lng == null ? null : twinPairs[`${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`] ?? null);
  useEffect(() => {
    const v = novitaUnseen(); setNovUnseen(v);
    if (v) setTimeout(() => showToast(`🆕 Novità: ${NOVITA[0].title}. Apri il menu → Novità del gioco`), 2500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!org?.id) return;
    const oid = org.id;
    async function loadShop() {
      if (document.visibilityState !== "visible") return;
      const [r, i] = await Promise.all([
        supabase.from("vehicle_reports").select("id", { count: "exact", head: true }).eq("org_id", oid).is("seen_at", null),
        supabase.from("vehicles").select("id", { count: "exact", head: true }).eq("org_id", oid).eq("issue_open", true),
      ]);
      setShopAlerts((r.count ?? 0) + (i.count ?? 0));
    }
    loadShop();
    const t = setInterval(loadShop, 60_000);
    return () => clearInterval(t);
  }, [org?.id]);

  // Obiettivi completati da ritirare (pallino nel menu)
  const [objReady, setObjReady] = useState(0);
  useEffect(() => {
    if (!org) return;
    async function loadObj() {
      const { data } = await supabase.rpc("my_objectives");
      const list = (data as { progress: number; target: number; claimed: boolean }[] | null) ?? [];
      const ready = list.filter((o) => !o.claimed && o.progress >= o.target).length;
      setObjReady((prev) => {
        if (ready > prev) notify("🎯 Obiettivo completato", "Hai un premio da ritirare nella pagina Obiettivi.", "obiettivi");
        return ready;
      });
    }
    loadObj();
    const t = setInterval(() => { if (document.visibilityState === "visible") loadObj(); }, 120_000);
    return () => clearInterval(t);
  }, [org?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // strade nuove arrivate: un solo ridisegno ogni 3 s al massimo
  useEffect(() => { onRoadsLoaded(() => setRoadsLoaded((n) => n + 1)); return () => onRoadsLoaded(null); }, []);
  // Scarica le strade vere dei tratti in movimento dei servizi in corso
  // Prima i tratti che si vedono sulla mappa (i miei per primi); quelli degli altri fuori vista non si scaricano:
  // con centinaia di mezzi in tutta Italia la coda era lunghissima e intanto si vedevano linee dritte.
  useEffect(() => {
    const tNow = serverNow();
    const box = mv ? mv.b.pad(0.25) : null;
    const list: (readonly [Assignment | OtherAmbulance, boolean])[] = [...assignments.map((x) => [x, true] as const), ...others.map((x) => [x, false] as const)];
    for (const [a, mine] of list) {
      if (a.status === "conclusa" || !a.route?.length) continue;
      let ahead = 0;
      for (let i = 0; i < a.route.length - 1; i++) {
        const p = a.route[i], q = a.route[i + 1];
        if (new Date(q.t).getTime() < tNow) continue; // tratto già percorso: non serve
        if (p.lat === q.lat && p.lng === q.lng) continue;
        if (isSea(p) || isSea(q) || ferrySeg(p, q)) continue; // barche, traghetti e aerei vanno in linea dritta
        const vis = !box || box.contains([p.lat, p.lng]) || box.contains([q.lat, q.lng])
          || box.intersects(L.latLngBounds([p.lat, p.lng], [q.lat, q.lng]));
        if (!mine && (!vis || dots)) { ahead++; continue; }
        if (!mine && new Date(p.t).getTime() > tNow + 120_000) continue;   // degli altri basta il tratto che stanno facendo adesso
        fetchLeg(p, q, (vis ? 0 : 4) + (mine ? 0 : 1) + Math.min(2, ahead++));
      }
    }
  }, [assignments, others, mv, dots]);

  // Sessione: se sei loggato ma senza associazione vai all'onboarding.
  // IMPORTANTE: se la query fallisce (server lento/riavvio) NON mandare in onboarding: si riprova,
  // altrimenti un giocatore che ha già un'associazione rischia di "ricominciare da capo".
  useEffect(() => {
    let cancelled = false; let tries = 0;
    async function gate() {
      const { data: { session } } = await supabase.auth.getSession();
      if (cancelled) return;
      if (!session) { setLoggedIn(false); return; }
      setLoggedIn(true);
      const { data, error } = await supabase.from("organizations")
        .select("id,name,type,funds,reputation,logo_url,auto_enabled").eq("owner_id", session.user.id).maybeSingle();
      if (cancelled) return;
      if (error) { if (tries++ < 6) setTimeout(gate, 2500); return; } // errore transitorio: riprova, non resettare
      if (!data) { router.replace("/onboarding"); return; }
      const { count, error: bErr } = await supabase.from("bases").select("id", { count: "exact", head: true }).eq("org_id", data.id);
      if (cancelled) return;
      if (bErr) { if (tries++ < 6) setTimeout(gate, 2500); return; }
      if (count === 0) { router.replace("/nuova-sede"); return; }
      setOrg(data as Organization);
      const { data: prof } = await supabase.from("profiles").select("is_admin").eq("id", session.user.id).maybeSingle();
      if (!cancelled) setIsAdmin(!!prof?.is_admin);
    }
    gate();
    return () => { cancelled = true; };
  }, [router]);

  useEffect(() => {
    // servizi ogni 15 s; sedi ogni minuto; eventi ogni 5 minuti (cambiano di rado)
    let n = 0;
    async function load() {
      const in24h = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
      const withBases = n % 4 === 0, withEvents = n % 20 === 0;
      n++;
      const [m, b, ev, wf] = await Promise.all([
        supabase.from("missions_map").select("*"),
        withBases ? supabase.from("bases_map").select("*") : Promise.resolve(null),
        withEvents ? supabase.from("events_map").select("id,title,kind,starts_at,show_at,time_confirmed,venue,slots,reward_funds,lat,lng")
          .gt("starts_at", new Date().toISOString()).lt("starts_at", in24h).order("starts_at") : Promise.resolve(null),
        supabase.from("wildfires_map").select("mission_id,lat,lng,severity,intensity,radius_m"),
      ]);
      if (ev && !ev.error) setUpcoming((ev.data as UpcomingEvent[]) ?? []);
      if (m.error) { setError(`Il server è lento, riprovo tra poco…`); return; }
      setError(null);
      setMissions((m.data as MissionPin[]) ?? []);
      if (wf && !wf.error) setFires((wf.data as typeof fires) ?? []);
      if (b && !b.error) {
        setBases((b.data as BasePin[]) ?? []);
        supabase.rpc("base_colors").then(({ data, error }) => {
          if (!error) setBaseColors(Object.fromEntries(((data as { id: string; color: string }[]) ?? []).map((r) => [r.id, r.color])));
        });
        loadOrgAlliances().then(setOrgAlly);
        supabase.rpc("base_twins").then(({ data, error }) => {
          if (!error) setBaseTwins(Object.fromEntries(((data as { base_id: string; twin_name: string; twin_type: BasePin["org_type"]; twin_logo: string | null }[]) ?? [])
            .map((r) => [r.base_id, { name: r.twin_name, type: r.twin_type, logo: r.twin_logo }])));
        });
      }
    }
    load();
    // aggiornamento ogni 12 secondi (niente tempo reale: pesava troppo sul server)
    const poll = setInterval(() => { if (document.visibilityState === "visible") load(); }, 15_000);
    return () => clearInterval(poll);
  }, []);

  async function logout() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  // chi è fermo sul posto di ogni servizio: logo dell'associazione e numero di ambulanze
  const sceneCount = new Map<string, { lat: number; lng: number; orgs: Map<string, SceneOrg> }>();
  const addScene = (lat: number, lng: number, orgId: string, type: BasePin["org_type"], logo: string | null) => {
    const k = `${lat.toFixed(5)},${lng.toFixed(5)}`;
    const cur = sceneCount.get(k) ?? { lat, lng, orgs: new Map<string, SceneOrg>() };
    const o = cur.orgs.get(orgId) ?? { type, logo, n: 0 };
    o.n += 1; cur.orgs.set(orgId, o); sceneCount.set(k, cur);
  };
  const myAlliance = bases.find((b) => b.org_id === org?.id)?.alliance ?? null;
  const showBase = (b: BasePin) => b.org_id === org?.id || flt.bases === "tutte"
    || (flt.bases === "alleati" && !!myAlliance && b.alliance === myAlliance);
  // i servizi dove sta andando un mio mezzo si vedono sempre
  // servizi che i miei mezzi hanno già lasciato (verso l'ospedale o la sede): spariscono subito, senza aspettare il server
  const leftScene = new Set<string>(), stillThere = new Set<string>();
  for (const a of assignments) {
    if (a.status === "annullata" || !a.route?.length || now >= new Date(a.route_ends_at).getTime()) continue;
    const k = `${a.lat.toFixed(4)},${a.lng.toFixed(4)}`;
    let until = 0;
    for (const p of a.route) if (Math.abs(p.lat - a.lat) < 0.0008 && Math.abs(p.lng - a.lng) < 0.0008) until = Math.max(until, new Date(p.t).getTime());
    if (until && now > until) leftScene.add(k); else stillThere.add(k);
  }
  const goneKey = Array.from(leftScene).filter((k) => !stillThere.has(k)).sort().join("|");
  const gone = new Set(goneKey ? goneKey.split("|") : []);
  const showMission = (m: MissionPin) => !gone.has(`${m.lat.toFixed(4)},${m.lng.toFixed(4)}`) && ((m.my_vehicles ?? 0) > 0 || (flt.codes[m.code] && flt.kinds[kindOf(m)]
    && (!flt.onlyFree || (m.status === "aperta" && m.slots_taken < m.slots_total) || !!m.contestable)));
  // l'elisoccorso resta sempre visibile (anche quando è sul posto), non entra nel conteggio dei mezzi sul posto
  if (org) for (const a of onTheRoad(assignments, now)) if (onScene(a, now) && !isHeli(a)) addScene(a.lat, a.lng, org.id, org.type, org.logo_url ?? null);
  if (flt.othersVehicles) for (const a of onTheRoad(others, now)) if (onScene(a, now) && !isHeli(a)) addScene(a.lat, a.lng, a.org_id, a.org_type, a.logo_url);

  return (
    <div style={{ position: "relative", fontFamily: "system-ui, sans-serif" }}>
      {/* Barra in alto: associazione e soldi */}
      <div className="fs-top">
        {org ? (
          <div className="fs-org-wrap" style={{ position: "relative", minWidth: 0 }}>
          <button className="fs-pill" onClick={() => setStatsOpen((o) => !o)} title="Andamento dell'associazione">
            <FactionEmblem type={org.type} size={34} logo={org.logo_url} />
            <span className="fs-pill-text">
              <span className="fs-name">{org.name}</span>
              {org.auto_enabled && <span className="fs-auto">🤖 AUTO</span>}
              <span className="fs-money">💶 {(shownFunds ?? org.funds).toLocaleString("it-IT")} € <span className="fs-rep">⭐ {org.reputation}</span></span>
              {stats && (
                <span className="fs-chips">
                  <span title="Entrate meno uscite nell'ultima ora" style={{ color: stats.net_1h >= 0 ? "#15803D" : "#DC2626" }}>
                    {stats.net_1h >= 0 ? "📈" : "📉"} {stats.net_1h >= 0 ? "+" : "−"}{shortEuro(Math.abs(stats.net_1h))}/h
                  </span>
                  <span title="Servizi rubati nelle ultime 24 ore">🥷 {stats.stolen_24h}</span>
                  <span title="Servizi persi nelle ultime 24 ore" style={{ color: "#B45309" }}>😤 {stats.lost_24h}</span>
                </span>
              )}
            </span>
          </button>
          {statsOpen && stats && (
            <div className="fs-stats-pop" onClick={(e) => e.stopPropagation()}>
              <div className="fs-stats-head">📊 Andamento</div>
              <div className="fs-stats-body">
              <div className="fs-stat-row"><span>💚 Entrate ultima ora</span><strong style={{ color: "#15803D" }}>+{Number(stats.in_1h).toLocaleString("it-IT")} €</strong></div>
              <div className="fs-stat-row"><span>❤️ Uscite ultima ora</span><strong style={{ color: "#DC2626" }}>−{Number(stats.out_1h).toLocaleString("it-IT")} €</strong></div>
              <div className="fs-stat-row" style={{ borderTop: "1px solid #eee", paddingTop: 4 }}>
                <span>{stats.net_1h >= 0 ? "📈 Sei in positivo" : "📉 Sei in negativo"}</span>
                <strong style={{ color: stats.net_1h >= 0 ? "#15803D" : "#DC2626" }}>{stats.net_1h >= 0 ? "+" : "−"}{Math.abs(Number(stats.net_1h)).toLocaleString("it-IT")} €</strong>
              </div>
              <div className="fs-stat-row"><span>🚑 Servizi conclusi (1 ora)</span><strong>{stats.services_1h}</strong></div>
              <div className="fs-stat-row"><span>🥷 Servizi rubati (24 ore)</span><strong style={{ color: "#15803D" }}>{stats.stolen_24h}</strong></div>
              <div className="fs-stat-row"><span>😤 Servizi persi (24 ore)</span><strong style={{ color: "#B45309" }}>{stats.lost_24h}</strong></div>
              {donation && (
                <div style={{ marginTop: 8, background: "#FDF2F8", border: "1px solid #FBCFE8", borderRadius: 10, padding: "8px 10px" }}>
                  <div style={{ fontWeight: 800, color: "#9D174D" }}>💝 Donazioni dei cittadini</div>
                  {donation.today
                    ? <div className="fs-stat-row"><span>Ricevute oggi</span><strong style={{ color: "#15803D" }}>+{Number(donation.today).toLocaleString("it-IT")} €</strong></div>
                    : null}
                  <div className="fs-stat-row"><span>{donation.today ? "Domattina alle 8" : "Alle 8 di mattina"}</span><strong>{donation.next > 0 ? `~${Number(donation.next).toLocaleString("it-IT")} €` : "—"}</strong></div>
                  {donation.week > 0 && <div className="fs-stat-row"><span>Ultimi 7 giorni</span><strong>{Number(donation.week).toLocaleString("it-IT")} €</strong></div>}
                  <div style={{ fontSize: 11, color: "#831843", marginTop: 2 }}>
                    {donation.next > 0 ? "Più ⭐ reputazione hai, più i cittadini donano." : "Servono almeno 10 ⭐ di reputazione: fai servizi e obiettivi."}
                  </div>
                </div>
              )}
              <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                <button className="fs-stat-btn" onClick={() => router.push("/finanze")}>📊 Entrate e uscite</button>
                <button className="fs-stat-btn" onClick={() => router.push("/classifica")}>🏆 Classifica</button>
                <button className="fs-stat-btn" onClick={() => router.push("/associazione")}>🪪 Profilo</button>
              </div>
              </div>
            </div>
          )}
          </div>
        ) : loggedIn === false ? (
          <button className="fs-pill" onClick={() => router.push("/login")} style={{ fontWeight: 700 }}>Accedi / Registrati</button>
        ) : null}
        {org && fuel && (
          <button className="fs-fleet-btn fs-fuel-btn" onClick={() => router.push("/garage")}
                  title={`Gasolio nella cisterna per rifornire i mezzi: ${Math.round(fuel.stock)} L su ${fuel.cap} L. Tocca per andare al benzinaio.`}>
            {(() => {
              const pct = Math.max(0, Math.min(100, (fuel.stock / fuel.cap) * 100));
              const col = pct <= 0 ? "#9CA3AF" : pct < 20 ? "#DC2626" : pct < 50 ? "#EAB308" : "#16A34A";
              return (
                <>
                  <span className="fs-fuel-head">
                    <span>⛽ <span className="fs-fuel-word">Gasolio </span><strong style={{ color: pct < 20 ? "#DC2626" : "inherit" }}>{Math.round(fuel.stock).toLocaleString("it-IT")} L</strong></span>
                    <span className="fs-fuel-extra" style={{ color: "#888", fontWeight: 500 }}>/ {fuel.cap.toLocaleString("it-IT")}</span>
                  </span>
                  <span className="fs-fuel-bar"><span style={{ width: `${pct}%`, background: col }} /></span>
                  {fuel.empty > 0 && (
                    <span className="fs-fuel-note" style={{ color: "#DC2626" }}>
                      ⚠️ {fuel.empty} a secco
                    </span>
                  )}
                </>
              );
            })()}
          </button>
        )}
        {org && elec && (
          <button className="fs-fleet-btn fs-fuel-btn" onClick={() => setFleetKey((k) => k + 1)}
                  title={`Batteria media delle tue ${elec.n} ambulanze elettriche. Si ricaricano in 1 minuto quando sono ferme in sede.`}>
            {(() => {
              const pct = Math.max(0, Math.min(100, elec.pct));
              const col = pct < 20 ? "#DC2626" : pct < 50 ? "#EAB308" : "#16A34A";
              return (
                <>
                  <span className="fs-fuel-head">
                    <span>⚡ <span className="fs-fuel-word">Elettricità </span><strong style={{ color: pct < 20 ? "#DC2626" : "inherit" }}>{Math.round(pct)}%</strong></span>
                    <span className="fs-fuel-extra" style={{ color: "#888", fontWeight: 500 }}>{elec.n} {elec.n === 1 ? "mezzo" : "mezzi"}</span>
                  </span>
                  <span className="fs-fuel-bar"><span style={{ width: `${pct}%`, background: col }} /></span>
                  {elec.charging > 0 && (
                    <span className="fs-fuel-note" style={{ color: "#15803D" }}>🔌 {elec.charging}<span className="fs-fuel-word"> in ricarica</span></span>
                  )}
                </>
              );
            })()}
          </button>
        )}
        {weather && (() => {
          const bonus = Math.round(((weather.reward * (weather.night ? weather.night_bonus : 1)) - 1) * 100);
          const until = new Date(weather.ends_at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
          const text = `${weather.label}${weather.night ? " · Notte: emergenze pagate di più" : ""}. ` +
            (bonus > 0 ? `I nuovi servizi pagano +${bonus}%. ` : "") + `Fino alle ${until}.`;
          return (
            <button className="fs-fleet-btn fs-weather-btn" title={text} onClick={() => showToast(`${weather.icon} ${text}`)}>
              <span className="fs-weather-ico">{weather.night && weather.kind === "sereno" ? "🌃" : weather.icon}</span>
              {bonus > 0 && <strong className="fs-weather-bonus">+{bonus}%</strong>}
            </button>
          );
        })()}
      </div>

      {/* Le mie ambulanze con il conto alla rovescia */}
      {org && <FleetPanel jobs={assignments} now={now} refreshKey={fleetKey} orgType={org.type} onLocate={locate}
                          onChanged={(msg) => {
                            showToast(msg);
                            supabase.from("my_assignments").select("*").then(({ data }) => setAssignments((data as Assignment[]) ?? []));
                          }} />}

      {/* Richieste e proposte: ben visibili sulla mappa */}
      {notes.filter((n) => !n.menu && !hiddenNotes.includes(n.id)).length > 0 && (
        <div className="fs-notes">
          {notes.filter((n) => !n.menu && !hiddenNotes.includes(n.id)).map((n) => (
            <div key={n.id} className="fs-note">
              <span style={{ fontSize: 22 }}>📬</span>
              <div style={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: 14 }}>{n.text}</div>
              <button onClick={() => router.push(n.href)}
                      style={{ border: "none", background: "#fff", color: "#B45309", fontWeight: 800, borderRadius: 8,
                               padding: "7px 12px", cursor: "pointer", whiteSpace: "nowrap" }}>Rispondi</button>
              <button onClick={() => setHiddenNotes((h) => [...h, n.id])} aria-label="Nascondi"
                      style={{ border: "none", background: "transparent", color: "#fff", fontSize: 18, cursor: "pointer", padding: 2 }}>✕</button>
            </div>
          ))}
        </div>
      )}

      {/* Nessuna ambulanza: guida al primo acquisto */}
      {org && noVehicles && (
        <div className="fs-first">
          <div style={{ fontSize: 30 }}>🚑</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800 }}>Non hai ancora un&apos;ambulanza</div>
            <div style={{ fontSize: 13, opacity: 0.9 }}>Comprane una nel Garage: ti guido passo passo. Poi tocca un servizio sulla mappa.</div>
          </div>
          <button onClick={() => router.push("/garage")}
                  style={{ border: "none", background: "#fff", color: "#C2410C", fontWeight: 800, borderRadius: 10, padding: "10px 14px", cursor: "pointer", whiteSpace: "nowrap" }}>
            Compra ora →
          </button>
        </div>
      )}


      {/* Modalità scura */}
      <ThemeToggle className="fs-theme-btn" />

      {/* Chat tra giocatori */}
      {org && <ChatPanel orgId={org.id} />}

      {/* Menu hamburger: si apre da sinistra verso destra */}
      {org && (
        <>
          <button className="fs-burger" onClick={() => setMenuOpen(true)} aria-label="Apri il menu">
            <span /><span /><span />
            {notes.length + objReady + staffNew + (novUnseen ? 1 : 0) > 0 && <b className="fs-badge">{notes.length + objReady + staffNew + (novUnseen ? 1 : 0)}</b>}
          </button>
          <div className={`fs-drawer-bg${menuOpen ? " open" : ""}`} onClick={() => setMenuOpen(false)} />
          <nav className={`fs-drawer${menuOpen ? " open" : ""}`} aria-hidden={!menuOpen}>
            <div className="fs-drawer-head">
              <FactionEmblem type={org.type} size={38} logo={org.logo_url} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="fs-drawer-name">{org.name} <BetaChip /></div>
                <div className="fs-drawer-sub">💶 {(shownFunds ?? org.funds).toLocaleString("it-IT")} € · ⭐ {org.reputation}</div>
              </div>
              <button className="fs-drawer-x" onClick={() => setMenuOpen(false)} aria-label="Chiudi">✕</button>
            </div>
            <button className="fs-drawer-item" onClick={() => { setMenuOpen(false); setTimeout(() => (document.querySelector(".fs-help-fab") as HTMLButtonElement | null)?.click(), 250); }}
                    style={{ background: "#FFF1E7", marginBottom: 4 }}>
              <img src="/logo-192.jpg" alt="" style={{ width: 38, height: 38, borderRadius: "50%", flexShrink: 0 }} />Come si gioca
            </button>
            {(() => {
              type It = [string, string, string, string];
              const groups: [string, It[]][] = MENU.map(([g, items]) => [g, items.map(([i, l, h]) => [i, h === "/automatico" && org.auto_enabled ? "Automatica ON" : l, "", h] as It)]);
              if (isAdmin) groups.push(["Admin", [["🛠️", "Admin", "#7C3AED", "/admin"]]]);
              const badgeOf = (href: string) => href === "/alleanza" ? notes.filter((n) => n.href === "/alleanza").length
                : href === "/offerte" ? notes.filter((n) => n.href === "/offerte").length
                : href === "/obiettivi" ? objReady : href === "/officina" ? shopAlerts : href === "/novita" ? (novUnseen ? 1 : 0) : href === "/personale" ? staffNew : href === "/tornei" ? notes.filter((n) => n.menu).length : 0;
              const q = menuQ.trim().toLowerCase();
              const shown = groups.map(([g, items]) => [g, items.filter(([, l]) => !q || l.toLowerCase().includes(q) || g.toLowerCase().includes(q))] as [string, It[]])
                                  .filter(([, items]) => items.length);
              const toggles: [string, string, boolean | null, () => void][] = [
                [sound ? "🔊" : "🔇", "Suoni", sound, () => { const v = !sound; setSound(v); setSoundOn(v); if (v) playSound("dispatch"); }],
                ["⚡", perfMode === "on" ? "Leggera: sempre" : perfMode === "off" ? "Leggera: mai" : lite ? "Leggera: auto (attiva)" : "Leggera: auto", perfMode === "on" ? true : perfMode === "off" ? false : null, () => {
                  const m: PerfMode = perfMode === "auto" ? "on" : perfMode === "on" ? "off" : "auto";
                  setPerfMode(m); setPerfModeState(m); setLite(m === "on");
                  showToast(m === "on" ? "⚡ Modalità leggera sempre attiva" : m === "off" ? "Modalità leggera spenta: animazioni sempre accese"
                            : "⚡ Modalità leggera automatica: si accende da sola se la mappa va a scatti");
                }],
                ["👆", "Zoom col pollice", oneFinger, () => {
                  const v = !oneFinger; setOneFinger(v); try { localStorage.setItem("fs_onefinger", v ? "1" : "0"); } catch {}
                  showToast(v ? "👆 Zoom col pollice: appoggia il dito vicino al bordo destro o sinistro e scorri in su per avvicinare, in giù per allontanare." : "Zoom col pollice spento.");
                }],
                ...(notifySupported() ? [[notif ? "🔔" : "🔕", "Notifiche", notif, () => {
                  setNotifyOn(!notif).then((v) => {
                    setNotif(v);
                    showToast(v ? "🔔 Ti avviso di maxi-emergenze, incendi, obiettivi pronti e proposte quando il gioco è in un'altra scheda."
                                : notif ? "🔕 Notifiche spente." : "Il browser non ha dato il permesso per le notifiche.");
                  });
                }] as [string, string, boolean | null, () => void]] : []),
              ];
              return (
                <>
                  {notes.filter((n) => n.menu).map((n) => (
                    <button key={n.id} className="fs-menu-alert" onClick={() => { setMenuOpen(false); setMenuQ(""); router.push(n.href); }}>
                      <span style={{ flex: 1, minWidth: 0 }}>{n.text}</span><b>Apri ›</b>
                    </button>
                  ))}
                  <input className="fs-menu-search" value={menuQ} onChange={(e) => setMenuQ(e.target.value)} placeholder="🔎 Cerca nel menu…" />
                  {shown.map(([group, items]) => (
                    <Fragment key={group}>
                      <div className="fs-drawer-group">{group}</div>
                      <div className="fs-mgrid">
                        {items.map(([icon, label, , href]) => {
                          const badge = badgeOf(href);
                          return (
                            <button key={href} className="fs-mtile" onClick={() => { setMenuOpen(false); setMenuQ(""); router.push(href); }}>
                              <AppIcon name={icon} size={46} />
                              <span className="fs-mtile-l">{label}</span>
                              {badge > 0 && <b className="fs-mtile-b">{badge}</b>}
                            </button>
                          );
                        })}
                      </div>
                    </Fragment>
                  ))}
                  {shown.length === 0 && <div style={{ padding: "10px 16px", color: "#64748B", fontSize: 13 }}>Nessuna voce trovata.</div>}
                  {!q && (
                    <>
                      <div className="fs-drawer-group">Impostazioni</div>
                      <div className="fs-mset">
                        {toggles.map(([icon, label, on, act]) => (
                          <button key={label} className="fs-mset-row" onClick={act}>
                            <span style={{ fontSize: 17 }}>{icon}</span><span style={{ flex: 1 }}>{label}</span>
                            <span className={`fs-switch${on === true ? " on" : on === null ? " mid" : ""}`}><i /></span>
                          </button>
                        ))}
                        <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                          <button className="fs-mset-btn" onClick={() => { setMenuOpen(false); restartTutorial(); }}>📖 Tutorial</button>
                          <button className="fs-mset-btn" onClick={() => { setMenuOpen(false); router.push("/password"); }}>🔑 Password</button>
                        </div>
                      </div>
                    </>
                  )}
                </>
              );
            })()}
            <div style={{ flex: 1 }} />
            <button className="fs-drawer-item fs-drawer-exit" onClick={logout}>
              <span className="fs-drawer-ico" style={{ background: "#e5e5e0" }}>🚪</span>Esci
            </button>
          </nav>
        </>
      )}

      {org && <TutorialCoach page="map" restartKey={tutKey} />}

      {error && (
        <div style={{ position: "absolute", top: 64, left: 12, right: 12, zIndex: 1000, background: "#fff3f3",
                      color: "#900", border: "1px solid #e99", padding: "10px 14px", borderRadius: 8 }}>{error}</div>
      )}

      {mooring && (
        <div style={{ position: "absolute", top: 70, left: "50%", transform: "translateX(-50%)", zIndex: 1000, background: "#0369A1",
                      color: "#fff", padding: "10px 14px", borderRadius: 10, fontWeight: 700, boxShadow: "0 2px 10px rgba(0,0,0,.3)",
                      display: "flex", gap: 10, alignItems: "center", maxWidth: "92vw" }}>
          ⚓ Tocca il mare dove ormeggiare {mooring.call_sign}
          <button onClick={() => setMooring(null)} style={{ border: "none", borderRadius: 8, padding: "4px 8px", cursor: "pointer" }}>Annulla</button>
        </div>
      )}
      {routeFor && (() => {
        const a = assignments.find((x) => x.vehicle_id === routeFor);
        return a ? (
          <button onClick={() => setRouteFor(null)}
                  style={{ position: "absolute", zIndex: 1001, left: "50%", transform: "translateX(-50%)", bottom: "calc(150px + env(safe-area-inset-bottom))",
                           border: "none", borderRadius: 999, background: "#2563EB", color: "#fff", fontWeight: 700, fontSize: 13,
                           padding: "7px 12px", boxShadow: "0 2px 10px rgba(0,0,0,.3)", cursor: "pointer" }}>
            🛣️ Percorso di {a.call_sign} ✕
          </button>
        ) : null;
      })()}
      {/* Legenda dei simboli sulla mappa */}
      <div className="fs-legend">
        <div style={{ display: "flex", gap: 6 }}>
          <button className="fs-legend-btn" onClick={() => { setFiltersOpen((o) => !o); setLegendOpen(false); }} aria-expanded={filtersOpen}
                  style={hiddenCount ? { background: "#111", color: "#fff" } : undefined}>
            {filtersOpen ? "✕" : <>🔍 Filtri{hiddenCount > 0 && <b style={{ marginLeft: 5, background: "#F97316", color: "#fff", borderRadius: 999, padding: "0 6px", fontSize: 11 }}>{hiddenCount}</b>}</>}
          </button>
          <button className="fs-legend-btn" onClick={() => { setLegendOpen((o) => !o); setFiltersOpen(false); }} aria-expanded={legendOpen}>{legendOpen ? "✕" : "ℹ️ Legenda"}</button>
        </div>
        {filtersOpen && (() => {
          const chip = (on: boolean, label: string, click: () => void, color?: string) => (
            <button key={label} onClick={click}
                    style={{ border: on ? `2px solid ${color ?? "#111"}` : "1px solid #ddd", background: on ? (color ? color + "22" : "#f1f1f1") : "#fff",
                             color: on ? "#111" : "#999", borderRadius: 999, padding: "5px 10px", fontSize: 12.5, fontWeight: 700, cursor: "pointer",
                             textDecoration: on ? "none" : "line-through" }}>{label}</button>
          );
          return (
            <div className="fs-legend-box" style={{ width: 280 }}>
              <div className="fs-legend-h">Servizi: codice</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {(["rosso", "giallo", "verde", "nessuno"] as const).map((c) =>
                  chip(flt.codes[c], c === "nessuno" ? "Ordinari" : c[0].toUpperCase() + c.slice(1),
                       () => saveFlt({ ...flt, codes: { ...flt.codes, [c]: !flt.codes[c] } }), CODE_COLOR[c]))}
              </div>
              <div className="fs-legend-h">Servizi: tipo</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {([["e118", "✚ 118"], ["ordinario", "O Ordinari"], ["trasf", "⇄ Trasferimenti"], ["mare", "≈ Mare"]] as const).map(([k, l]) =>
                  chip(flt.kinds[k], l, () => saveFlt({ ...flt, kinds: { ...flt.kinds, [k]: !flt.kinds[k] } })))}
              </div>
              <div style={{ marginTop: 6 }}>{chip(flt.onlyFree, "Solo servizi ancora liberi", () => saveFlt({ ...flt, onlyFree: !flt.onlyFree }), "#16A34A")}</div>
              <div className="fs-legend-h">Sedi</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {([["tutte", "Tutte"], ["alleati", "Mie e alleati"], ["mie", "Solo le mie"]] as const).map(([k, l]) =>
                  chip(flt.bases === k, l, () => saveFlt({ ...flt, bases: k })))}
              </div>
              <div className="fs-legend-h">Altro</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {chip(flt.othersVehicles, "🚑 Mezzi degli altri", () => saveFlt({ ...flt, othersVehicles: !flt.othersVehicles }))}
                {chip(flt.hospitals, "🏥 Ospedali", () => saveFlt({ ...flt, hospitals: !flt.hospitals }))}
                {chip(flt.ports, "⚓ Porti", () => saveFlt({ ...flt, ports: !flt.ports }))}
                {chip(flt.events, "🏟️ Eventi", () => saveFlt({ ...flt, events: !flt.events }))}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, fontSize: 12, color: "#666" }}>
                <span>I servizi dove vanno i tuoi mezzi, maxi-emergenze e incendi si vedono sempre.</span>
              </div>
              {hiddenCount > 0 && <button onClick={() => saveFlt(DEFAULT_FILTERS)}
                      style={{ marginTop: 8, width: "100%", border: "none", borderRadius: 10, padding: "8px", background: "#111", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                Mostra tutto</button>}
            </div>
          );
        })()}
        {legendOpen && (
          <div className="fs-legend-box">
            <div className="fs-legend-h">Servizi (gocce)</div>
            {([["✚", "Emergenza 118"], ["O", "Ordinario / dimissione"], ["⇄", "Trasferimento"], ["≈", "Soccorso in mare"]] as const).map(([g, l]) => (
              <div key={g} className="fs-legend-row"><span className="fs-legend-drop" style={{ background: "#6B7280" }}><b>{g}</b></span>{l}</div>
            ))}
            <div className="fs-legend-row" style={{ gap: 4 }}>
              {(["rosso", "giallo", "verde", "nessuno"] as const).map((c) => (
                <span key={c} title={c} style={{ width: 14, height: 14, borderRadius: 4, background: CODE_COLOR[c], display: "inline-block" }} />
              ))}
              <span style={{ marginLeft: 4 }}>rosso · giallo · verde · ordinario</span>
            </div>
            <div className="fs-legend-row">⚔️ Conteso: vince chi arriva primo</div>
            <div className="fs-legend-row"><span style={{ background: "#2563EB", color: "#fff", borderRadius: 999, fontSize: 10, padding: "0 4px" }}>🚑</span> Ci sta andando un tuo mezzo</div>
            <div className="fs-legend-h">Sedi (quadrati)</div>
            <div className="fs-legend-row">🏠 Sede · ⭐ Sede principale</div>
            <div className="fs-legend-row"><span style={{ width: 14, height: 14, borderRadius: 4, border: "3px solid #111", display: "inline-block" }} /> Bordo nero spesso = tua</div>
            <div className="fs-legend-row"><span style={{ width: 10, height: 10, borderRadius: 999, background: "#22C55E", display: "inline-block" }} /> Proprietario online</div>
            <div className="fs-legend-h">Altro</div>
            <div className="fs-legend-row">🆘 Maxi-emergenza · 🔥 Incendio · ⚓ Porto · 🏥 Ospedale</div>
            <div className="fs-legend-row"><span style={{ width: 14, height: 14, borderRadius: 999, background: "#DC2626", color: "#fff", fontSize: 10, fontWeight: 900, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>!</span> Tua barca aspetta l&apos;ambulanza</div>
          </div>
        )}
      </div>
      <MapContainer ref={mapRef} center={[43.60, 10.42]} zoom={11} zoomSnap={0} zoomDelta={0.5} wheelPxPerZoomLevel={90} className="fs-map" style={{ width: "100%" }} preferCanvas
                    markerZoomAnimation={false} fadeAnimation={false}>
        <OneFingerZoom enabled={oneFinger} />
        <ZoomGuard />
        <ViewWatcher onView={setMv} />
        <TileLayer attribution="&copy; OpenStreetMap contributors"
                   url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

        {mooring && <MooringPicker onPick={moorAt} />}
        {located && now < located.until && (() => {
          const a = assignments.filter((x) => x.vehicle_id === located.vehicle).sort((x, y) => (x.assigned_at < y.assigned_at ? 1 : -1))[0];
          if (!a) return null;
          const p = alongRoute(routeOf(a), now);
          return <CircleMarker center={[p.lat, p.lng]} radius={26 + ((now / 1000) % 2) * 6}
                               pathOptions={{ color: "#2563EB", weight: 4, fillColor: "#60A5FA", fillOpacity: 0.15 }} />;
        })()}
        {useMemo(() => flt.hospitals && !far && heliBases.filter((p) => inView(p.lat, p.lng)).map((p) => (
          <Marker key={`heli-${p.id}`} position={[p.lat, p.lng]} icon={heliIcon}>
            <Popup><strong>🚁 {p.name}</strong><br />Base dell&apos;elisoccorso: da qui decolla e qui torna dopo il servizio.</Popup>
          </Marker>
        )), [flt.hospitals, heliBases, mv])}
        {useMemo(() => flt.ports && !far && ports.filter((p) => inView(p.lat, p.lng) && !handoffs.some((h) => h.port_id === p.id)).map((p) => (
          <Marker key={`port-${p.id}`} position={[p.lat, p.lng]} icon={portIcon}>
            <Popup><strong>⚓ {p.name}</strong><br />Qui la barca porta il paziente e aspetta l&apos;ambulanza.<FerryTimes portId={p.id} /></Popup>
          </Marker>
        )), [flt.ports, ports, handoffs, mv])}
        {[...new Set(handoffs.map((h) => h.port_id))].map((pid) => {
          const list = handoffs.filter((h) => h.port_id === pid);
          const hm = (s: string) => new Date(s).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
          return (
            <Marker key={`handoff-${pid}`} position={[list[0].lat, list[0].lng]} icon={handoffIcon(list.length)} zIndexOffset={900}>
              <Popup>
                <strong>⚓ {list[0].port_name}</strong>
                {list.map((h) => {
                  const arrived = new Date(h.at_port).getTime() <= now;
                  return (
                    <div key={h.boat_assignment} style={{ marginTop: 8, borderTop: "1px solid #eee", paddingTop: 6 }}>
                      ⛵ <strong>{h.boat_call_sign}</strong> {arrived ? "è in porto col paziente" : `arriva in porto alle ${hm(h.at_port)}`}.
                      <br /><span style={{ fontSize: 12, color: new Date(h.wait_until).getTime() - now < 5 * 60_000 ? "#B91C1C" : "#555" }}>
                        Aspetta un&apos;ambulanza fino alle {hm(h.wait_until)}, poi riparte senza premio.
                      </span>
                      <button onClick={() => setSelected({ ...(h as unknown as MissionPin), status: "aperta" })}
                              style={{ marginTop: 6, width: "100%", border: "none", borderRadius: 8, padding: "8px 10px", cursor: "pointer",
                                       background: "#DC2626", color: "#fff", fontWeight: 800 }}>🚑 Manda l&apos;ambulanza al porto</button>
                    </div>
                  );
                })}
              </Popup>
            </Marker>
          );
        })}
        {boats.filter((b) => b.moor_lat != null && b.moor_lng != null && b.status !== "manutenzione" && b.status !== "fuori_servizio"
            // la barca ferma all'ormeggio si vede sempre, tranne quando è in giro (allora la mostra il livello delle barche in movimento)
            && !assignments.some((x) => x.vehicle_id === b.id && now < new Date(x.route_ends_at).getTime())).map((b) => (
          <Marker key={`boat-${b.id}`} position={[b.moor_lat!, b.moor_lng!]} icon={boatIcon(vehicleImg(b.id, livery(b.vehicle_image, org?.type)))}>
            <Popup>
              <strong>⛵ {b.call_sign}</strong><br />Ormeggiata, pronta per i servizi in mare (entro 40 km).
              <div style={{ marginTop: 8 }}>
                <button onClick={() => setMooring(b)}
                        style={{ width: "100%", border: "none", borderRadius: 8, padding: "8px 10px", cursor: "pointer",
                                 background: "#0369A1", color: "#fff", fontWeight: 700 }}>⚓ Sposta ormeggio</button>
              </div>
            </Popup>
          </Marker>
        ))}
        {useMemo(() => flt.hospitals && !far && hospitals.filter((h) => inView(h.lat, h.lng)).map((h) => (
          <Marker key={h.id} position={[h.lat, h.lng]} icon={hospitalIcon}>
            <Popup>
              <strong>🏥 {h.name}</strong><br />
              {h.capabilities.map((c) => ({ ps: "Pronto soccorso", cardio: "Emodinamica", trauma_maggiore: "Trauma center",
                pediatria: "Pediatria", dialisi: "Dialisi" } as Record<string, string>)[c] ?? c).join(" · ")}
            </Popup>
          </Marker>
        )), [flt.hospitals, hospitals, mv])}

        {/* sedi da lontano: le mie col logo (zoom medio) o quadratini colorati (molto lontano); quelle degli altri quadratini */}
        {dots && bases.filter((b) => showBase(b) && inView(b.lat, b.lng)).map((b) => {
          const mineB = b.org_id === org?.id;
          const dc = dotColors[b.org_id];
          const icon = mineB && !far ? smallLogoIcon(b.org_type, b.logo_url, b.is_headquarters)
            : squareIcon(dc?.fill ?? (mineB ? "#F59E0B" : b.org_type === "rosso_bianco" ? "#DC2626" : b.org_type === "arancio_nero" ? "#EA580C" : "#1D4ED8"),
                         dc?.border ?? (mineB ? "#13294B" : "#FFFFFF"), mineB ? (b.is_headquarters ? 13 : 11) : 8);
          return <Marker key={`bd-${b.id}`} position={[b.lat, b.lng]} icon={icon} zIndexOffset={mineB ? 500 : 0} eventHandlers={{ click: () => zoomTo(b.lat, b.lng) }} />;
        })}
        {useMemo(() => !dots && bases.filter((b) => showBase(b) && inView(b.lat, b.lng)).map((b) => (
          <Marker key={b.id} position={[b.lat, b.lng]} icon={baseIcon(b.org_type, b.org_id === org?.id, b.logo_url, b.is_headquarters && !!b.online, b.is_headquarters, baseColors[b.id], baseTwins[b.id], orgAlly[b.org_id])}
                  eventHandlers={{ popupopen: () => loadBaseCars(b.id) }}>
            <Popup>
              <div style={{ minWidth: 210 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <FactionEmblem type={b.org_type} size={34} logo={b.logo_url} />
                  {baseTwins[b.id] && <><span style={{ fontSize: 16 }}>🤝</span><FactionEmblem type={baseTwins[b.id].type} size={34} logo={baseTwins[b.id].logo} /></>}
                  <div style={{ lineHeight: 1.2 }}>
                    <div style={{ fontWeight: 800, fontSize: 15 }}>{b.org_name}{baseTwins[b.id] && <span style={{ fontWeight: 700, color: "#0E7490" }}> × {baseTwins[b.id].name}</span>}</div>
                    {orgAlly[b.org_id] && <div style={{ margin: "3px 0" }}><AllyChip a={orgAlly[b.org_id]} size={20} /></div>}
                    <div style={{ fontSize: 12, color: "#666" }}>⭐ {b.reputation ?? 0} reputazione</div>
                    <div style={{ fontSize: 12, color: b.online ? "#15803D" : "#888", fontWeight: 700 }}>
                      {b.online ? "🟢 Online" : b.last_seen_at ? `⚪ Visto ${lastSeen(b.last_seen_at)}` : "⚪ Offline"}
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.6 }}>
                  🏠 <strong>{b.name}</strong>{b.is_headquarters && <span style={{ color: "#B45309", fontWeight: 700 }}> · sede principale</span>}
                  {b.org_id === org?.id && (
                    <button title="Cambia nome" onClick={async () => {
                        const name = window.prompt("Nuovo nome della sede (2-40 caratteri):", b.name);
                        if (name === null || name.trim() === b.name) return;
                        const { error } = await supabase.rpc("rename_base", { p_base: b.id, p_name: name });
                        if (error) { showToast(error.message.includes("BAD_NAME") ? "Il nome deve avere tra 2 e 40 caratteri." : "Non riesco a cambiare il nome."); return; }
                        showToast(`🏠 Sede rinominata: ${name.trim()}`);
                        supabase.from("bases_map").select("*").then(({ data }) => { if (data) setBases(data as BasePin[]); });
                      }}
                      style={{ marginLeft: 6, border: "none", background: "#f1f1f1", borderRadius: 6, padding: "1px 6px",
                               cursor: "pointer", fontSize: 12 }}>✏️</button>
                  )}<br />
                  {!b.is_headquarters && b.hq_name && <>🏛️ Sede principale: <strong>{b.hq_name}</strong><br /></>}
                  🤝 Alleanza: <strong>{b.alliance ?? "nessuna"}</strong><br />
                  🚑 Ambulanze qui: <strong>{b.vehicles_here ?? 0}</strong>{b.vehicle_capacity ? ` / ${b.vehicle_capacity} posti` : ""}<br />
                  📍 In tutto: <strong>{b.org_bases ?? 1}</strong> {b.org_bases === 1 ? "sede" : "sedi"} · <strong>{b.org_vehicles ?? 0}</strong> ambulanze · livello {b.level}
                </div>
                <div style={{ marginTop: 6, background: "#f6f6f4", borderRadius: 8, padding: "6px 8px", fontSize: 12, maxHeight: 180, overflowY: "auto" }}>
                  {(() => {
                    const cars = baseCars[b.id];
                    if (!cars) return <span style={{ color: "#888" }}>Caricamento ambulanze…</span>;
                    if (cars.length === 0) return <span style={{ color: "#888" }}>Nessuna ambulanza in questa sede</span>;
                    const home = cars.filter((c) => c.state === "sede").length;
                    return (
                      <>
                        <div style={{ fontWeight: 800, marginBottom: 3 }}>🚑 In sede ora: {home} su {cars.length}</div>
                        {cars.map((c, i) => (
                          <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
                            {c.image_url
                              // eslint-disable-next-line @next/next/no-img-element
                              ? <img src={(livery(c.image_url, b.org_type) ?? "").replace(/\.png$/, "-map.png")} alt="" style={{ width: 34, height: "auto" }} />
                              : <span>🚑</span>}
                            <strong style={{ flex: 1 }}>{c.call_sign}{c.electric && " ⚡"}</strong>
                            <span style={{ color: CAR_STATE[c.state][1], fontWeight: 700, whiteSpace: "nowrap" }}>{CAR_STATE[c.state][0]}</span>
                          </div>
                        ))}
                      </>
                    );
                  })()}
                </div>
                {b.org_id === org?.id && (
                  <button onClick={() => router.push("/sedi")}
                          style={{ marginTop: 8, width: "100%", border: "none", background: "#111", color: "#fff", borderRadius: 8,
                                   padding: "7px 10px", cursor: "pointer", fontWeight: 700 }}>🏠 Compra una nuova sede</button>
                )}
              </div>
            </Popup>
          </Marker>
        )), [bases, flt.bases, org?.id, baseCars, baseColors, baseTwins, orgAlly, dots, mv])}

        {flt.events && upcoming.filter((e) => !missions.some((m) => m.event_id === e.id)).map((e) => {
          const show = new Date(e.show_at ?? e.starts_at);
          const opensAt = new Date(new Date(e.starts_at).getTime() - 2 * 3600 * 1000);
          return (
            <Marker key={`ev-${e.id}`} position={[e.lat, e.lng]} icon={eventIcon(e.kind, false)}>
              <Popup>
                <strong>{KIND_ICON[e.kind]} {e.title}</strong><br />
                {e.venue} · inizio {show.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}
                {!e.time_confirmed && " (orario indicativo)"}<br />
                {e.slots} {e.slots > 1 ? "ambulanze" : "ambulanza"} · {e.reward_funds.toLocaleString("it-IT")} € ciascuna<br />
                <em>Prenotazioni dalle {opensAt.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</em>
              </Popup>
            </Marker>
          );
        })}

        {/* Incendi boschivi: cerchio che cresce con l'intensità (si propaga se vanno in pochi) */}
        {fires.map((f) => (
          <Circle key={`fire-${f.mission_id}`} center={[f.lat, f.lng]} radius={f.radius_m}
                  pathOptions={{ color: "#C2410C", weight: 2, opacity: 0.8, fillColor: "#F97316", fillOpacity: 0.12 + Math.min(0.3, f.intensity / 300) }} />
        ))}

        {missions.filter((m) => m.category === "grande_evento" && (flt.events || !m.event_id || (m.my_vehicles ?? 0) > 0)).map((m) => {
          const isFire = !m.event_id && m.venue === "AIB";
          const isPC = !m.event_id && m.venue === "PC";
          const isMaxi = !m.event_id && m.venue !== "AIB" && !isPC;
          const fire = fires.find((x) => x.mission_id === m.id);
          return (
          <Marker key={m.id} position={[m.lat, m.lng]}
                  icon={isFire ? fireIcon() : isPC ? pcIcon() : isMaxi ? maxiIcon() : eventIcon(upcoming.find((e) => e.id === m.event_id)?.kind ?? "altro", m.status === "aperta")}>
            <Popup className="fs-mis-popup">
              <div className="fs-mis-bar" style={{ background: isFire ? "#C2410C" : isPC ? "#13294B" : isMaxi ? "#DC2626" : "#7C3AED" }}>
                <span className="fs-mis-title">{m.title}</span>
                <span className="fs-mis-code">{isFire ? "🔥" : isPC ? "P.C." : isMaxi ? "MAXI" : "evento"}</span>
              </div>
              <div className="fs-mis-body">
                {isFire ? (
                  <>
                    {m.description && <div style={{ marginBottom: 6 }}>{m.description}</div>}
                    <div className="fs-mis-meta">
                      <span>🚒 {m.slots_taken} sul posto</span>
                      <span>💶 {m.reward_funds.toLocaleString("it-IT")} €/mezzo</span>
                      <span>⏱️ {new Date(m.expires_at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    {fire && (
                      <div style={{ margin: "8px 0 2px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 800, color: "#7C2D12", marginBottom: 3 }}>
                          <span>🔥 Intensità incendio</span><span>{fire.intensity}%</span>
                        </div>
                        <div style={{ height: 10, background: "#f1f5f9", borderRadius: 999, overflow: "hidden" }}>
                          <div style={{ width: `${fire.intensity}%`, height: "100%", borderRadius: 999, transition: "width .5s, background .5s",
                                        background: fire.intensity > 66 ? "#DC2626" : fire.intensity > 33 ? "#F97316" : "#16A34A" }} />
                        </div>
                        <div style={{ fontSize: 11, color: "#15803D", fontWeight: 700, marginTop: 2 }}>{fire.intensity === 0 ? "✅ Incendio domato" : "Più mezzi AIB mandi, più scende."}</div>
                      </div>
                    )}
                    <div style={{ marginTop: 4, fontSize: 12.5, fontWeight: 700, color: "#C2410C" }}>Solo mezzi antincendio (AIB). Più mezzi mandi, prima lo domate.</div>
                    <button onClick={() => router.push(`/maxi/${m.id}`)}
                            style={{ marginTop: 8, width: "100%", border: "1px solid #C2410C", borderRadius: 10, padding: "8px 10px", cursor: "pointer",
                                     background: "#fff", color: "#C2410C", fontWeight: 800 }}>🎬 Guarda l'incendio dal vivo</button>
                    {org && m.status === "aperta" && (
                      <button onClick={() => setSelected(m)}
                              style={{ marginTop: 9, width: "100%", border: "none", borderRadius: 10, padding: "9px 10px", cursor: "pointer",
                                       background: "#C2410C", color: "#fff", fontWeight: 800 }}>🔥 Manda un mezzo AIB</button>
                    )}
                  </>
                ) : isPC ? (
                  <>
                    {m.description && <div style={{ marginBottom: 6 }}>{m.description}</div>}
                    <div className="fs-mis-meta">
                      <span>🚛 {m.slots_taken}/{m.slots_total} sul posto</span>
                      <span>💶 {m.reward_funds.toLocaleString("it-IT")} €/mezzo</span>
                      <span>⏱️ {new Date(m.expires_at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    <div style={{ marginTop: 4, fontSize: 12.5, fontWeight: 700, color: "#13294B" }}>Solo camion e furgoni maxi con il modulo giusto. I moduli fanno guadagnare di più.</div>
                    {org && m.status === "aperta" && m.slots_taken < m.slots_total && (
                      <button onClick={() => setSelected(m)}
                              style={{ marginTop: 9, width: "100%", border: "none", borderRadius: 10, padding: "9px 10px", cursor: "pointer",
                                       background: "linear-gradient(135deg,#F59E0B,#EA6A1F)", color: "#fff", fontWeight: 800 }}>{/manifestazione/i.test(m.title) ? "🚑 Manda un'ambulanza o un mezzo maxi" : "🦺 Manda un mezzo maxi"}</button>
                    )}
                    <button onClick={() => router.push(`/maxi/${m.id}`)}
                            style={{ marginTop: 6, width: "100%", border: "1px solid #13294B", borderRadius: 10, padding: "8px 10px", cursor: "pointer",
                                     background: "#fff", color: "#13294B", fontWeight: 800 }}>🎬 Guarda la scena dal vivo</button>
                  </>
                ) : isMaxi ? (
                  <>
                    {m.description && <div style={{ marginBottom: 6 }}>{m.description}</div>}
                    <div className="fs-mis-meta">
                      <span>🚑 {m.slots_taken} sul posto</span>
                      <span>💶 {m.reward_funds.toLocaleString("it-IT")} €/mezzo</span>
                      <span>⏱️ {new Date(m.expires_at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    <div style={{ marginTop: 4, fontSize: 12.5, fontWeight: 700, color: "#B91C1C" }}>Più ambulanze mandi, più guadagni (fino a 3× a mezzo).</div>
                    {org && m.status === "aperta" && (
                      <button onClick={() => setSelected(m)}
                              style={{ marginTop: 9, width: "100%", border: "none", borderRadius: 10, padding: "9px 10px", cursor: "pointer",
                                       background: "#DC2626", color: "#fff", fontWeight: 800 }}>🆘 Manda un&apos;ambulanza</button>
                    )}
                    <button onClick={() => router.push(`/maxi/${m.id}`)}
                            style={{ marginTop: 6, width: "100%", border: "1px solid #0B1A33", borderRadius: 10, padding: "8px 10px", cursor: "pointer",
                                     background: "#0B1A33", color: "#fff", fontWeight: 800 }}>🎬 Guarda la scena dal vivo</button>
                  </>
                ) : (
                  <>
                    {m.description && <div style={{ marginBottom: 6 }}>{m.venue} · {m.description}</div>}
                    <div className="fs-mis-meta">
                      <span>🚑 {m.slots_taken}/{m.slots_total}</span>
                      <span>💶 {m.reward_funds.toLocaleString("it-IT")} €</span>
                      <span>⏱️ {new Date(m.expires_at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    {org && m.status === "aperta" && m.slots_taken < m.slots_total && (
                      <button onClick={() => setSelected(m)}
                              style={{ marginTop: 9, width: "100%", border: "none", borderRadius: 10, padding: "9px 10px", cursor: "pointer",
                                       background: "#7C3AED", color: "#fff", fontWeight: 800 }}>🏟️ Prenota la postazione</button>
                    )}
                    <button onClick={() => router.push(`/maxi/${m.id}`)}
                            style={{ marginTop: 6, width: "100%", border: "1px solid #7C3AED", borderRadius: 10, padding: "8px 10px", cursor: "pointer",
                                     background: "#fff", color: "#7C3AED", fontWeight: 800 }}>🎬 Guarda l&apos;evento dal vivo</button>
                  </>
                )}
              </div>
            </Popup>
          </Marker>
          );
        })}

        {/* servizi da lontano: triangolini all'ingiù (così non si confondono coi pallini delle ambulanze) */}
        {far && missions.filter((m) => m.category !== "grande_evento" && showMission(m) && inView(m.lat, m.lng)).map((m) => (
          <Marker key={`md-${m.id}`} position={[m.lat, m.lng]} icon={triIcon(CODE_COLOR[m.code], (m.my_vehicles ?? 0) > 0)} eventHandlers={{ click: () => zoomTo(m.lat, m.lng) }} />
        ))}
        {useMemo(() => !far && missions.filter((m) => m.category !== "grande_evento" && showMission(m) && inView(m.lat, m.lng)).map((m) => (
          <Marker key={m.id} position={[m.lat, m.lng]} icon={missionIcon(m, (m.my_vehicles ?? 0) > 0)}
                        eventHandlers={{ popupopen: () => { setOpenMission(m.id); loadResponders(m.id); },
                                         popupclose: () => setOpenMission((o) => (o === m.id ? null : o)) }}>
            <Popup className="fs-mis-popup">
              <div className="fs-mis-bar" style={{ background: CODE_COLOR[m.code] }}>
                <span className="fs-mis-title">{m.title}</span>
                <span className="fs-mis-code">{m.code === "nessuno" ? "ordinario" : m.code}</span>
              </div>
              <div className="fs-mis-body">
              <div style={{ fontSize: 11, fontWeight: 800, color: "#555", textTransform: "uppercase", letterSpacing: ".04em", marginBottom: 4 }}>{missionKind(m).glyph} {missionKind(m).label}</div>
              {m.category === "mare" && <div style={{ fontSize: 12, color: "#0369A1", fontWeight: 700 }}>🌊 Servizio in mare: ci va solo la barca, poi un&apos;ambulanza prende il paziente al porto.</div>}
              {m.slots_taken > 0 && (
                <div style={{ margin: "6px 0", background: "#f6f6f4", borderRadius: 8, padding: "6px 8px", fontSize: 12 }}>
                  <div style={{ fontWeight: 800, marginBottom: 2 }}>🏁 Ordine di arrivo</div>
                  {responders[m.id] === undefined || responders[m.id] === null ? <span style={{ color: "#888" }}>Caricamento…</span>
                    : responders[m.id]!.length === 0 ? <span style={{ color: "#888" }}>Nessuno in viaggio</span>
                    : (() => {
                        const list = responders[m.id]!;
                        const alive = list.filter((r) => !r.lost && !r.companion);
                        const lastAlive = alive.length > 1 ? alive[alive.length - 1] : null;
                        let rank = 0;
                        return list.map((r, i) => {
                          const ms = new Date(r.arrives_at).getTime() - now;
                          const here = r.status === "sul_posto" || ms <= 0;
                          const eta = ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.round(ms / 60000)} min`;
                          if (!r.lost && !r.companion) rank++;
                          const out = r.lost || (!r.companion && rank > r.slots);
                          const medal = r.lost ? "❌" : r.companion ? "🤝" : rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `${rank}°`;
                          return (
                            <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3,
                                                  opacity: r.lost ? 0.6 : 1, background: out ? "#FEE2E2" : undefined,
                                                  borderRadius: 6, padding: out ? "2px 4px" : undefined }}>
                              <span style={{ width: 22, textAlign: "center", fontWeight: 800 }}>{medal}</span>
                              <FactionEmblem type={r.org_type} size={18} logo={r.logo_url} />
                              <span style={{ flex: 1 }}>
                                <strong style={{ color: r.mine ? "#15803D" : undefined, textDecoration: r.lost ? "line-through" : undefined }}>
                                  {r.mine ? "Tu" : r.org_name}</strong> · {r.automedica && "🩺 "}{r.call_sign}
                                {r.companion && <span style={{ color: "#2563EB", fontWeight: 700 }}> · cambio automedica</span>}
                                {rank === 1 && !r.lost && !r.companion && <span style={{ color: "#15803D", fontWeight: 700 }}> · primo</span>}
                                {r === lastAlive && <span style={{ color: "#B91C1C", fontWeight: 700 }}> · ultimo</span>}
                              </span>
                              <span style={{ whiteSpace: "nowrap", fontWeight: 700, color: out ? "#B91C1C" : undefined }}>
                                {r.lost ? "ha perso, torna in sede" : out ? (here ? "senza posto" : `tra ${eta} · fuori`)
                                  : here ? "📍 sul posto" : `arriva tra ${eta}`}
                              </span>
                            </div>
                          );
                        });
                      })()}
                </div>
              )}
              {m.description && <div style={{ marginBottom: 6 }}>{m.description}</div>}
              <div className="fs-mis-meta">
                <span>🚑 {m.slots_taken}/{m.slots_total}</span>
                <span>💶 {m.reward_funds.toLocaleString("it-IT")} €</span>
                <span>⏱️ {new Date(m.expires_at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</span>
              </div>
              {m.bonus_tag && <div style={{ fontSize: 12, fontWeight: 700, color: "#15803D", marginBottom: 4 }}>✨ Bonus: {m.bonus_tag}</div>}
              {m.requires?.length > 0 && <div className="fs-mis-req">🧰 {m.requires.map((r) => REQ[r] ?? r).join(", ")}</div>}
              {m.won_by_automedica && (
                <div style={{ marginTop: 8, background: "#FEE2E2", color: "#7F1D1D", borderRadius: 8, padding: "6px 8px", fontSize: 12, fontWeight: 700 }}>
                  🩺🏆 Vinto a tavolino da {m.won_by_automedica}: la sua automedica è arrivata per prima.
                </div>
              )}
              {org && m.status === "aperta" && m.slots_taken < m.slots_total && (!m.won_by_automedica || m.won_by_automedica === org.name) && (
                <div style={{ marginTop: 8 }}>
                  <button onClick={() => setSelected(m)}
                          style={{ width: "100%", border: "none", borderRadius: 8, padding: "8px 10px", cursor: "pointer",
                                   background: CODE_COLOR[m.code], color: "#fff", fontWeight: 700 }}>🚨 Prendi servizio</button>
                </div>
              )}
              {org && (m.category === "emergenza_118" || m.category === "mare") && !m.won_by_automedica
                && !(m.first_arrival && new Date(m.first_arrival).getTime() <= now) && (
                <div style={{ marginTop: 6 }}>
                  <button onClick={() => setSelected(m)}
                          style={{ width: "100%", border: "2px solid #EA580C", borderRadius: 8, padding: "6px 10px", cursor: "pointer",
                                   background: "#FFF7ED", color: "#9A3412", fontWeight: 800 }}>🚁 Elisoccorso (vinci a tavolino)</button>
                </div>
              )}
              {org && m.my_automedica_waiting && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 12, marginBottom: 4 }}>🩺 La tua automedica aspetta un&apos;ambulanza.</div>
                  <button onClick={() => setSelected(m)}
                          style={{ width: "100%", border: "none", borderRadius: 8, padding: "8px 10px", cursor: "pointer",
                                   background: "#2563EB", color: "#fff", fontWeight: 800 }}>🚑 Manda l&apos;ambulanza</button>
                </div>
              )}
              {org && m.contestable && !(m.my_vehicles ?? 0) && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 12, marginBottom: 4 }}>⚔️ Già preso, ma nessuno è ancora arrivato: chi arriva primo vince!</div>
                  <button onClick={() => setSelected(m)}
                          style={{ width: "100%", border: "2px dashed #111", borderRadius: 8, padding: "8px 10px", cursor: "pointer",
                                   background: "#F97316", color: "#fff", fontWeight: 800 }}>⚔️ Contendi il servizio</button>
                </div>
              )}
              </div>
            </Popup>
          </Marker>
        // l'orologio conta solo se ho un servizio aperto (classifica d'arrivo); altrimenti si aggiorna ogni 30 s
        )), [missions, flt, responders, org, goneKey, openMission ? now : Math.floor(now / 30_000), far, mv])}

        {!far && Array.from(sceneCount.entries()).map(([k, c]) => (
          <Marker key={`scene-${k}`} position={[c.lat, c.lng]} icon={sceneBadge(Array.from(c.orgs.values()))} interactive={false} zIndexOffset={500} />
        ))}

        {/* Maxi senza PMA: le ambulanze lasciano la scena, portano il ferito all'ospedale più vicino e tornano */}
        {shuttles.filter((x) => x.mine || (flt.othersVehicles && !lite)).map((x) => {
          const T = shuttleTravelS(distKm(x.lat, x.lng, x.h_lat, x.h_lng));
          const st = shuttleState(new Date(x.arrives_at).getTime(), T, now);
          if (!st || st.phase === "scena") return null;
          if (x.ends_at && st.cycleStart + st.scene * 1000 > new Date(x.ends_at).getTime()) return null;
          const t0 = st.cycleStart + st.scene * 1000, iso = (ms: number) => new Date(ms).toISOString();
          const route: RoutePoint[] = [
            { lat: x.lat, lng: x.lng, t: iso(t0), label: "Maxi emergenza" },
            { lat: x.h_lat, lng: x.h_lng, t: iso(t0 + T * 1000), label: "In ospedale" },
            { lat: x.h_lat, lng: x.h_lng, t: iso(t0 + (T + st.hosp) * 1000), label: "In ospedale" },
            { lat: x.lat, lng: x.lng, t: iso(t0 + (2 * T + st.hosp) * 1000), label: "Maxi emergenza" },
          ];
          const mins = Math.max(1, Math.round(st.leftS / 60));
          const what = st.phase === "andata" ? `🚨 Porta un ferito a ${x.hospital}` : st.phase === "ospedale" ? `🏥 Consegna in pronto soccorso a ${x.hospital}` : "🆘 Torna alla maxi emergenza";
          return (
            <MovingMarker key={`shut-${x.id}-${st.n}`} route={route} code="rosso" zIndexOffset={x.mine ? 900 : 0} small={dots} mine={x.mine}
                          makeIcon={(sc, fr) => ambulanceIcon(sc, livery(x.vehicle_image, x.org_type), fr)}>
              <Popup className="fs-amb-popup">
                <div className="fs-amb">
                  <div className="fs-amb-bar" style={{ background: CODE_COLOR.rosso }}>
                    <span style={{ fontSize: 17 }}>🚑</span>
                    <span className="fs-amb-sign">{x.call_sign}</span>
                    <span className="fs-amb-code">maxi</span>
                  </div>
                  <div className="fs-amb-body">
                    {!x.mine && <div className="fs-amb-row">🏳️ <span>{x.org_name}</span></div>}
                    <div className="fs-amb-row"><span><b>{what}</b> · {mins} min</span></div>
                    <div className="fs-amb-row"><button onClick={() => router.push(`/maxi/${x.mission_id}`)} style={{ marginTop: 4 }}>🎬 Guarda la scena</button></div>
                  </div>
                </div>
              </Popup>
            </MovingMarker>
          );
        })}

        {flt.othersVehicles && !lite && onTheRoad(others, now).filter((a) => !onScene(a, now) && !isHeli(a) && !isBoat(a)
            && (inView(a.lat, a.lng) || inView(a.base_lat, a.base_lng))).map((a) => {
          const route: RoutePoint[] = a.route?.length ? a.route : [
            { lat: a.base_lat, lng: a.base_lng, t: a.assigned_at, label: "Sede" },
            { lat: a.lat, lng: a.lng, t: a.arrives_at, label: "Sul posto" },
            { lat: a.lat, lng: a.lng, t: a.completes_at, label: "Sul posto" },
          ];
          const pos = alongRoute(route, now);
          if (onPlaneAlready(route, pos)) return null;
          return (
            <MovingMarker key={`o-${a.id}-${vehicleImg(a.vehicle_id, "")}`} route={route} code={a.code} zIndexOffset={-100} small={dots} dot={dotColors[a.org_id]}
                          makeIcon={(sc, fr) => otherAmbulanceIcon(sc, vehicleImg(a.vehicle_id, livery(a.vehicle_image, a.org_type)), fr, a.org_type, a.logo_url, pairAt(a.base_lat, a.base_lng))}>
              <Popup className="fs-amb-popup">
                <div className="fs-amb">
                  <div className="fs-amb-bar" style={{ background: CODE_COLOR[a.code] }}>
                    <FactionEmblem type={a.org_type} size={24} logo={a.logo_url} />
                    <div style={{ lineHeight: 1.15, minWidth: 0 }}>
                      <div className="fs-amb-org">{a.org_name}</div>
                      <div className="fs-amb-callsmall">🚑 {a.call_sign}</div>
                    </div>
                    <span className="fs-amb-code">{a.code === "nessuno" ? "ord." : a.code}</span>
                  </div>
                  <div className="fs-amb-body">
                    <div className="fs-amb-title">{a.title.split(" — ")[0]}</div>
                    <div className="fs-amb-row">📍 <span><b>{pos.text}</b>{now < new Date(a.arrives_at).getTime() && <> · sul posto tra {Math.max(1, Math.round((new Date(a.arrives_at).getTime() - now) / 60000))} min</>}</span></div>
                  </div>
                </div>
              </Popup>
            </MovingMarker>
          );
        })}

        {/* Elisoccorso: livello dedicato, posizione ricalcolata ogni secondo, sempre visibile dal decollo al rientro */}
        {([...assignments.map((x) => ({ id: x.id, status: x.status, route: x.route, arrives_at: x.arrives_at, route_ends_at: x.route_ends_at,
                lat: x.lat, lng: x.lng, title: x.title, hospital: x.hospital, vehicle_image: x.vehicle_image, org_name: "", org_type: org?.type ?? null,
                call_sign: x.call_sign, mine: true, vehicle_id: x.vehicle_id })),
           ...others.map((x) => ({ id: x.id, status: x.status, route: x.route, arrives_at: x.arrives_at, route_ends_at: x.route_ends_at,
                lat: (x as unknown as { lat: number }).lat, lng: (x as unknown as { lng: number }).lng, title: x.title, hospital: x.hospital,
                vehicle_image: x.vehicle_image, org_name: x.org_name, org_type: x.org_type, call_sign: x.call_sign, mine: false }))] as HeliRow[])
          .filter((a) => (isHeli(a) || isBoat(a)) && a.route?.length && (isBoat(a) || a.status !== "annullata") && now < new Date(a.route_ends_at).getTime())
          .map((a) => {
            if (isBoat(a)) {
              // barca: livello dedicato come l'elisoccorso, con la rotta in mare ancora da fare
              const r = a.route as RoutePoint[];
              const pos = alongRoute(r, now);
              const ahead = alongRoute(r, now + 3000);
              const path = a.mine && routeFor === a.vehicle_id ? remainingPath(r, pos.leg, pos.f) : [];
              const img = vehicleImg(a.vehicle_id, livery(a.vehicle_image, a.org_type)) ?? "/vehicles/b-marlin.png";
              return (
                <Fragment key={`boat-${a.id}`}>
                  {a.mine && routeFor === a.vehicle_id && path.map((seg, i) => (
                    <Polyline key={`boat-${a.id}-${i}`} positions={seg}
                              pathOptions={{ color: "#0369A1", weight: i === 0 ? 4 : 3, opacity: i === 0 ? 0.85 : 0.45, dashArray: i === 0 ? undefined : "8 8" }} />
                  ))}
                  <Marker position={[pos.lat, pos.lng]} icon={boatMoveIcon(img, ahead.lng > pos.lng, a.mine ? 72 : 58, pos.moving,
                          pos.moving ? (pos.text.startsWith("Rientro") ? "⛵ RIENTRA ALL'ORMEGGIO" : "⛵ IN NAVIGAZIONE")
                          : pos.text.startsWith("In porto") ? "⚓ IN PORTO · ASPETTA L'AMBULANZA" : pos.text.startsWith("Soccorso") ? "🛟 SOCCORSO IN MARE" : "⛵ IN MARE")} zIndexOffset={2500}>
                    <Popup eventHandlers={{ add: () => { if (a.mine && a.vehicle_id) setRouteFor(a.vehicle_id); } }}>
                      <strong>⛵ {a.call_sign}</strong>{a.mine ? "" : ` · ${a.org_name}`}<br />
                      {a.title}<br />{pos.text}
                    </Popup>
                  </Marker>
                </Fragment>
              );
            }
            const r = a.route as RoutePoint[];
            const pos = alongRoute(r, now);
            const ahead = alongRoute(r, now + 3000);
            const toScene = now < new Date(a.arrives_at).getTime();
            const secs = Math.max(0, Math.round((new Date(a.arrives_at).getTime() - now) / 1000));
            return (
              <Fragment key={`heli-${a.id}`}>
                {toScene && <Polyline positions={[[pos.lat, pos.lng], [a.lat, a.lng]]} pathOptions={{ color: "#EA580C", weight: 3, dashArray: "6 6", opacity: 0.9 }} />}
                {toScene && <CircleMarker center={[a.lat, a.lng]} radius={16} pathOptions={{ color: "#EA580C", weight: 3, fillOpacity: 0.1 }} />}
                <Marker position={[pos.lat, pos.lng]} icon={heliMarkerIcon(ahead.lng > pos.lng, a.mine ? 96 : 80)} zIndexOffset={3000}>
                  <Popup>
                    <strong>🚁 Elisoccorso{a.mine ? "" : ` · ${a.org_name}`}</strong><br />
                    {a.title}<br />
                    {pos.text}{toScene ? ` · arriva tra ${secs} s` : ""}
                    {a.hospital && <><br />Ospedale: {a.hospital}</>}
                  </Popup>
                </Marker>
              </Fragment>
            );
          })}

        {onTheRoad(assignments, now).filter((a) => !isHeli(a) && !isBoat(a)).map((a) => {
          const route: RoutePoint[] = a.route?.length ? a.route : [
            { lat: a.base_lat, lng: a.base_lng, t: a.assigned_at, label: "Sede" },
            { lat: a.lat, lng: a.lng, t: a.arrives_at, label: "Sul posto" },
            { lat: a.lat, lng: a.lng, t: a.completes_at, label: "Sul posto" },
          ];
          const pos = alongRoute(route, now);
          const path = routeFor === a.vehicle_id ? remainingPath(route, pos.leg, pos.f) : [];
          const left = Math.max(0, Math.round((pos.until - now) / 60000));
          const back = Math.max(0, Math.round((new Date(a.completes_at).getTime() - now) / 60000));
          return (
            <Fragment key={a.id}>
            {routeFor === a.vehicle_id && path.map((seg, i) => (
              <Polyline key={`${a.id}-p${i}`} positions={seg}
                        pathOptions={i === 0 && pos.moving
                          ? { color: "#2563EB", weight: 5, opacity: 0.85 }
                          : { color: "#2563EB", weight: 4, opacity: 0.45, dashArray: "8 8" }} />
            ))}
            {!onScene(a, now) && !onPlaneAlready(route, pos) && <MovingMarker key={`m-${a.id}-${vehicleImg(a.vehicle_id, "")}`} route={route} code={a.code} small={dots} mine dot={org?.id ? dotColors[org.id] : null}
                          makeIcon={(sc, fr) => ambulanceIcon(sc, vehicleImg(a.vehicle_id, livery(a.vehicle_image, org?.type)), fr, pairAt(a.base_lat, a.base_lng))}>
              <Popup className="fs-amb-popup" eventHandlers={{ add: () => setRouteFor(a.vehicle_id) }}>
                <div className="fs-amb">
                  <div className="fs-amb-bar" style={{ background: CODE_COLOR[a.code] }}>
                    <span style={{ fontSize: 17 }}>🚑</span>
                    <span className="fs-amb-sign">{a.call_sign}</span>
                    <span className="fs-amb-code">{a.code === "nessuno" ? "ordinario" : a.code}</span>
                  </div>
                  <div className="fs-amb-body">
                    <div className="fs-amb-title">{a.title.split(" — ")[0]}</div>
                    <div className="fs-amb-row">📍 <span><b>{pos.text}</b> · {left} min</span></div>
                    {a.hospital && <div className="fs-amb-row">🏥 <span>{a.hospital}</span></div>}
                    {back > 0
                      ? <div className="fs-amb-row">🕐 Libero tra <b>{back} min</b></div>
                      : <div className="fs-amb-free">✅ Disponibile: puoi già rimandarlo</div>}
                    {a.status === "in_viaggio" && now < new Date(a.arrives_at).getTime() && (
                      <button className="fs-amb-cancel" onClick={async () => {
                          if (!(await gameConfirm("Annullare il viaggio? L'ambulanza torna libera subito, senza premio."))) return;
                          const { error } = await supabase.rpc("cancel_assignment", { p_assignment: a.id });
                          if (error) { showToast("Non si può più annullare: è già sul posto."); return; }
                          showToast("↩️ Viaggio annullato: scegli un altro servizio sulla mappa.");
                          supabase.from("my_assignments").select("*").then(({ data }) => setAssignments((data as Assignment[]) ?? []));
                        }}>↩️ Annulla viaggio</button>
                    )}
                  </div>
                </div>
              </Popup>
            </MovingMarker>}
            </Fragment>
          );
        })}
      </MapContainer>

      <style>{`
        .fs-map { height: 100vh; height: 100dvh; }
        .leaflet-marker-icon.fs-mv { transition: transform .25s linear; }
        .fs-zooming .leaflet-marker-icon.fs-mv { transition: none; }
        .leaflet-zoom-anim .leaflet-marker-icon.fs-mv { transition: transform .25s cubic-bezier(0,0,.25,1); }
        body.fs-lite *:not(.fs-mv), body.fs-lite *::before, body.fs-lite *::after { animation: none !important; transition: none !important; backdrop-filter: none !important; }
        body.fs-lite .leaflet-marker-pane *, body.fs-lite .leaflet-marker-pane { filter: none !important; }
        .fs-top { position: absolute; top: 10px; left: 62px; z-index: 1000; max-width: calc(100% - 72px); }
        .fs-pill { display: flex; align-items: center; gap: 10px; background: rgba(255,255,255,.92); backdrop-filter: blur(10px);
          border: 1px solid rgba(0,0,0,.05); border-radius: 14px; padding: 6px 12px 6px 8px;
          box-shadow: 0 4px 16px rgba(0,0,0,.18); cursor: pointer; text-align: left; max-width: 100%; font-family: inherit;
          transition: box-shadow .18s, transform .18s; }
        .fs-pill:hover { box-shadow: 0 6px 22px rgba(0,0,0,.24); transform: translateY(-1px); }
        .fs-pill-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
        .fs-chips { display: flex; gap: 8px; font-size: 11px; font-weight: 800; margin-top: 2px; white-space: nowrap; }
        .fs-stats-pop { position: absolute; top: calc(100% + 8px); left: 0; z-index: 1300; background: #fff; color: #111; border-radius: 16px;
          box-shadow: 0 16px 40px rgba(0,0,0,.32); border: 1px solid rgba(0,0,0,.05); padding: 0; overflow: hidden; width: min(300px, 86vw); font-size: 13px; text-align: left; }
        .fs-stats-head { background: linear-gradient(135deg,#1D3D6B,#13294B); border-bottom: 3px solid #EA6A1F; color: #fff; font-weight: 800; font-size: 14px; padding: 11px 14px; }
        .fs-stats-body { padding: 12px 14px; }
        .fs-stat-row { display: flex; justify-content: space-between; gap: 8px; padding: 4px 0; }
        .fs-stat-btn { border: none; background: #f1f5f9; border-radius: 9px; padding: 7px 9px; font-weight: 700; font-size: 12px; cursor: pointer; }
        .fs-stat-btn:hover { background: #e2e8f0; }
        .fs-name { font-weight: 800; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #111; max-width: 190px; }
        .fs-money { font-size: 16px; font-weight: 800; color: #15803D; white-space: nowrap; transition: transform .2s; display: inline-flex; align-items: center; gap: 2px; }
        .fs-money-flash { animation: money-flash 1.8s ease-out; }
        @keyframes money-flash { 0% { transform: scale(1); text-shadow: none }
          15% { transform: scale(1.25); text-shadow: 0 0 12px #22C55E; color: #16A34A }
          60% { transform: scale(1.1); text-shadow: 0 0 8px #22C55E } 100% { transform: scale(1); text-shadow: none } }
        .fs-pop { position: absolute; z-index: 1300; left: 50%; pointer-events: none; animation: pop-rise 1.9s ease-out forwards; }
        .fs-pop-chip { display: inline-flex; align-items: center; gap: 6px; background: rgba(21,128,61,.95); color: #fff;
          font-weight: 800; font-size: 14px; padding: 4px 11px; border-radius: 999px; box-shadow: 0 4px 12px rgba(0,0,0,.22); white-space: nowrap; }
        .fs-pop-sub { font-weight: 600; font-size: 11px; opacity: .85; max-width: 140px; overflow: hidden; text-overflow: ellipsis; }
        @keyframes pop-rise { 0% { transform: translate(-50%, 8px) scale(.92); opacity: 0 }
          14% { transform: translate(-50%, 0) scale(1); opacity: 1 } 72% { opacity: 1 } 100% { transform: translate(-50%, -22px); opacity: 0 } }
        .fs-rep { color: #92400E; font-weight: 800; margin-left: 6px; background: #FEF3C7; border: 1px solid #FDE68A; border-radius: 999px; padding: 1px 8px; font-size: 12.5px; }
        .fs-top { display: flex; align-items: center; gap: 8px; flex-wrap: nowrap; }
        .fs-top > .fs-pill { min-width: 0; }
        .fs-weather-btn { flex-shrink: 0; display: flex; align-items: center; gap: 6px; padding: 6px 10px !important; white-space: nowrap; }
        .fs-fuel-btn { white-space: nowrap; flex-shrink: 0; display: flex; flex-direction: column; justify-content: center; gap: 5px; min-width: 150px; text-align: left; }
        .fs-fuel-head { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; }
        .fs-fuel-note { font-size: 11px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .fs-weather-ico { font-size: 20px; line-height: 1; }
        .fs-weather-bonus { color: #15803D; }
        .fs-fuel-head strong { font-variant-numeric: tabular-nums; }
        .fs-fuel-bar { display: block; height: 9px; background: #e5e7eb; border-radius: 999px; overflow: hidden; }
        .fs-fuel-bar > span { display: block; height: 100%; border-radius: 999px; transition: width .4s, background .4s; }
        @media (max-width: 760px) { .fs-fuel-word { display: none; } }
        .fs-first { position: absolute; z-index: 1050; left: 50%; transform: translateX(-50%); bottom: calc(24px + env(safe-area-inset-bottom));
          width: min(520px, calc(100% - 20px)); display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 16px;
          background: linear-gradient(135deg,#F97316,#C2410C); color: #fff; box-shadow: 0 8px 24px rgba(0,0,0,.35); animation: note-glow 2s infinite; }
        @media (max-width: 760px) { .fs-first { bottom: calc(80px + env(safe-area-inset-bottom)); } }
        .fs-auto { font-size: 10px; font-weight: 800; color: #fff; background: #0F766E; border-radius: 6px; padding: 1px 6px; width: fit-content; }
        .fs-burger { position: absolute; top: 10px; left: 10px; z-index: 1000; width: 44px; height: 44px; border-radius: 13px; border: none;
          background: linear-gradient(135deg,#F59E0B,#EA6A1F); cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px;
          box-shadow: 0 4px 14px rgba(194,65,12,.45); transition: transform .18s, box-shadow .18s; }
        .fs-burger:hover { transform: translateY(-1px); box-shadow: 0 6px 18px rgba(194,65,12,.55); }
        .fs-burger span { display: block; width: 20px; height: 2.5px; border-radius: 2px; background: #fff; }
        .fs-map .leaflet-top.leaflet-left { top: 116px; }
        .fs-fire-pin { box-shadow: 0 0 0 4px rgba(194,65,12,.4), 0 3px 10px rgba(0,0,0,.5); animation: maxi-pulse 1.3s infinite; }
        .fs-drawer-group { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: .08em; color: #EA6A1F; padding: 14px 14px 4px; }
        .fs-legend { position: absolute; left: 10px; bottom: 96px; z-index: 1000; font-family: system-ui, sans-serif; }
        .fs-legend-btn { border: none; border-radius: 999px; padding: 7px 12px; background: #fff; color: #111; font-weight: 700; font-size: 13px; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.3); }
        .fs-legend-box { margin-bottom: 8px; position: absolute; bottom: 38px; left: 0; width: 250px; max-height: 60vh; overflow: auto; background: #fff; color: #111; border-radius: 14px; padding: 10px 12px; box-shadow: 0 8px 28px rgba(0,0,0,.3); font-size: 12.5px; }
        .fs-legend-h { font-weight: 800; font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: #666; margin: 8px 0 4px; }
        .fs-legend-h:first-child { margin-top: 0; }
        .fs-legend-row { display: flex; align-items: center; gap: 8px; padding: 2px 0; }
        .fs-legend-drop { width: 16px; height: 16px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .fs-legend-drop b { transform: rotate(45deg); color: #fff; font-size: 10px; }
        .fs-handoff-pin { box-shadow: 0 0 0 4px rgba(220,38,38,.4), 0 3px 10px rgba(0,0,0,.5); animation: maxi-pulse 1.1s infinite; }
        .fs-maxi-pin { box-shadow: 0 0 0 4px rgba(220,38,38,.4), 0 3px 10px rgba(0,0,0,.5); animation: maxi-pulse 1.3s infinite; }
        @keyframes maxi-pulse { 0%,100% { box-shadow: 0 0 0 4px rgba(220,38,38,.45), 0 3px 10px rgba(0,0,0,.5) }
          50% { box-shadow: 0 0 0 13px rgba(220,38,38,0), 0 3px 10px rgba(0,0,0,.5) } }
        .fs-mis-popup .leaflet-popup-content-wrapper { border-radius: 14px; box-shadow: 0 12px 34px rgba(0,0,0,.28); padding: 0; overflow: hidden; }
        .fs-mis-popup .leaflet-popup-content { margin: 0; width: 258px !important; }
        .fs-mis-popup .leaflet-popup-tip { box-shadow: 0 12px 34px rgba(0,0,0,.28); }
        .fs-mis-popup a.leaflet-popup-close-button { top: 6px; right: 7px; color: rgba(255,255,255,.95); width: 20px; height: 20px; font-size: 18px; }
        .fs-mis-bar { display: flex; align-items: center; gap: 8px; padding: 9px 30px 9px 12px; color: #fff; }
        .fs-mis-title { font-weight: 800; font-size: 13.5px; line-height: 1.22; flex: 1; }
        .fs-mis-code { flex-shrink: 0; font-size: 10px; font-weight: 900; color: #111; background: rgba(255,255,255,.92);
          padding: 2px 8px; border-radius: 999px; text-transform: uppercase; letter-spacing: .3px; }
        .fs-mis-body { padding: 10px 12px 11px; font-size: 13px; color: #374151; line-height: 1.4; }
        .fs-mis-meta { display: flex; flex-wrap: wrap; gap: 7px; margin: 7px 0 2px; }
        .fs-mis-meta span { background: #f3f4f6; border-radius: 8px; padding: 3px 8px; font-size: 12.5px; font-weight: 800; color: #111827; }
        .fs-mis-req { font-size: 12px; color: #6b7280; margin-top: 4px; }
        .fs-amb-popup .leaflet-popup-content-wrapper { border-radius: 14px; box-shadow: 0 12px 34px rgba(0,0,0,.30); padding: 0; overflow: hidden; }
        .fs-amb-popup .leaflet-popup-content { margin: 0; width: 232px !important; }
        .fs-amb-popup .leaflet-popup-tip { box-shadow: 0 12px 34px rgba(0,0,0,.30); }
        .fs-amb-popup a.leaflet-popup-close-button { top: 6px; right: 6px; color: rgba(255,255,255,.9); }
        .fs-amb { font-family: inherit; }
        .fs-amb-bar { height: 34px; display: flex; align-items: center; gap: 8px; padding: 0 12px; color: #fff; }
        .fs-amb-bar .fs-amb-sign { font-weight: 800; font-size: 14px; color: #fff; letter-spacing: .2px; }
        .fs-amb-bar .fs-amb-org { font-weight: 800; font-size: 13px; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .fs-amb-bar .fs-amb-callsmall { font-size: 10px; color: rgba(255,255,255,.85); font-weight: 700; }
        .fs-amb-code { margin-left: auto; font-size: 10px; font-weight: 900; color: #111; background: rgba(255,255,255,.92);
          padding: 2px 8px; border-radius: 999px; text-transform: uppercase; letter-spacing: .4px; flex-shrink: 0; }
        .fs-amb-body { padding: 10px 12px 11px; }
        .fs-amb-title { font-size: 13px; color: #111827; font-weight: 700; line-height: 1.25; margin-bottom: 7px; }
        .fs-amb-row { display: flex; align-items: center; gap: 7px; font-size: 12px; color: #4b5563; padding: 2px 0; }
        .fs-amb-row b { color: #111827; font-weight: 700; }
        .fs-amb-free { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #15803D; font-weight: 800;
          background: #ecfdf3; border: 1px solid #bbf7d0; border-radius: 9px; padding: 6px 8px; margin-top: 4px; }
        .fs-amb-cancel { margin-top: 9px; width: 100%; border: none; background: #374151; color: #fff; border-radius: 10px;
          padding: 8px 10px; cursor: pointer; font-weight: 800; font-size: 12px; transition: background .15s; }
        .fs-amb-cancel:hover { background: #1f2937; }
        .fs-drawer-bg { position: fixed; inset: 0; z-index: 1300; background: rgba(0,0,0,.4); opacity: 0; pointer-events: none; transition: opacity .25s; }
        .fs-drawer-bg.open { opacity: 1; pointer-events: auto; }
        .fs-drawer { position: fixed; top: 0; left: 0; bottom: 0; z-index: 1310; width: min(290px, 84vw); background: #fff;
          box-shadow: 6px 0 28px rgba(0,0,0,.35); transform: translateX(-105%); transition: transform .28s cubic-bezier(.2,.8,.2,1);
          display: flex; flex-direction: column; padding: 12px 10px calc(12px + env(safe-area-inset-bottom)); overflow-y: auto; }
        .fs-drawer.open { transform: translateX(0); }
        .fs-drawer-head { display: flex; align-items: center; gap: 10px; margin: -12px -10px 10px; padding: 16px 12px;
          background: linear-gradient(135deg,#1D3D6B,#13294B); border-radius: 0 0 18px 18px; box-shadow: inset 0 -4px 0 #EA6A1F, 0 4px 14px rgba(19,41,75,.3); }
        .fs-drawer-name { font-weight: 800; font-size: 15px; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .fs-drawer-sub { font-size: 12px; color: rgba(255,255,255,.92); font-weight: 700; }
        .fs-drawer-x { border: none; background: rgba(255,255,255,.22); color: #fff; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; font-size: 15px; }
        .fs-drawer-x:hover { background: rgba(255,255,255,.35); }
        .fs-drawer-item { display: flex; align-items: center; gap: 12px; width: 100%; border: none; background: transparent; color: #111;
          font: inherit; font-size: 15px; font-weight: 700; padding: 9px 8px; border-radius: 12px; cursor: pointer; text-align: left;
          transition: background .15s, transform .12s; }
        .fs-drawer-item:hover { background: #f3f4f6; transform: translateX(2px); }
        .fs-drawer-item:active { transform: translateX(2px) scale(.99); }
        .fs-drawer-ico { width: 38px; height: 38px; border-radius: 11px; display: flex; align-items: center; justify-content: center;
          font-size: 19px; flex-shrink: 0; color: #fff; box-shadow: 0 2px 6px rgba(0,0,0,.18); }
        .fs-drawer-badge { background: #DC2626; color: #fff; font-size: 12px; min-width: 22px; height: 22px; border-radius: 11px;
          display: flex; align-items: center; justify-content: center; padding: 0 6px; animation: note-pulse 1.4s infinite; }
        .fs-drawer-exit { color: #555; }
        .fs-toast { bottom: 24px; }
        .fs-theme-btn { position: absolute; z-index: 1000; top: 62px; right: 10px; width: 42px; height: 42px; border-radius: 50%;
          border: 1px solid rgba(0,0,0,.05); background: rgba(255,255,255,.92); backdrop-filter: blur(10px); font-size: 20px; cursor: pointer;
          box-shadow: 0 4px 16px rgba(0,0,0,.18); transition: transform .18s, box-shadow .18s; }
        .fs-theme-btn:hover { transform: translateY(-1px); box-shadow: 0 6px 22px rgba(0,0,0,.24); }
        .fs-chat-btn { position: absolute; z-index: 1000; left: 10px; bottom: 24px; width: 52px; height: 52px; border-radius: 50%;
          border: 3px solid #fff; background: linear-gradient(135deg,#1D3D6B,#13294B); color: #fff; font-size: 24px; cursor: pointer; box-shadow: 0 3px 12px rgba(19,41,75,.45); }
        .fs-chat-dot { position: absolute; top: 2px; right: 2px; width: 14px; height: 14px; border-radius: 50%; background: #DC2626;
          border: 2px solid #fff; animation: note-pulse 1.4s infinite; }
        .fs-chat { position: absolute; z-index: 1060; left: 10px; bottom: 86px; width: min(360px, calc(100% - 20px)); height: min(460px, 65vh);
          background: #fff; border-radius: 14px; box-shadow: 0 8px 28px rgba(0,0,0,.35); display: flex; flex-direction: column; overflow: hidden; }
        .fs-badge { position: absolute; top: -6px; right: -6px; min-width: 20px; height: 20px; border-radius: 10px; background: #DC2626;
          color: #fff; font-size: 12px; font-weight: 800; display: flex; align-items: center; justify-content: center; padding: 0 5px;
          border: 2px solid #fff; animation: note-pulse 1.4s infinite; }
        .fs-menu-alert { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; border: none; cursor: pointer;
          background: linear-gradient(135deg,#FB923C,#E11D48); color: #fff; font-weight: 700; font-size: 14px; line-height: 1.3;
          border-radius: 14px; padding: 11px 13px; margin: 0 0 8px; }
        .fs-menu-alert b { background: #fff; color: #E11D48; border-radius: 9px; padding: 5px 10px; font-size: 13px; white-space: nowrap; }
        .fs-notes { position: absolute; z-index: 1050; bottom: 80px; left: 50%; transform: translateX(-50%); width: min(560px, calc(100% - 20px));
          display: grid; gap: 8px; }
        .fs-note { display: flex; align-items: center; gap: 10px; background: linear-gradient(135deg,#F59E0B,#B45309); color: #fff;
          border-radius: 14px; padding: 10px 12px; box-shadow: 0 6px 20px rgba(0,0,0,.35); animation: note-in .4s ease-out, note-glow 2s infinite; }
        @keyframes note-in { from { transform: translateY(-12px); opacity: 0 } to { transform: none; opacity: 1 } }
        @keyframes note-glow { 0%,100% { box-shadow: 0 6px 20px rgba(0,0,0,.35) } 50% { box-shadow: 0 6px 26px rgba(245,158,11,.9) } }
        @keyframes note-pulse { 0%,100% { transform: scale(1) } 50% { transform: scale(1.18) } }
        .fs-fleet { position: absolute; top: 62px; left: 10px; z-index: 1000; }
        .fs-fleet-btn { background: rgba(255,255,255,.92); backdrop-filter: blur(10px); border: 1px solid rgba(0,0,0,.05); border-radius: 14px;
          padding: 7px 12px; font-size: 13px; font-weight: 600; box-shadow: 0 4px 16px rgba(0,0,0,.18); cursor: pointer; font-family: inherit; color: #111;
          transition: transform .18s, box-shadow .18s; }
        .fs-fleet-btn:hover { transform: translateY(-1px); box-shadow: 0 6px 22px rgba(0,0,0,.24); }
        .fs-fleet-ico { position: relative; width: 44px; height: 44px; border-radius: 13px; border: none;
          background: linear-gradient(135deg,#F97316,#C2410C); color: #fff; font-size: 21px; cursor: pointer;
          display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 14px rgba(194,65,12,.45);
          transition: transform .18s, box-shadow .18s; }
        .fs-fleet-ico:hover { transform: translateY(-1px); box-shadow: 0 6px 18px rgba(194,65,12,.6); }
        .fs-fleet-ico.open { box-shadow: 0 0 0 3px rgba(249,115,22,.35), 0 4px 14px rgba(194,65,12,.5); }
        .fs-fleet-badge { position: absolute; top: -5px; right: -5px; background: #111; color: #fff; font-size: 11px; font-weight: 800;
          min-width: 18px; height: 18px; border-radius: 9px; display: flex; align-items: center; justify-content: center; padding: 0 5px; border: 2px solid #fff; }
        .fs-fleet-head { background: linear-gradient(135deg,#1D3D6B,#13294B); border-bottom: 3px solid #EA6A1F; color: #fff; padding: 11px 14px; }
        .fs-fleet-head-t { font-weight: 800; font-size: 15px; display: block; }
        .fs-fleet-head-sub { font-size: 12px; opacity: .95; display: block; margin-top: 1px; }
        .fs-fleet-head-sub strong { font-weight: 800; }
        .fs-fleet-list { margin-top: 8px; width: min(340px, calc(100vw - 20px)); background: #fff; border-radius: 16px; box-shadow: 0 16px 40px rgba(0,0,0,.3);
          border: 1px solid rgba(0,0,0,.05); max-height: 66vh; overflow-y: auto; overflow-x: hidden; }
        @media (max-width: 760px) {
          .fs-toast { bottom: calc(24px + env(safe-area-inset-bottom)); }
          .fs-notes { bottom: auto; top: 160px; }
          .fs-theme-btn { top: 10px; }
          /* telefono: scheda associazione su tutta la riga; sotto una riga ordinata con gasolio, elettricità e meteo uguali */
          .fs-top { left: 62px; right: 60px; max-width: none; flex-wrap: wrap; gap: 6px; align-items: stretch; }
          .fs-top > .fs-org-wrap, .fs-top > .fs-pill { flex: 1 1 100%; width: 100%; }
          .fs-org-wrap > .fs-pill { width: 100%; }
          .fs-fuel-extra, .fs-fuel-word { display: none; }
          .fs-fuel-btn { overflow: hidden; }
          .fs-fuel-head { justify-content: flex-start; }
          .fs-fuel-head > span { overflow: hidden; text-overflow: ellipsis; }
          .fs-weather-btn { flex-direction: column; justify-content: center; gap: 0; padding: 4px 8px !important; min-width: 52px; }
          .fs-weather-ico { font-size: 18px !important; }
          .fs-weather-bonus { font-size: 11.5px; }
          .fs-name { font-size: 13px; }
          .fs-money { font-size: 14px; }
          .fs-fuel-btn { flex: 1 1 0; min-width: 0; padding: 6px 10px !important; font-size: 11.5px !important; gap: 4px; }
          .fs-fuel-bar { height: 8px; }
          .fs-rep { font-size: 12px; padding: 1px 7px; }
          .fs-fleet { top: 62px; left: 10px; }
          .fs-map .leaflet-control-zoom { display: none; }
          .fs-chat-btn { bottom: calc(20px + env(safe-area-inset-bottom)); width: 48px; height: 48px; font-size: 22px; }
          .fs-chat { left: 8px; right: 8px; width: auto; bottom: calc(76px + env(safe-area-inset-bottom)); height: 55vh; }
          .leaflet-bottom { bottom: env(safe-area-inset-bottom); }
          .fs-pill { padding: 5px 10px 5px 6px; }
        }
        @keyframes amb-blink { 0% { filter: drop-shadow(0 0 6px #3b82f6) } 50% { filter: drop-shadow(0 0 6px #ef4444) } }
        @keyframes boat-wake { 0%,100% { opacity: .9; transform: scaleX(1) } 50% { opacity: .5; transform: scaleX(1.3) } }
        @keyframes heli-rotor { 0% { transform: scaleX(1) } 50% { transform: scaleX(.15) } 100% { transform: scaleX(1) } }
        @keyframes heli-bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-3px) } }
        @keyframes amb-light-a { 0% { background: #60a5fa; box-shadow: 0 0 5px 2px rgba(59,130,246,.9) } 50% { background: transparent; box-shadow: none } }
        @keyframes amb-light-b { 0% { background: transparent; box-shadow: none } 50% { background: #60a5fa; box-shadow: 0 0 5px 2px rgba(59,130,246,.9) } }
        @keyframes ev-pulse { 0%,100% { box-shadow: 0 0 0 0 rgba(124,58,237,.6) } 50% { box-shadow: 0 0 0 10px rgba(124,58,237,0) } }`}</style>

      {selected && (
        <MissionPanel mission={selected} onClose={() => setSelected(null)}
                      onClaimed={(text) => { setSelected(null); showToast(text); setTimeout(() => {
                        supabase.from("my_assignments").select("*").then(({ data }) => setAssignments((data as Assignment[]) ?? []));
                      }, 300); }} />
      )}

      {org && <AcquisitionModal onDone={(t) => setToast(t)} />}
      {org && <OfferOutcomeModal />}
      {org && <SeasonRecapModal />}
      {toast && (
        <div className="fs-toast" style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", zIndex: 1200,
                      background: "#111", color: "#fff", padding: "12px 18px", borderRadius: 12, fontWeight: 600,
                      boxShadow: "0 6px 24px rgba(0,0,0,.35)", maxWidth: "90vw", textAlign: "center" }}>{toast}</div>
      )}
    </div>
  );
}
