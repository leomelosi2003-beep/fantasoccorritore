"use client";

import { useLiveries, vehicleImg } from "@/lib/liveries";
import { useCallback, useEffect, useRef, useMemo, useState, type CSSProperties } from "react";
import { gameConfirm } from "@/lib/confirm";
import { useRouter } from "next/navigation";
import { supabase, friendlyError, livery, type Organization } from "@/lib/supabase";
import { ModelImage, BuilderLogo } from "@/components/VehicleArt";
import FactionEmblem, { FACTION_STYLES } from "@/components/FactionEmblem";
import EquipmentIcon from "@/components/EquipmentIcon";
import TutorialCoach from "@/components/TutorialCoach";
import PageHeader from "@/components/PageHeader";
import AppIcon from "@/components/AppIcon";

type Model = { id: string; name: string; base_cost: number; speed_factor: number; vmax_kmh?: number | null; agility?: number | null;
  base_reliability: number; base_durability: number; image_url: string | null; description: string | null;
  tank_liters: number; consumption_l100: number; electric?: boolean; range_km?: number | null; ability_label?: string | null; automedica?: boolean; moto?: boolean; boat?: boolean; ordinaria?: boolean; aib?: boolean; maxi?: boolean; maxi_slots?: number; transfer_only?: boolean };
type Builder = { id: string; name: string; cost: number; value_score: number; reliability: number;
  durability: number; certification: Cert; bonus: Record<string, number>; logo_url: string | null; description: string | null };
type Equip = { code: string; slot: string; category: string; name: string; cost: number; provides: string[];
  effects: { reward_mult?: number; on?: string; fatigue_mult?: number }; description: string | null; image_url: string | null; sort: number; starter: boolean };
type Base = { id: string; name: string; vehicle_capacity: number; is_headquarters: boolean; org_id?: string };
type Vehicle = { id: string; call_sign: string; base_id: string; model_id: string; builder_id: string;
  certification: Cert; reliability: number; durability: number; value_score: number; wear: number;
  status: "disponibile" | "in_servizio" | "manutenzione" | "fuori_servizio"; maintenance_until: string | null; equipment: string[];
  speed_level?: number; fuel_liters: number; battery_pct?: number; converted_ordinaria?: boolean; long_emergency?: boolean;
  odometer_km?: number; overhaul_km?: number; km_retired?: boolean; overhauled_at?: string | null; service_km?: number; serviced_at?: string | null; issue_open?: boolean; body_damage?: number };
const SPEED_COST = [6000, 12000, 24000];
// Limite chilometrico per le emergenze (come le regole sui mezzi di soccorso): oltre, l'ambulanza fa solo ordinari
const KM_LIMIT = 250000;
const SERVICE_KM = 15000; // revisione obbligatoria ogni 15.000 km (tutti i mezzi di terra)
const SERVICE_WARN = 2000; // avviso negli ultimi 2.000 km
const kmFmt = (n: number) => Math.round(n).toLocaleString("it-IT") + " km";
// Tipo di mezzo nel garage (per ordinare e filtrare)
type Kind = "emergenza" | "ordinaria" | "passo_lungo" | "automedica" | "moto" | "barca" | "aib" | "maxi";
const KINDS: { k: Kind; icon: string; label: string }[] = [
  { k: "emergenza", icon: "🚑", label: "Emergenza" },
  { k: "ordinaria", icon: "🚗", label: "Ordinarie" },
  { k: "passo_lungo", icon: "🚐", label: "Passo lungo" },
  { k: "automedica", icon: "🩺", label: "Automediche" },
  { k: "moto", icon: "🛵", label: "Moto" },
  { k: "barca", icon: "⛵", label: "Barche" },
  { k: "aib", icon: "🔥", label: "Antincendio" },
  { k: "maxi", icon: "🆘", label: "Maxi emergenze" },
];
const kindRank = (k: Kind) => KINDS.findIndex((x) => x.k === k);
type Cert = "trasporto" | "base" | "avanzata_rianimazione";

const CERT: Record<Cert, { label: string; color: string }> = {
  trasporto: { label: "Trasporto", color: "#3B82F6" },
  base: { label: "Emergenza", color: "#EAB308" },
  avanzata_rianimazione: { label: "Rianimazione", color: "#DC2626" },
};
// stato del mezzo come pastiglia colorata, facile da leggere a colpo d'occhio
const PILL: Record<Vehicle["status"], [string, string, string]> = {
  disponibile: ["🟢 Pronto in sede", "#DCFCE7", "#166534"], in_servizio: ["🚨 In servizio", "#FFE4D6", "#C2410C"],
  manutenzione: ["🔧 In officina", "#EDE9FE", "#5B21B6"], fuori_servizio: ["🏷️ All'asta", "#E5E7EB", "#374151"],
};
function StatusPill({ v }: { v: { status: Vehicle["status"]; issue_open?: boolean; maintenance_until?: string | null } }) {
  const [t, bg, fg] = v.issue_open && v.status === "disponibile" ? ["⚠️ Guasto: portalo in officina", "#FEE2E2", "#B91C1C"] : PILL[v.status];
  const until = v.status === "manutenzione" && v.maintenance_until ? ` fino alle ${new Date(v.maintenance_until).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}` : "";
  return <span style={{ display: "inline-block", background: bg, color: fg, fontWeight: 800, fontSize: 12.5, borderRadius: 999, padding: "3px 10px", whiteSpace: "nowrap" }}>{t}{until}</span>;
}
const STATUS: Record<Vehicle["status"], string> = {
  disponibile: "Disponibile", in_servizio: "In servizio", manutenzione: "In manutenzione", fuori_servizio: "🏷️ All'asta (Ambulanze usate)",
};
// Gruppi di presidi: scelta singola per slot, oppure multipla (immobilizzazione)
const GROUPS: { key: string; title: string; required: boolean; multi: boolean }[] = [
  { key: "monitor", title: "Defibrillatore / cardiomonitor", required: true, multi: false },
  { key: "barella", title: "Barella", required: true, multi: false },
  { key: "borsoni", title: "Borsoni emergenza", required: false, multi: false },
  { key: "massaggiatore", title: "Massaggiatore automatico", required: false, multi: false },
  { key: "immobilizzazione", title: "Immobilizzazione", required: false, multi: true },
];
const CAN: Record<string, string> = {
  emergenza: "Emergenze 118", defib: "Codici rossi", ecg: "Servizi ECG",
  spinale: "Incidenti stradali", ked: "Incastrati", spinale_ped: "Traumi pediatrici",
  cucchiaio: "Cadute dall'alto", steccobende: "Fratture",
};
const euro = (n: number) => n.toLocaleString("it-IT") + " €";
type Power = "gasolio" | "elettrica" | "automedica" | "moto" | "barca" | "ordinaria" | "aib" | "maxi";
const TYPES: { k: Power; icon: string; label: string; color: string; what: string; info: string }[] = [
  { k: "gasolio", icon: "🚑", label: "Ambulanza", color: "#111", what: "Emergenze 118: verdi, gialli e rossi",
    info: "Il mezzo di base del gioco: fa tutte le emergenze 118. Più presidi monti, più tipi di servizio può fare." },
  { k: "elettrica", icon: "⚡", label: "Ambulanza elettrica", color: "#16A34A", what: "Come l'ambulanza, senza gasolio",
    info: "Si ricarica in 1 minuto in sede (circa 30 € a pieno), ma ha poca autonomia: se il servizio è troppo lontano non parte." },
  { k: "automedica", icon: "🩺", label: "Automedica", color: "#B91C1C", what: "Solo gialli e rossi, arriva prima",
    info: "A bordo 1 autista + 1 medico, ECG e defibrillatore inclusi. Arriva prima e prende il posto, poi aspetta una tua ambulanza (max 15 minuti)." },
  { k: "moto", icon: "🛵", label: "Moto", color: "#EA580C", what: "La più veloce: ruba i servizi",
    info: "Come l'automedica ma con 1-2 soccorritori. Massimo 2 moto per sede." },
  { k: "barca", icon: "⛵", label: "Barca", color: "#0369A1", what: "Soccorsi in mare",
    info: "Unico mezzo per i servizi in mare. Resta ormeggiata in mare, porta il paziente al porto dove lo prende una tua ambulanza. A bordo 1 bagnino + 1-2 soccorritori." },
  { k: "ordinaria", icon: "🚗", label: "Ordinaria", color: "#0E7490", what: "Dimissioni e trasporti ordinari",
    info: "Costa poco e non monta presidi. È l'unico mezzo che fa dimissioni e trasporti ordinari." },
  { k: "aib", icon: "🔥", label: "Antincendio (AIB)", color: "#C2410C", what: "Incendi boschivi",
    info: "Pickup 4x4 con acqua e naspo: va solo sugli incendi boschivi, con volontari AIB a bordo." },
  { k: "maxi", icon: "🆘", label: "Maxi emergenze", color: "#B91C1C", what: "PMA, logistica, cinofila, droni",
    info: "Camion e furgone comando: vanno solo sulle maxi emergenze. Dentro ci carichi i moduli (PMA, unità logistica, ricerca e soccorso/cinofila, droni) da Officina → Presidi: più moduli, più guadagni sulla maxi. Col PMA i feriti vanno al PMA invece che in ospedale." },
];
// Kit di presidi pronti (chiave = slot)
const KITS: { k: string; label: string; what: string; pick: Record<string, string> }[] = [
  { k: "base", label: "Essenziale", what: "Emergenze e codici rossi",
    pick: { monitor: "dae", barella: "barella_std", borsoni: "borsoni" } },
  { k: "trauma", label: "Completo", what: "+ tutti gli incidenti, cadute e fratture",
    pick: { monitor: "dae", barella: "barella_std", borsoni: "borsoni", spinale: "spinale", collari: "collari", ked: "ked",
            cucchiaio: "cucchiaio", steccobende: "steccobende", spinale_ped: "spinale_ped" } },
  { k: "top", label: "Top", what: "+ ECG, barella autocaricante e massaggiatore",
    pick: { monitor: "lt15", barella: "barella_auto", borsoni: "borsoni", spinale: "spinale", collari: "collari", ked: "ked",
            cucchiaio: "cucchiaio", steccobende: "steccobende", spinale_ped: "spinale_ped", materasso: "materasso", massaggiatore: "massaggiatore" } },
];
const litri = (n: number) => (Math.round(n * 10) / 10).toLocaleString("it-IT") + " L";
const RISERVA = 5; // sotto questi litri il mezzo non parte

const shell: CSSProperties = { minHeight: "100vh", background: "#EEF3FA", fontFamily: "Inter, system-ui, -apple-system, sans-serif" };
const wrap: CSSProperties = { maxWidth: 980, margin: "0 auto", padding: 16 };
const box: CSSProperties = { background: "#fff", borderRadius: 20, padding: 16, boxShadow: "0 1px 2px rgba(15,23,42,.05), 0 10px 28px rgba(15,23,42,.08)", border: "1px solid #E9EEF6" };
const grid: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 };
const btn: CSSProperties = { padding: "10px 14px", borderRadius: 12, border: "none", background: "linear-gradient(135deg,#3B82F6,#1D4ED8)", color: "#fff",
  fontWeight: 600, cursor: "pointer", fontSize: 15 };

function Bar({ label, value, color = "#111", text }: { label: string; value: number; color?: string; text?: string }) {
  return (
    <div style={{ fontSize: 12, color: "#555", marginTop: 4 }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}><span>{label}</span><span>{text ?? Math.round(value)}</span></div>
      <div style={{ height: 6, background: "#eee", borderRadius: 3 }}>
        <div style={{ width: `${Math.min(100, value)}%`, height: 6, background: color, borderRadius: 3 }} />
      </div>
    </div>
  );
}

function Pill({ cert }: { cert: Cert }) {
  return <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 8px", borderRadius: 20, color: "#fff",
                        background: CERT[cert].color }}>{CERT[cert].label}</span>;
}

export default function Garage() {
  useLiveries();
  const router = useRouter();
  const [org, setOrg] = useState<Organization | null>(null);
  const [models, setModels] = useState<Model[]>([]);
  const [builders, setBuilders] = useState<Builder[]>([]);
  const [bases, setBases] = useState<Base[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [equip, setEquip] = useState<Equip[]>([]);
  const [picked, setPicked] = useState<Partial<Record<string, string>>>({});
  const [shop, setShop] = useState(false);
  const [gtab, setGtab] = useState<"mezzi" | "benzina">("mezzi");
  const [vOpen, setVOpen] = useState<Record<string, boolean>>({});
  const [useBoth, setUseBoth] = useState<Record<string, boolean>>({});
  useEffect(() => {
    supabase.rpc("my_vehicle_uses").then(({ data }) => {
      const m: Record<string, boolean> = {};
      for (const r of ((data as { id: string; use_both: boolean }[]) ?? [])) m[r.id] = r.use_both;
      setUseBoth(m);
    });
  }, [vehicles]);
  const [modelId, setModelId] = useState<string | null>(null);
  const [builderId, setBuilderId] = useState<string | null>(null);
  const [baseId, setBaseId] = useState<string | null>(null);
  const [callSign, setCallSign] = useState("");
  // quante ambulanze comprare per ogni sede (si possono dividere tra più sedi)
  const [split, setSplit] = useState<Record<string, number>>({});
  const [buyProg, setBuyProg] = useState<string | null>(null);
  const [baseQ, setBaseQ] = useState("");
  // scelta della sede in cui spostare un mezzo (con ricerca)
  const [movePick, setMovePick] = useState<Vehicle | null>(null);
  const [moveQ, setMoveQ] = useState("");
  const [moveErr, setMoveErr] = useState<string | null>(null);
  const qty = Math.max(1, Object.values(split).reduce((a, b) => a + b, 0));
  const [power, setPower] = useState<Power>("gasolio");
  const [wiz, setWiz] = useState(1);           // passo del negozio: 1 tipo, 2 modello, 3 allestitore, 4 presidi, 5 conferma
  const [customKit, setCustomKit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [fuelStock, setFuelStock] = useState(0);
  const [fuelPrice, setFuelPrice] = useState<{ price_eur: number; source: string | null } | null>(null);
  const [liters, setLiters] = useState(100);

  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { router.replace("/"); return; }
    const { data: o } = await supabase.from("organizations").select("id,name,type,funds,reputation,logo_url")
      .eq("owner_id", session.user.id).maybeSingle();
    if (!o) { router.replace("/onboarding"); return; }
    setOrg(o as Organization);
    const [m, b, bs, v, e, fs, fp] = await Promise.all([
      supabase.from("vehicle_models").select("*").eq("is_active", true).order("base_cost"),
      supabase.from("builders").select("*").eq("is_active", true).order("cost"),
      supabase.from("bases").select("id,name,vehicle_capacity,is_headquarters,org_id").or(`org_id.eq.${o.id},collab_org.eq.${o.id}`).order("built_at"),
      supabase.from("vehicles").select("*").eq("org_id", o.id).order("created_at"),
      supabase.from("equipment").select("*").order("slot").order("sort"),
      supabase.from("organizations").select("fuel_stock").eq("id", o.id).maybeSingle(),
      supabase.from("fuel_prices").select("price_eur,source").eq("fuel", "gasolio").maybeSingle(),
    ]);
    setFuelStock(Number(fs.data?.fuel_stock ?? 0));
    setFuelPrice(fp.data ? { price_eur: Number(fp.data.price_eur), source: fp.data.source } : null);
    setEquip((e.data as Equip[]) ?? []);
    setModels((m.data as Model[]) ?? []);
    setBuilders((b.data as Builder[]) ?? []);
    // le sedi condivise dal gemello: utilizzabili, con il nome segnato 🤝 (non sono la mia sede principale)
    setBases((((bs.data as (Base & { org_id: string })[]) ?? [])).map((b) => b.org_id === o.id ? b : { ...b, name: `🤝 ${b.name}`, is_headquarters: false })
      .sort((a, b) => Number((a as { org_id: string }).org_id !== o.id) - Number((b as { org_id: string }).org_id !== o.id)));
    setVehicles((v.data as Vehicle[]) ?? []);
    if (bs.data?.length) setBaseId((cur) => cur ?? (bs.data as Base[])[0].id);
  }, [router]);

  useEffect(() => { load(); }, [load]);
  // chi non ha ancora un'ambulanza trova subito il negozio aperto con la guida
  const autoOpened = useRef(false);
  useEffect(() => {
    if (!autoOpened.current && org && models.length && vehicles.length === 0) { autoOpened.current = true; openShop(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org, models.length, vehicles.length]);

  const model = models.find((m) => m.id === modelId);
  const builder = builders.find((b) => b.id === builderId);
  const pickedCodes = (Object.entries(picked).filter(([k, v]) => !!v && !(k === "barella" && (models.find((m) => m.id === modelId)?.automedica || models.find((m) => m.id === modelId)?.boat)))
    .map(([, v]) => v)) as string[];
  const firstVehicle = vehicles.length === 0;
  const priceOf = (e: Equip) => (firstVehicle && e.starter ? 0 : e.cost);
  const eqCost = equip.filter((e) => pickedCodes.includes(e.code)).reduce((t, e) => t + priceOf(e), 0);
  const total = (model?.base_cost ?? 0) + (builder?.cost ?? 0) + (model?.ordinaria || model?.aib || model?.maxi ? 0 : eqCost);
  const isAm = !!model?.automedica || !!model?.boat; // automedica, moto e barca non hanno la barella
  const isOrd = !!model?.ordinaria; // macchine ordinarie: niente presidi da scegliere
  const isAib = !!model?.aib || !!model?.maxi; // mezzi antincendio e maxi: niente presidi (i moduli maxi si montano in Officina)
  const noKit = isOrd || isAib;
  const ready = !!model && !!builder && (noKit || (!!picked.monitor && (isAm || !!picked.barella)));
  // passo della guida all'acquisto: 1 modello, 2 allestitore, 3 presidi, 4 sigla e compra
  const step: number = !model ? 1 : !builder ? 2 : 4;
  const caps = Array.from(new Set(equip.filter((e) => pickedCodes.includes(e.code)).flatMap((e) => e.provides)));
  const eqName = (c: string) => equip.find((e) => e.code === c)?.name ?? c;
  const stripe = FACTION_STYLES.find((s) => s.type === org?.type)?.colors[0] ?? "#F97316";
  const byId = useMemo(() => ({
    model: Object.fromEntries(models.map((m) => [m.id, m])),
    builder: Object.fromEntries(builders.map((b) => [b.id, b])),
    base: Object.fromEntries(bases.map((b) => [b.id, b])),
  }), [models, builders, bases]);

  // Mezzi ordinati: per sede o per tipo, con filtro per tipo e scelta dell'ordine; sezioni richiudibili
  const [expanded, setExpanded] = useState<Record<string, boolean>>({}); // tendine chiuse di base: si aprono al clic
  const [groupBy, setGroupBy] = useState<"nessuno" | "sede" | "tipo">("nessuno");
  const [q, setQ] = useState("");
  const [kindFilter, setKindFilter] = useState<Kind | "tutti">("tutti");
  const [sortBy, setSortBy] = useState<"tipo" | "nome" | "km" | "usura">("tipo");
  const [layout, setLayout] = useState<"schede" | "elenco">("schede");
  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem("fs_garage_view2") ?? "{}");
      if (g.groupBy) setGroupBy(g.groupBy); if (g.sortBy) setSortBy(g.sortBy); if (g.layout) setLayout(g.layout);
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem("fs_garage_view2", JSON.stringify({ groupBy, sortBy, layout })); } catch {}
  }, [groupBy, sortBy, layout]);
  const kindOf = useCallback((v: Vehicle): Kind => {
    const m = byId.model[v.model_id];
    if (!m) return "emergenza";
    if (m.boat) return "barca";
    if (m.aib) return "aib";
    if (m.maxi) return "maxi";
    if (m.moto) return "moto";
    if (m.automedica) return "automedica";
    if (m.ordinaria || v.converted_ordinaria) return "ordinaria";
    if (m.transfer_only) return "passo_lungo";
    return "emergenza";
  }, [byId]);
  const kmEm = (v: Vehicle) => Math.max(0, Number(v.odometer_km ?? 0) - Number(v.overhaul_km ?? 0));
  const kmServ = (v: Vehicle) => Math.max(0, Number(v.odometer_km ?? 0) - Number(v.service_km ?? 0));
  const needsCare = (v: Vehicle) => !!v.issue_open || Number(v.body_damage ?? 0) > 0 || (!isBoatM(v) && kmServ(v) >= SERVICE_KM - SERVICE_WARN);
  const serviceCost = (v: Vehicle) => 5000 + Math.round(0.1 * (byId.model[v.model_id]?.base_cost ?? 40000));
  const isBoat = (v: Vehicle) => !!byId.model[v.model_id]?.boat;
  function isBoatM(v: Vehicle) { return !!byId.model[v.model_id]?.boat; }
  const kindCounts = useMemo(() => {
    const c: Partial<Record<Kind, number>> = {};
    for (const v of vehicles) { const k = kindOf(v); c[k] = (c[k] ?? 0) + 1; }
    return c;
  }, [vehicles, kindOf]);
  const garageGroups = useMemo(() => {
    const qq = q.trim().toLowerCase();
    const list0 = vehicles.filter((v) => (kindFilter === "tutti" || kindOf(v) === kindFilter)
      && (!qq || v.call_sign.toLowerCase().includes(qq) || (byId.model[v.model_id]?.name ?? "").toLowerCase().includes(qq)
          || (byId.base[v.base_id]?.name ?? "").toLowerCase().includes(qq)));
    const cmp = (a: Vehicle, b: Vehicle) =>
      sortBy === "nome" ? a.call_sign.localeCompare(b.call_sign, "it", { numeric: true })
      : sortBy === "km" ? Number(b.odometer_km ?? 0) - Number(a.odometer_km ?? 0)
      : sortBy === "usura" ? b.wear - a.wear
      : kindRank(kindOf(a)) - kindRank(kindOf(b)) || a.call_sign.localeCompare(b.call_sign, "it", { numeric: true });
    const groups: { key: string; name: string; icon: string; list: Vehicle[] }[] = [];
    if (groupBy === "nessuno" || qq) {
      const list = list0.sort(cmp);
      if (list.length) groups.push({ key: "__tutti__", name: "Tutti", icon: "🚑", list });
    } else if (groupBy === "tipo") {
      for (const k of KINDS) {
        const list = list0.filter((v) => kindOf(v) === k.k).sort(cmp);
        if (list.length) groups.push({ key: "k_" + k.k, name: k.label, icon: k.icon, list });
      }
    } else {
      for (const bs of bases) {
        const list = list0.filter((v) => v.base_id === bs.id).sort(cmp);
        if (list.length) groups.push({ key: bs.id, name: bs.name, icon: bs.is_headquarters ? "⭐" : "🏠", list });
      }
      const others = list0.filter((v) => !bases.some((bs) => bs.id === v.base_id)).sort(cmp);
      if (others.length) groups.push({ key: "__altri__", name: "Altri mezzi", icon: "🏠", list: others });
    }
    return groups;
  }, [vehicles, bases, groupBy, kindFilter, sortBy, kindOf, q, byId]);

  function openShop() {
    setWiz(1); setCustomKit(false);
    setShop(true); setMsg(null); setModelId(null); setBuilderId(null);
    setPicked(vehicles.length === 0
      ? { monitor: "dae", barella: "barella_std", borsoni: "borsoni", spinale: "spinale", collari: "collari" }
      : { monitor: "dae", barella: "barella_std", borsoni: "borsoni" });
    setCallSign(`Alfa ${vehicles.length + 1}`);
    setSplit({}); setBaseQ("");
  }

  // sigle per più mezzi uguali: "Alfa 1", "Alfa 2"… (se finisce con un numero lo incrementa)
  function signs(base: string, n: number) {
    const b = base.trim(); const m = b.match(/^(.*?)(\d+)$/);
    return Array.from({ length: n }, (_, i) => {
      if (i === 0) return b;
      return m ? `${m[1]}${Number(m[2]) + i}` : `${b.slice(0, 17)} ${i + 1}`;
    });
  }

  async function buy() {
    if (!ready || !model || !builder) return;
    const plan = bases.flatMap((b) => Array.from({ length: split[b.id] ?? 0 }, () => b.id));
    if (!plan.length) return;
    setBusy(true); setMsg(null);
    const list = signs(callSign, plan.length);
    const done: string[] = [];
    const skipped: string[] = [];
    let err: string | null = null;
    for (const [k, cs] of list.entries()) {
      setBuyProg(`${k + 1}/${list.length}`);
      const { error } = await supabase.rpc("buy_vehicle", {
        p_model_id: model.id, p_builder_id: builder.id, p_base_id: plan[k], p_call_sign: cs,
        p_equipment: model.ordinaria || model.aib || model.maxi ? [] : pickedCodes,
      });
      if (error && /CALL_SIGN_TAKEN|call_sign_unique/.test(error.message)) {
        // sigla già usata da qualcuno: provo con una lettera in più
        let ok = false;
        for (const suf of ["b", "c", "d", "e", "f"]) {
          const { error: e2 } = await supabase.rpc("buy_vehicle", {
            p_model_id: model.id, p_builder_id: builder.id, p_base_id: plan[k], p_call_sign: `${cs.slice(0, 19)}${suf}`,
            p_equipment: model.ordinaria || model.aib || model.maxi ? [] : pickedCodes });
          if (!e2) { done.push(`${cs.slice(0, 19)}${suf}`); ok = true; break; }
          if (!/CALL_SIGN_TAKEN|call_sign_unique/.test(e2.message)) { err = `${cs}: ${garageError(e2.message)}`; break; }
        }
        if (ok) continue;
        if (err && /Soldi|fondi/i.test(err)) break;
        skipped.push(byId.base[plan[k]]?.name ?? "sede"); err = null; continue;
      }
      if (error && /BASE_FULL/.test(error.message)) { skipped.push(byId.base[plan[k]]?.name ?? "sede"); continue; }
      if (error) { err = `${cs}: ${garageError(error.message)}`; break; }
      done.push(cs);
    }
    setBusy(false); setBuyProg(null);
    if (!done.length) { setMsg({ ok: false, text: err ?? "Errore" }); return; }
    const where = Array.from(new Set(plan.slice(0, done.length))).map((id) => `${byId.base[id]?.name ?? "sede"} ${plan.slice(0, done.length).filter((x) => x === id).length}`).join(", ");
    setMsg({ ok: !err, text: (done.length === 1 ? `${done[0]} è in garage!` : `${done.length} mezzi comprati (${where}): ${done.join(", ")}`)
      + (skipped.length ? ` — non comprati (sede piena): ${Array.from(new Set(skipped)).map((n) => `${n} ${skipped.filter((x) => x === n).length}`).join(", ")}` : "")
      + (err ? ` — fermato: ${err}` : "") });
    setShop(false); setSplit({});
    load();
  }


  // Cambia il nome dell'ambulanza (deve essere unico tra tutti i giocatori)
  async function rename(v: Vehicle) {
    const name = window.prompt("Nuovo nome dell'ambulanza (2-20 caratteri):", v.call_sign);
    if (name === null || name.trim() === v.call_sign) return;
    setMsg(null);
    const { error } = await supabase.rpc("rename_vehicle", { p_vehicle: v.id, p_name: name });
    if (error) { setMsg({ ok: false, text: garageError(error.message) }); return; }
    setMsg({ ok: true, text: `Ora si chiama ${name.trim().replace(/\s+/g, " ")}.` });
    load();
  }

  // Sposta l'ambulanza in un'altra delle tue sedi
  async function move(v: Vehicle, baseId: string): Promise<string | null> {
    if (baseId === v.base_id) return null;
    setMsg(null);
    const { error } = await supabase.rpc("move_vehicle", { p_vehicle: v.id, p_base: baseId });
    if (error) {
      const m = error.message;
      const text = m.includes("VEHICLE_BUSY") ? "È in servizio: spostala quando si libera."
        : m.includes("VEHICLE_LENT") ? "È in prestito a un alleato: riprendila prima."
        : garageError(m);
      setMsg({ ok: false, text });
      return text;
    }
    setMsg({ ok: true, text: `${v.call_sign} ora è a ${byId.base[baseId]?.name}.` });
    load();
    return null;
  }

  // Potenziamento velocità: più veloce in strada e sul posto (3 livelli)
  async function upgradeSpeed(v: Vehicle) {
    const lvl = v.speed_level ?? 0;
    if (lvl >= 3) return;
    const cost = SPEED_COST[lvl];
    if (!(await gameConfirm(`Potenziare ${v.call_sign} al livello ${lvl + 1} per ${cost.toLocaleString("it-IT")} €?\n\n+12% velocità in strada e -12% di tempo sul posto per ogni livello.`))) return;
    setMsg(null);
    const { error } = await supabase.rpc("upgrade_vehicle_speed", { p_vehicle: v.id });
    if (error) { setMsg({ ok: false, text: garageError(error.message) }); return; }
    setMsg({ ok: true, text: `⚡ ${v.call_sign} ora è al livello ${lvl + 1}: più veloce!` });
    load();
  }

  // Potenziamento di tutta la sede con un click (fino al livello scelto)
  function baseUpgradeCost(list: Vehicle[], to: number) {
    let cost = 0, n = 0;
    for (const v of list) for (let l = v.speed_level ?? 0; l < to; l++) { cost += SPEED_COST[l]; n++; }
    return { cost, n };
  }
  async function upgradeBase(baseId: string, name: string, list: Vehicle[], to: number) {
    const { cost, n } = baseUpgradeCost(list, to);
    if (!n) return;
    if (!(await gameConfirm(`Potenziare i mezzi di ${name}?\n\n${to === 3 ? "Tutti al livello massimo" : `Tutti almeno al livello ${to}`}: ${n} potenziamenti per ${cost.toLocaleString("it-IT")} €.\nOgni livello: +12% di velocità in strada e −12% di tempo sul posto.`))) return;
    setMsg(null); setBusy(true);
    const { data, error } = await supabase.rpc("upgrade_base_speed", { p_base: baseId, p_to: to });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: garageError(error.message) }); return; }
    const r = data as { upgrades: number; cost: number; skipped: number };
    setMsg({ ok: true, text: `⚡ ${name}: ${r.upgrades} potenziamenti per ${euro(r.cost)}.${r.skipped ? ` Soldi finiti: ne mancano ${r.skipped}.` : ""}` });
    load();
  }

  // capienza della cisterna: 1.000 L per ogni sede MIA (come sul server; le sedi del gemello non contano)
  function fuelCap() {
    return 1000 * Math.max(1, bases.filter((b) => !b.org_id || b.org_id === org?.id).length);
  }

  // Benzinaio: compra gasolio per la cisterna dell'associazione
  async function buyFuel() {
    const qty = Math.min(Math.floor(liters || 0), Math.floor(fuelCap() - fuelStock));
    if (qty < 1) return;
    setMsg(null);
    const { data, error } = await supabase.rpc("buy_fuel", { p_liters: qty });
    if (error) { setMsg({ ok: false, text: garageError(error.message) }); return; }
    const r = data as { liters: number; cost: number };
    setMsg({ ok: true, text: `⛽ Comprati ${litri(r.liters)} di gasolio per ${euro(r.cost)}.` });
    load();
  }

  // Pieno dalla cisterna: a un mezzo o a tutti
  async function refuel(v: Vehicle | null) {
    setMsg(null);
    const { data, error } = await supabase.rpc("refuel", { p_vehicle: v?.id ?? null });
    if (error) { setMsg({ ok: false, text: garageError(error.message) }); return; }
    setMsg({ ok: true, text: `⛽ ${v ? v.call_sign : "Mezzi"}: messi ${litri(Number(data))} nel serbatoio.` });
    load();
  }

  // Mette il mezzo all'asta nella sezione "Ambulanze usate"
  async function sell(v: Vehicle) {
    setMsg(null);
    if (v.status !== "disponibile") {
      setMsg({ ok: false, text: `${v.call_sign} è ${v.status === "in_servizio" ? "in servizio" : "in officina"}: lo puoi mettere all'asta appena torna libero in sede.` });
      return;
    }
    const { data: mv } = await supabase.rpc("vehicle_market_value", { p_vehicle: v.id });
    const market = Number(mv ?? 0);
    const txt = window.prompt(
      `Vendi ${v.call_sign} all'asta.\nValore di mercato: ${euro(market)}.\n` +
      `Se in 30 minuti nessuno fa offerte, la ritira il concessionario a ${euro(Math.round(market * 0.6))} (60%).\n\nPrezzo di partenza (€):`,
      String(Math.round(market * 0.8)));
    if (txt === null) return;
    const price = parseInt(txt.replace(/[^0-9]/g, ""), 10);
    if (!price || price < 1) { setMsg({ ok: false, text: "Prezzo non valido." }); return; }
    const { error } = await supabase.rpc("create_auction", { p_vehicle: v.id, p_start_price: price, p_minutes: 30 });
    if (error) { setMsg({ ok: false, text: error.message.includes("VEHICLE_BUSY") ? "Il mezzo deve essere libero in sede (non in servizio, in officina o in prestito)." : garageError(error.message) }); return; }
    setMsg({ ok: true, text: `🏷️ ${v.call_sign} è all'asta per 30 minuti in "Ambulanze usate".` });
    load();
  }

  async function setUse(v: Vehicle, use: string) {
    setMsg(null); setBusy(true);
    const { error } = await supabase.rpc("set_vehicle_use", { p_vehicle: v.id, p_use: use });
    setBusy(false);
    if (error) {
      const m = error.message;
      setMsg({ ok: false, text: m.includes("KM_LIMIT") ? "Ha superato il limite di km: può fare solo ordinari." : m.includes("USE_FIXED") ? "Questo mezzo ha un uso fisso." : garageError(m) });
      return;
    }
    setMsg({ ok: true, text: use === "ordinari" ? `🚗 ${v.call_sign}: ora fa solo ordinari (dialisi e dimissioni).`
                      : use === "trasferimenti" ? `⇄ ${v.call_sign}: ora fa solo trasferimenti.`
                      : use === "entrambi" ? `🔁 ${v.call_sign}: ora fa sia emergenze sia ordinari.`
                      : `🚨 ${v.call_sign}: ora fa le emergenze.` });
    load();
  }

  async function maintainAll() {
    setMsg(null);
    const q = await supabase.rpc("maintenance_all_quote");
    const r0 = ((q.data as { vehicles: number; cost: number }[]) ?? [])[0];
    if (!r0 || !r0.vehicles) { setMsg({ ok: true, text: "Nessun mezzo fermo in sede da riparare." }); return; }
    if (!(await gameConfirm(`Mandare in officina ${r0.vehicles} mezzi fermi in sede per ${euro(Number(r0.cost))}?`))) return;
    const { data, error } = await supabase.rpc("maintenance_all");
    if (error) { setMsg({ ok: false, text: garageError(error.message) }); return; }
    const r = ((data as { vehicles: number; cost: number }[]) ?? [])[0];
    setMsg({ ok: true, text: r && r.vehicles ? `🔧 ${r.vehicles} mezzi in officina per ${euro(Number(r.cost))}.` : "Soldi insufficienti per la manutenzione." });
    load();
  }

  async function service(v: Vehicle) {
    setMsg(null);
    if (!(await gameConfirm(`Revisione di ${v.call_sign} · ${euro(serviceCost(v))}\n\nResta in officina 15 minuti, poi riparte con altri ${kmFmt(SERVICE_KM)} di strada e l'usura a zero.`))) return;
    setBusy(true);
    const { error } = await supabase.rpc("service_vehicle", { p_vehicle: v.id });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: garageError(error.message) }); return; }
    setMsg({ ok: true, text: `🔧 ${v.call_sign} è in revisione: pronta tra 15 minuti.` });
    load();
  }

  async function serviceAll() {
    setMsg(null);
    const due = vehicles.filter((v) => !isBoat(v) && v.status === "disponibile" && kmServ(v) >= SERVICE_KM - SERVICE_WARN);
    if (!due.length) { setMsg({ ok: true, text: "Nessun mezzo fermo ha la revisione scaduta o vicina." }); return; }
    const tot = due.reduce((t, v) => t + serviceCost(v), 0);
    if (!(await gameConfirm(`Revisione a ${due.length} mezzi · circa ${euro(tot)}\n\nSolo quelli fermi in sede con la revisione scaduta o a meno di ${kmFmt(SERVICE_WARN)}.`))) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("service_all");
    setBusy(false);
    if (error) { setMsg({ ok: false, text: garageError(error.message) }); return; }
    const r = data as { count: number; cost: number };
    setMsg({ ok: true, text: `🔧 ${r.count} mezzi in revisione · ${euro(r.cost)}` });
    load();
  }

  async function maintain(v: Vehicle) {
    setMsg(null);
    const { error } = await supabase.rpc("start_maintenance", { p_vehicle_id: v.id });
    if (error) { setMsg({ ok: false, text: garageError(error.message) }); return; }
    setMsg({ ok: true, text: `${v.call_sign} è in officina.` });
    load();
  }

  if (!org) return <main style={shell} />;

  return (
    <main style={shell}>
      <TutorialCoach page="garage" />
      {/* Testata */}
      <PageHeader icon="🚑" title="Garage" tone="orange" funds={org.funds}
        sub={`${vehicles.filter((v) => v.status !== "fuori_servizio").length} mezzi · 🟢 ${vehicles.filter((v) => v.status === "disponibile" && !v.issue_open).length} pronti · 🚨 ${vehicles.filter((v) => v.status === "in_servizio").length} in servizio · 🔧 ${vehicles.filter((v) => v.status === "manutenzione").length} in officina`}
        tabs={[{ key: "mezzi", label: "🚑 I miei mezzi", badge: vehicles.length || null }, { key: "compra", label: "🛒 Compra" }, { key: "benzina", label: "⛽ Benzinaio" }]}
        tab={shop ? "compra" : gtab}
        onTab={(k) => { if (k === "compra") { if (!shop) openShop(); } else { setShop(false); setGtab(k as "mezzi" | "benzina"); } }}
        links={[{ href: "/officina", label: "🔧 Officina", badge: vehicles.filter((v) => v.issue_open).length || null, hot: vehicles.some((v) => v.issue_open) },
                { href: "/sedi", label: "🏠 Sedi" }, { href: "/negozio", label: "🛒 Presidi" }, { href: "/usate", label: "🏷️ Usato e aste" }]} />
      <style>{`@media (max-width: 640px) { .gar-links { width: 100%; } .gar-links > button { flex: 1; } }
        .gar-step { scroll-margin-top: 12px; }
        .gar-step-on { outline: 3px solid #F97316; outline-offset: 4px; border-radius: 8px; animation: gar-pulse 1.6s infinite; }
        @keyframes gar-pulse { 0%,100% { outline-color: #F97316 } 50% { outline-color: #FDBA74 } }`}</style>

      <div style={wrap}>
        {movePick && (() => {
          const v = movePick;
          const t = moveQ.trim().toLowerCase();
          const list = bases.filter((b) => !t || b.name.toLowerCase().includes(t));
          return (
            <div onClick={(e) => { if (e.target === e.currentTarget) setMovePick(null); }}
                 style={{ position: "fixed", inset: 0, zIndex: 2500, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
              <div style={{ background: "#fff", width: "min(520px, 100%)", maxHeight: "80vh", borderRadius: "20px 20px 0 0", padding: 14, display: "flex", flexDirection: "column", gap: 8,
                            paddingBottom: "calc(14px + env(safe-area-inset-bottom))" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <b style={{ flex: 1, fontSize: 16, color: "#13294B" }}>🏠 Sposta {v.call_sign} in…</b>
                  <button onClick={() => setMovePick(null)} style={{ border: "none", background: "#F1F5F9", borderRadius: 10, padding: "6px 10px", cursor: "pointer", fontWeight: 800 }}>✕</button>
                </div>
                <input autoFocus value={moveQ} onChange={(e) => setMoveQ(e.target.value)} placeholder="🔎 Cerca una sede…"
                       style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 12, border: "1px solid #CBD5E1", fontSize: 16 }} />
                {moveErr && <div style={{ background: "#FEE2E2", color: "#991B1B", borderRadius: 10, padding: "8px 10px", fontSize: 13.5, fontWeight: 700 }}>⚠️ {moveErr}</div>}
                <div style={{ overflowY: "auto", display: "grid", gap: 6 }}>
                  {list.length === 0 && <div style={{ color: "#64748B", padding: 8 }}>Nessuna sede con questo nome.</div>}
                  {list.map((b) => {
                    const here = b.id === v.base_id;
                    const used = vehicles.filter((x) => x.base_id === b.id && !byId.model[x.model_id]?.boat).length;
                    const free = Math.max(0, (b.vehicle_capacity ?? 0) - used);
                    return (
                      <button key={b.id} disabled={here || busy}
                              onClick={async () => { setBusy(true); const e = await move(v, b.id); setBusy(false); if (e) setMoveErr(e); else setMovePick(null); }}
                              style={{ display: "flex", alignItems: "center", gap: 10, textAlign: "left", padding: "10px 12px", borderRadius: 12, cursor: here ? "default" : "pointer",
                                       border: here ? "2px solid #16A34A" : "1px solid #E2E8F0", background: here ? "#F0FDF4" : "#fff", color: "#13294B", font: "inherit" }}>
                        <span style={{ flex: 1, minWidth: 0, fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.is_headquarters ? "⭐" : "🏠"} {b.name}</span>
                        <span style={{ fontSize: 12.5, fontWeight: 700, color: here ? "#16A34A" : free ? "#64748B" : "#DC2626", whiteSpace: "nowrap" }}>
                          {here ? "è qui" : byId.model[v.model_id]?.boat ? "" : free ? `${free} posti liberi` : "piena"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}
        {msg && (
          <div style={{ ...box, marginBottom: 12, background: msg.ok ? "#effaf1" : "#fff1f1",
                        color: msg.ok ? "#166534" : "#a00" }}>{msg.text}</div>
        )}

        {!shop && gtab === "mezzi" && (
          <div className="fs-gar-actions">
            <button onClick={openShop} data-tut="buy-vehicle" className="fs-ga main">
              <AppIcon name="ambulance" size={40} />
              <span><b>{firstVehicle ? "Compra la tua prima ambulanza" : "Compra un mezzo"}</b><small>Ambulanze, automediche, moto, barche, AIB…</small></span>
            </button>
            {!firstVehicle && (
              <button onClick={maintainAll} className="fs-ga">
                <AppIcon name="wrench" size={40} />
                <span><b>Manutenzione</b><small>a tutti i mezzi fermi in sede</small></span>
              </button>
            )}
            {!firstVehicle && (
              <button onClick={serviceAll} disabled={busy} className="fs-ga">
                <AppIcon name="gear" size={40} />
                <span><b>Revisioni</b><small>a tutti quelli in scadenza</small></span>
              </button>
            )}
            {!firstVehicle && (
              <button onClick={() => setGtab("benzina")} className="fs-ga">
                <AppIcon name="fuel" size={40} />
                <span><b>Benzinaio</b><small>gasolio e pieno a tutti</small></span>
              </button>
            )}
          </div>
        )}

        {/* Acquisto: negozio guidato, un passo alla volta */}
        {shop && (() => {
          const typeModels = (k: Power) => models.filter((m) =>
            k === "maxi" ? !!m.maxi : m.maxi ? false : k === "barca" ? !!m.boat : m.boat ? false : k === "aib" ? !!m.aib : m.aib ? false :
            k === "ordinaria" ? !!m.ordinaria : m.ordinaria ? false : k === "moto" ? !!m.moto :
            k === "automedica" ? !!m.automedica && !m.moto : !m.automedica && (k === "elettrica") === !!m.electric);
          const T = TYPES.find((t) => t.k === power)!;
          const list = typeModels(power);
          const best = [...list].sort((x, y) => (y.speed_factor * 50 + y.base_reliability + y.base_durability) / y.base_cost
                                               - (x.speed_factor * 50 + x.base_reliability + x.base_durability) / x.base_cost)[0];
          const kitCost = (pick: Record<string, string>) => equip.filter((e) => Object.values(pick).includes(e.code)
            && !(e.slot === "barella" && isAm)).reduce((t, e) => t + priceOf(e), 0);
          const activeKit = KITS.find((k) => Object.keys(k.pick).length === Object.values(picked).filter(Boolean).length
            && Object.entries(k.pick).every(([sl, c]) => picked[sl] === c));
          const steps = noKit ? [1, 2, 3, 5] : [1, 2, 3, 4, 5];
          const names: Record<number, string> = { 1: "Tipo", 2: "Modello", 3: "Allestitore", 4: "Presidi", 5: "Conferma" };
          const canNext = wiz === 1 ? true : wiz === 2 ? !!model : wiz === 3 ? !!builder : wiz === 4 ? ready : false;
          const go = (dir: 1 | -1) => { const i = steps.indexOf(wiz); const n = steps[Math.max(0, Math.min(steps.length - 1, i + dir))];
            if (n === 3 && !builderId && builders.length) setBuilderId([...builders].sort((x, y) => x.cost - y.cost)[0].id);
            setWiz(n); window.scrollTo({ top: 0, behavior: "smooth" }); };
          const tile = (on: boolean): CSSProperties => ({ ...box, textAlign: "left", cursor: "pointer", border: on ? "3px solid #F97316" : "1px solid #e5e5e0", position: "relative" });
          return (
          <div style={{ ...box, marginBottom: 16, padding: 0, overflow: "hidden" }}>
            {/* testata con i passi */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 14px", borderBottom: "1px solid #eee" }}>
              <div style={{ fontWeight: 800, fontSize: 17, flex: 1 }}>🛒 Nuovo mezzo</div>
              <button onClick={() => setShop(false)} style={{ ...btn, background: "#eee", color: "#111", padding: "6px 12px" }}>✕</button>
            </div>
            <div style={{ display: "flex", gap: 4, padding: "10px 14px", overflowX: "auto" }}>
              {steps.map((n, i) => {
                const done = steps.indexOf(wiz) > i, cur = wiz === n;
                return (
                  <button key={n} disabled={!done} onClick={() => setWiz(n)}
                          style={{ flex: "1 0 auto", border: "none", borderRadius: 999, padding: "6px 10px", fontSize: 12.5, fontWeight: 700,
                                   cursor: done ? "pointer" : "default", whiteSpace: "nowrap",
                                   background: cur ? "#F97316" : done ? "#FFEDD5" : "#f1f1f1", color: cur ? "#fff" : done ? "#9A3412" : "#999" }}>
                    {done ? "✓" : i + 1} {names[n]}
                  </button>
                );
              })}
            </div>

            <div style={{ padding: "4px 14px 14px" }}>
            {wiz === 1 && (<>
              {firstVehicle && <div style={{ fontSize: 14, color: "#9A3412", background: "#FFF7ED", borderRadius: 10, padding: 10, marginBottom: 10 }}>
                👋 Prima volta? Scegli <strong>🚑 Ambulanza</strong>: è quella che fa le emergenze. I presidi base del primo mezzo sono gratis.</div>}
              <div style={{ fontWeight: 700, margin: "4px 0 8px" }}>Che mezzo ti serve?</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
                {TYPES.map((t) => {
                  const ms = typeModels(t.k); if (!ms.length) return null;
                  const from = Math.min(...ms.map((m) => m.base_cost));
                  return (
                    <button key={t.k} onClick={() => { setPower(t.k); if (power !== t.k) setModelId(null); setWiz(2); }}
                            style={{ ...tile(power === t.k && !!modelId), padding: 12 }}>
                      <div style={{ fontSize: 30 }}>{t.icon}</div>
                      <div style={{ fontWeight: 800, color: t.color }}>{t.label}</div>
                      <div style={{ fontSize: 12.5, color: "#555", minHeight: 32 }}>{t.what}</div>
                      <div style={{ fontSize: 12, color: "#888", marginTop: 4 }}>da {euro(from)} · {ms.length} {ms.length === 1 ? "modello" : "modelli"}</div>
                    </button>
                  );
                })}
              </div>
            </>)}

            {wiz === 2 && (<>
              <div style={{ fontSize: 13, background: "#f6f6f4", borderRadius: 10, padding: 10, marginBottom: 10 }}>
                <strong>{T.icon} {T.label}:</strong> {T.info}
              </div>
              <div style={grid}>
                {list.map((m) => (
                  <button key={m.id} onClick={() => { setModelId(m.id); go(1); }} style={tile(modelId === m.id)}>
                    {best?.id === m.id && list.length > 1 && <span style={{ position: "absolute", top: 8, right: 8, fontSize: 11, fontWeight: 800,
                      background: "#16A34A", color: "#fff", borderRadius: 999, padding: "2px 8px" }}>★ Consigliato</span>}
                    <div style={{ textAlign: "center" }}><ModelImage name={m.name} url={livery(m.image_url, org.type)} stripe={stripe} /></div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 6 }}>
                      <span style={{ fontWeight: 800 }}>{m.name}</span><span style={{ fontWeight: 800 }}>{euro(m.base_cost)}</span>
                    </div>
                    {m.ability_label && <div style={{ fontSize: 12, fontWeight: 700, color: "#1E40AF", margin: "4px 0" }}>{m.ability_label}</div>}
                    {m.vmax_kmh
                      ? <>
                          <Bar label="🛣️ Velocità massima" value={((m.vmax_kmh - 90) / 130) * 100} text={`${m.vmax_kmh} km/h`} color="#3B82F6" />
                          <Bar label="🌀 Agilità in città e curve" value={((Number(m.agility ?? 1) - 0.7) / 0.85) * 100}
                               text={Number(m.agility ?? 1) >= 1.3 ? "altissima" : Number(m.agility ?? 1) >= 1.08 ? "alta" : Number(m.agility ?? 1) >= 0.95 ? "media" : "bassa"} color="#0EA5E9" />
                        </>
                      : <Bar label="Velocità" value={m.speed_factor * 80} color="#3B82F6" />}
                    <Bar label="Affidabilità" value={m.base_reliability} color="#16A34A" />
                    <Bar label="Durata" value={m.base_durability} color="#9333EA" />
                    {m.electric && <Bar label={`Autonomia ${m.range_km ?? 0} km`} value={Math.min(100, ((m.range_km ?? 0) / 150) * 100)} color="#16A34A" />}
                  </button>
                ))}
              </div>
            </>)}

            {wiz === 3 && (<>
              <div style={{ fontSize: 13, color: "#555", marginBottom: 8 }}>L&apos;allestitore trasforma il mezzo: dà affidabilità, durata e a volte un bonus sui premi. Ho già scelto il più economico.</div>
              <div style={{ display: "grid", gap: 8 }}>
                {[...builders].sort((x, y) => x.cost - y.cost).map((b) => (
                  <button key={b.id} onClick={() => { setBuilderId(b.id); go(1); }}
                          style={{ ...tile(builderId === b.id), display: "flex", gap: 10, alignItems: "center", padding: 12 }}>
                    <BuilderLogo name={b.name} url={b.logo_url} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 800 }}>{b.name} <Pill cert={b.certification} /></div>
                      <div style={{ fontSize: 12.5, color: "#555" }}>Affidabilità +{b.reliability} · Durata +{b.durability}
                        {b.bonus?.reward_mult ? <strong style={{ color: "#15803D" }}> · Premi +{Math.round(b.bonus.reward_mult * 100)}%</strong> : ""}</div>
                    </div>
                    <div style={{ fontWeight: 800, whiteSpace: "nowrap" }}>{euro(b.cost)}</div>
                  </button>
                ))}
              </div>
            </>)}

            {wiz === 4 && !noKit && (<>
              {firstVehicle && <div style={{ background: "#effaf1", color: "#166534", borderRadius: 10, padding: 10, fontSize: 13, marginBottom: 10 }}>
                🎁 Primo mezzo: DAE, barella standard, borsoni, tavola spinale e collari sono gratis.</div>}
              <div style={{ fontWeight: 700, margin: "4px 0 8px" }}>Scegli un kit di presidi</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 8, marginBottom: 10 }}>
                {KITS.map((k) => (
                  <button key={k.k} onClick={() => { setPicked(isAm ? Object.fromEntries(Object.entries(k.pick).filter(([sl]) => sl !== "barella")) : k.pick); setCustomKit(false); }}
                          style={{ ...tile(!customKit && activeKit?.k === k.k), padding: 12 }}>
                    <div style={{ fontWeight: 800 }}>{k.label}</div>
                    <div style={{ fontSize: 12.5, color: "#555", minHeight: 32 }}>{k.what}</div>
                    <div style={{ fontWeight: 800, marginTop: 4 }}>{kitCost(k.pick) === 0 ? "Gratis" : euro(kitCost(k.pick))}</div>
                  </button>
                ))}
                <button onClick={() => setCustomKit(true)} style={{ ...tile(customKit || !activeKit), padding: 12 }}>
                  <div style={{ fontWeight: 800 }}>✏️ Personalizza</div>
                  <div style={{ fontSize: 12.5, color: "#555" }}>Scegli tu pezzo per pezzo</div>
                </button>
              </div>
              {(customKit || !activeKit) && GROUPS.filter((g) => !(isAm && g.key === "barella")).map(({ key, title, required, multi }) => {
                const opts = equip.filter((e) => (multi ? e.category === key : e.slot === key));
                if (!opts.length) return null;
                const chip = (e: Equip, on: boolean, onClick: () => void) => (
                  <button key={e.code} onClick={onClick} title={e.description ?? undefined}
                          style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", borderRadius: 10, cursor: "pointer", font: "inherit",
                                   border: on ? "2px solid #F97316" : "1px solid #ddd", background: on ? "#FFF7ED" : "#fff", textAlign: "left" }}>
                    {e.code !== "__none__" && <EquipmentIcon code={e.code} url={e.image_url} size={28} />}
                    <span style={{ fontSize: 13 }}><strong>{e.name}</strong><br /><span style={{ color: priceOf(e) === 0 ? "#166534" : "#555" }}>{priceOf(e) === 0 ? "Incluso" : euro(e.cost)}</span></span>
                  </button>
                );
                return (
                  <div key={key} style={{ marginBottom: 10 }}>
                    <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>{title} {required ? <span style={{ color: "#DC2626" }}>*</span> : <span style={{ color: "#888", fontWeight: 400 }}>{multi ? "(quelli che vuoi)" : "(facoltativo)"}</span>}</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {!required && !multi && chip({ code: "__none__", name: "Nessuno", cost: 0, starter: false } as Equip, !picked[key], () => setPicked((p) => ({ ...p, [key]: undefined })))}
                      {opts.map((e) => multi
                        ? chip(e, !!picked[e.slot], () => setPicked((p) => ({ ...p, [e.slot]: p[e.slot] ? undefined : e.code })))
                        : chip(e, picked[key] === e.code, () => setPicked((p) => ({ ...p, [key]: e.code }))))}
                    </div>
                  </div>
                );
              })}
              <div style={{ fontSize: 13, background: "#f6f6f4", borderRadius: 10, padding: 10 }}>
                <strong>Potrà fare:</strong> Trasporti{caps.filter((c) => CAN[c]).map((c) => ` · ${CAN[c]}`).join("")}
                {!caps.includes("ecg") && caps.includes("emergenza") && <div style={{ color: "#a16207", marginTop: 4 }}>Senza cardiomonitor niente servizi ECG.</div>}
              </div>
            </>)}

            {wiz === 5 && (<>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginBottom: 12, minWidth: 0 }}>
                {model && <ModelImage name={model.name} url={livery(model.image_url, org.type)} stripe={stripe} />}
                <div style={{ fontSize: 14, lineHeight: 1.6, minWidth: 0, flex: "1 1 180px" }}>
                  <div><strong>{T.icon} {model?.name}</strong> · {euro(model?.base_cost ?? 0)}</div>
                  <div>🔧 {builder?.name} · {euro(builder?.cost ?? 0)}</div>
                  {!noKit && <div>🧰 Presidi {activeKit && !customKit ? `«${activeKit.label}»` : "personalizzati"} · {euro(total - (model?.base_cost ?? 0) - (builder?.cost ?? 0))}</div>}
                </div>
              </div>
              <div style={{ display: "grid", gap: 8 }}>
                <label style={{ fontSize: 13, fontWeight: 600 }}>Sigla
                  <input value={callSign} onChange={(e) => setCallSign(e.target.value)} maxLength={20} placeholder="Sigla (es. Alfa 1)"
                         style={{ display: "block", width: "100%", boxSizing: "border-box", padding: 10, borderRadius: 10, border: "1px solid #ccc", fontSize: 15, marginTop: 4 }} />
                </label>
                <div style={{ fontSize: 13, fontWeight: 600 }}>Quanti e in quali sedi
                  <div style={{ fontSize: 12, color: "#666", fontWeight: 400 }}>Puoi comprarne più di uno e dividerli tra le tue sedi. Tocca il numero per scriverlo.</div>
                </div>
                {(() => {
                  const chosen = bases.filter((b) => (split[b.id] ?? 0) > 0);
                  return chosen.length ? (
                    <div style={{ fontSize: 13, background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 10, padding: "8px 10px", color: "#166534" }}>
                      ✅ Andranno: {chosen.map((b) => `${split[b.id]} a ${b.name}`).join(" · ")}
                    </div>
                  ) : <div style={{ fontSize: 13, background: "#FEF3C7", borderRadius: 10, padding: "8px 10px", color: "#92400E" }}>👇 Tocca una sede per sceglierla (poi + per aggiungerne altri)</div>;
                })()}
                {bases.filter((b) => !b.org_id || b.org_id === org.id).length > 4 && (
                  <input value={baseQ} onChange={(e) => setBaseQ(e.target.value)} placeholder="🔎 Cerca una sede…"
                         style={{ width: "100%", boxSizing: "border-box", padding: "9px 12px", borderRadius: 10, border: "1px solid #ccc", fontSize: 15 }} />
                )}
                <div style={{ display: "grid", gap: 6, maxHeight: 340, overflowY: "auto" }}>
                  {bases.filter((b) => (!b.org_id || b.org_id === org.id) && ((split[b.id] ?? 0) > 0 || !baseQ.trim() || b.name.toLowerCase().includes(baseQ.trim().toLowerCase()))).map((b) => {
                    const n = split[b.id] ?? 0;
                    const used = vehicles.filter((v) => v.base_id === b.id && !byId.model[v.model_id]?.boat).length;
                    const free = Math.max(0, (b.vehicle_capacity ?? 0) - used);
                    const set = (x: number) => setSplit((sp) => ({ ...sp, [b.id]: Math.max(0, Math.min(999, Math.floor(x) || 0)) }));
                    return (
                      <div key={b.id} onClick={() => { if (!n) set(1); }} style={{ cursor: n ? "default" : "pointer", display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", alignItems: "center", gap: 8, padding: "8px 8px 8px 10px", borderRadius: 12, boxSizing: "border-box", width: "100%",
                                               border: n ? "2px solid #16A34A" : "1px solid #E2E8F0", background: n ? "#F0FDF4" : "#fff" }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.is_headquarters ? "⭐" : "🏠"} {b.name}</div>
                          <div style={{ fontSize: 12, color: n > free && !(model?.boat) ? "#DC2626" : "#64748B" }}>
                            {model?.boat ? "le barche non occupano posti" : `posti liberi: ${free}${n > free ? " · non bastano!" : ""}`}</div>
                        </div>
                        <div className="fs-stepper"><button className="fs-step-btn" onClick={(e) => { e.stopPropagation(); set(n - 1); }} disabled={!n} style={{ background: "#E2E8F0", color: "#111", opacity: n ? 1 : .4 }}>−</button>
                        <input type="number" inputMode="numeric" min={0} value={n || ""} placeholder="0" onClick={(e) => e.stopPropagation()}
                               onChange={(e) => set(Number(e.target.value))}
                               style={{ width: 46, textAlign: "center", fontSize: 17, fontWeight: 900, padding: "6px 2px", borderRadius: 9, border: "1px solid #CBD5E1", boxSizing: "border-box" }} />
                        <button onClick={(e) => { e.stopPropagation(); set(n + 1); }}
                                className="fs-step-btn" style={{ background: "#16A34A", color: "#fff" }}>+</button></div>
                      </div>
                    );
                  })}
                </div>
                {qty > 1 && <div style={{ fontSize: 12, color: "#666" }}>Sigle: {signs(callSign, qty).join(", ")}</div>}
              </div>
            </>)}
            </div>

            {/* barra fissa: totale e avanti/indietro */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderTop: "1px solid #eee",
                          position: "sticky", bottom: 0, background: "#fff", paddingBottom: "calc(10px + env(safe-area-inset-bottom))", zIndex: 5,
                          boxShadow: "0 -6px 12px rgba(0,0,0,.06)" }}>
              {wiz > 1 && <button onClick={() => go(-1)} style={{ ...btn, background: "#eee", color: "#111" }}>‹ Indietro</button>}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, color: "#666" }}>Totale{qty > 1 && ` (${qty} × ${euro(total)})`}</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: total * qty > org.funds ? "#DC2626" : "#111" }}>{euro(total * qty)}</div>
              </div>
              {wiz < 5 ? (
                <button onClick={() => go(1)} disabled={!canNext} style={{ ...btn, background: "#F97316", opacity: canNext ? 1 : 0.4 }}>
                  {wiz === 1 ? "Avanti ›" : !canNext ? (wiz === 2 ? "Scegli un modello" : wiz === 3 ? "Scegli l'allestitore" : "Scegli monitor e barella") : "Avanti ›"}
                </button>
              ) : (
                <button onClick={buy} disabled={!ready || busy || total * qty > org.funds || !Object.values(split).some((x) => x > 0)}
                        style={{ ...btn, background: "#16A34A", opacity: !ready || busy || total * qty > org.funds || !Object.values(split).some((x) => x > 0) ? 0.4 : 1 }}>
                  {busy ? `Acquisto… ${buyProg ?? ""}` : total * qty > org.funds ? "Fondi insufficienti" : qty > 1 ? `✅ Compra ${qty}` : "✅ Compra"}
                </button>
              )}
            </div>
          </div>
          );
        })()}

        {/* Benzinaio */}
        {!shop && gtab === "benzina" && (() => {
          const cap = fuelCap();
          const price = fuelPrice?.price_eur ?? 0;
          const room = Math.max(0, Math.floor(cap - fuelStock));
          const qtyL = Math.min(Math.max(0, Math.floor(liters || 0)), room);
          const cost = Math.ceil(qtyL * price);
          const needFull = vehicles.filter((v) => !byId.model[v.model_id]?.electric).reduce((t, v) => t + Math.max(0, (byId.model[v.model_id]?.tank_liters ?? 80) - v.fuel_liters), 0);
          return (
            <div style={{ ...box, marginBottom: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
                <h2 style={{ margin: 0 }}>⛽ Benzinaio</h2>
                <span style={{ fontSize: 14 }}>Gasolio self: <strong>{price.toLocaleString("it-IT", { minimumFractionDigits: 3 })} €/L</strong></span>
              </div>
              {fuelPrice?.source && <div style={{ fontSize: 12, color: "#888" }}>Prezzo reale · {fuelPrice.source}</div>}
              <Bar label={`Cisterna: ${litri(fuelStock)} su ${litri(cap)}`} value={(fuelStock / cap) * 100} color="#0EA5E9" />
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
                {[50, 100, 250, 500].map((n) => (
                  <button key={n} onClick={() => setLiters(n)}
                          style={{ ...btn, padding: "6px 10px", fontSize: 13, background: liters === n ? "#0EA5E9" : "#eee", color: liters === n ? "#fff" : "#111" }}>
                    {n} L
                  </button>
                ))}
                <input type="number" min={1} max={room} value={liters} onChange={(e) => setLiters(Number(e.target.value))}
                       style={{ width: 90, padding: "7px 8px", borderRadius: 8, border: "1px solid #ccc", fontSize: 14 }} />
                <span style={{ fontSize: 14 }}>litri</span>
                <button onClick={buyFuel} disabled={qtyL < 1 || cost > org.funds}
                        style={{ ...btn, background: "#0EA5E9", opacity: qtyL < 1 || cost > org.funds ? 0.4 : 1 }}>
                  Compra {litri(qtyL)} · {euro(cost)}
                </button>
              </div>
              {liters > room && <div style={{ fontSize: 12, color: "#a00", marginTop: 4 }}>La cisterna ha posto solo per {litri(room)}.</div>}
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
                <button onClick={() => refuel(null)} disabled={fuelStock <= 0 || needFull <= 0}
                        style={{ ...btn, opacity: fuelStock <= 0 || needFull <= 0 ? 0.4 : 1 }}>
                  Pieno a tutti i mezzi
                </button>
                <span style={{ fontSize: 13, color: "#666" }}>
                  {needFull > 0 ? `Servono ${litri(needFull)} per riempire tutti i serbatoi.` : "Tutti i serbatoi sono pieni."}
                </span>
              </div>
              <div style={{ fontSize: 12, color: "#888", marginTop: 6 }}>
                Ogni servizio consuma gasolio in base ai km. Sotto {RISERVA} litri il mezzo resta in sede. In modalità automatica il pieno si fa da solo dalla cisterna.
              </div>
            </div>
          );
        })()}

        {/* I miei mezzi */}
        {!shop && gtab === "mezzi" && <>
        {vehicles.length > 0 && (
          <div className="fs-gtool">
            <div className="fs-gsearch">
              <span>🔎</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca un mezzo per nome, modello o sede…" />
              {q && <button onClick={() => setQ("")} aria-label="Cancella">✕</button>}
            </div>
            <div className="fs-gopts">
              <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as "nessuno" | "sede" | "tipo")} aria-label="Raggruppa">
                <option value="nessuno">📋 Tutti insieme</option><option value="sede">🏠 Per sede</option><option value="tipo">🚑 Per tipo</option>
              </select>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value as "tipo" | "nome" | "km" | "usura")} aria-label="Ordina">
                <option value="tipo">↕ Tipo</option><option value="nome">↕ Nome</option><option value="km">↕ Km</option><option value="usura">↕ Usura</option>
              </select>
              <span className="fs-gview">
                {(["schede", "elenco"] as const).map((l) => (
                  <button key={l} className={layout === l ? "on" : ""} onClick={() => setLayout(l)} title={l === "schede" ? "Schede" : "Elenco"}>{l === "schede" ? "▦" : "☰"}</button>
                ))}
              </span>
            </div>
            <div className="fs-gchips">
              <button className={kindFilter === "tutti" ? "on" : ""} onClick={() => setKindFilter("tutti")}>Tutti <b>{vehicles.length}</b></button>
              {KINDS.filter((k) => kindCounts[k.k]).map((k) => (
                <button key={k.k} className={kindFilter === k.k ? "on" : ""} onClick={() => setKindFilter(k.k)}>{k.icon} {k.label} <b>{kindCounts[k.k]}</b></button>
              ))}
            </div>
          </div>
        )}
        {vehicles.length === 0 ? (
          <div style={{ ...box, textAlign: "center", color: "#666" }}>
            Il garage è vuoto. Compra il primo mezzo per iniziare a prendere servizi.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {garageGroups.length === 0 && <div style={{ ...box, textAlign: "center", color: "#666" }}>Nessun mezzo di questo tipo.</div>}
            {garageGroups.map(({ key, name, icon, list }) => {
              const open = key === "__tutti__" || !!expanded[key];
              return (
              <div key={key}>
                {key !== "__tutti__" && <button onClick={() => setExpanded((c) => ({ ...c, [key]: !c[key] }))}
                        style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", border: "none", cursor: "pointer",
                                 background: "linear-gradient(135deg,#1D3D6B,#13294B)", color: "#fff", borderRadius: 12, padding: "10px 14px",
                                 boxShadow: "0 2px 8px rgba(0,0,0,.15)" }}>
                  <span style={{ fontSize: 18 }}>{icon}</span>
                  {list.some(needsCare) && <span title="Ci sono mezzi da sistemare (Officina)" style={{ background: "#FACC15", color: "#111", borderRadius: 999, width: 22, height: 22, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 900 }}>!</span>}
                  <span style={{ flex: 1, fontSize: 15, fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</span>
                  {groupBy === "sede" && (
                    <span style={{ fontSize: 12, opacity: 0.9, whiteSpace: "nowrap" }}>
                      {KINDS.map((k) => { const n = list.filter((v) => kindOf(v) === k.k).length; return n ? `${k.icon}${n} ` : ""; }).join("")}
                    </span>
                  )}
                  <span style={{ background: "rgba(255,255,255,.25)", borderRadius: 999, padding: "1px 10px", fontSize: 13, fontWeight: 800 }}>{list.length}</span>
                  <span style={{ opacity: 0.9, fontSize: 12 }}>{open ? "▲" : "▼"}</span>
                </button>}
                {groupBy === "sede" && key !== "__altri__" && (() => {
                  const own = list;
                  const next = Math.min(3, Math.min(...own.map((v) => v.speed_level ?? 0)) + 1);
                  const one = baseUpgradeCost(own, next), max = baseUpgradeCost(own, 3);
                  if (!max.n) return own.length ? <div style={{ fontSize: 12, color: "#15803D", fontWeight: 700, margin: "6px 4px 0" }}>⚡ Tutti i mezzi di questa sede sono al massimo 🏁</div> : null;
                  const b2 = { border: "none", borderRadius: 999, padding: "6px 12px", fontSize: 12.5, fontWeight: 800, cursor: "pointer", color: "#fff", opacity: busy ? 0.5 : 1 } as const;
                  return (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", margin: "8px 4px 0" }}>
                      <span style={{ fontSize: 12.5, fontWeight: 800, color: "#13294B" }}>⚡ Potenzia la sede:</span>
                      {next < 3 && one.n > 0 && (
                        <button disabled={busy} onClick={() => upgradeBase(key, name, own, next)} style={{ ...b2, background: "#F59E0B" }}>
                          Tutti al livello {next} · {one.cost.toLocaleString("it-IT")} €
                        </button>
                      )}
                      <button disabled={busy} onClick={() => upgradeBase(key, name, own, 3)} style={{ ...b2, background: "linear-gradient(135deg,#F59E0B,#EA6A1F)" }}>
                        Tutti al massimo · {max.cost.toLocaleString("it-IT")} €
                      </button>
                    </div>
                  );
                })()}
                {open && layout === "elenco" && (
                  <div style={{ ...box, marginTop: 10, padding: 0, overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                      <thead>
                        <tr style={{ background: "#f4f4f1", textAlign: "left" }}>
                          <th style={{ padding: "8px 10px" }}>Mezzo</th><th style={{ padding: "8px 6px" }}>Tipo</th>
                          <th style={{ padding: "8px 6px" }}>{groupBy === "sede" ? "Modello" : "Sede"}</th><th style={{ padding: "8px 6px" }}>Stato</th>
                          <th style={{ padding: "8px 6px", textAlign: "right" }}>Km emergenza</th><th style={{ padding: "8px 6px", textAlign: "right" }}>Revisione tra</th><th style={{ padding: "8px 10px", textAlign: "right" }}>Usura</th><th style={{ padding: "8px 10px" }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {list.map((v) => {
                          const k = KINDS.find((x) => x.k === kindOf(v))!;
                          const lim = kindOf(v) === "emergenza" || v.km_retired || (v.converted_ordinaria && byId.model[v.model_id] && !byId.model[v.model_id].ordinaria);
                          const km = kmEm(v);
                          return (
                            <tr key={v.id} style={{ borderTop: "1px solid #eee" }}>
                              <td style={{ padding: "7px 10px", fontWeight: 700, whiteSpace: "nowrap" }}>{needsCare(v) && <span style={{ color: v.issue_open ? "#DC2626" : "#CA8A04", fontWeight: 900 }}>! </span>}{v.call_sign}{v.km_retired && " ⛔"}</td>
                              <td style={{ padding: "7px 6px", whiteSpace: "nowrap" }}>{k.icon} {k.label}</td>
                              <td style={{ padding: "7px 6px", whiteSpace: "nowrap" }}>{groupBy === "sede" ? byId.model[v.model_id]?.name : byId.base[v.base_id]?.name}</td>
                              <td style={{ padding: "7px 6px", whiteSpace: "nowrap" }}><StatusPill v={v} /></td>
                              <td style={{ padding: "7px 6px", textAlign: "right", whiteSpace: "nowrap",
                                           color: !lim ? "#999" : km >= KM_LIMIT ? "#DC2626" : km >= KM_LIMIT * 0.8 ? "#B45309" : "#111" }}>
                                {lim ? kmFmt(km) : "—"}
                              </td>
                              <td style={{ padding: "7px 6px", textAlign: "right", whiteSpace: "nowrap",
                                           color: isBoat(v) ? "#999" : kmServ(v) >= SERVICE_KM ? "#DC2626" : kmServ(v) >= SERVICE_KM - SERVICE_WARN ? "#B45309" : "#111" }}>
                                {isBoat(v) ? "—" : kmServ(v) >= SERVICE_KM ? "SCADUTA" : kmFmt(SERVICE_KM - kmServ(v))}
                              </td>
                              <td style={{ padding: "7px 10px", textAlign: "right", color: v.wear >= 80 ? "#DC2626" : v.wear >= 50 ? "#B45309" : "#111" }}>{Math.round(v.wear)}%</td>
                              <td style={{ padding: "5px 10px", whiteSpace: "nowrap" }}>
                                {v.status === "fuori_servizio"
                                  ? <button onClick={() => router.push("/usate")} style={{ ...btn, padding: "4px 10px", fontSize: 12, background: "#B45309" }}>🏷️ Vedi l&apos;asta</button>
                                  : <button onClick={() => sell(v)} style={{ ...btn, padding: "4px 10px", fontSize: 12, background: "#fff", color: "#B45309", border: "1px solid #B45309", opacity: v.status === "disponibile" ? 1 : 0.6 }}>🏷️ Vendi all&apos;asta</button>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {open && layout === "schede" && (
                <div style={{ ...grid, marginTop: 10 }}>
                {list.map((v) => {
              const m = byId.model[v.model_id];
              const b = byId.builder[v.builder_id];
              const cost = Math.round(v.wear * v.value_score * 2);
              return (
                <div key={v.id} className="fs-vcard" style={box}>
                  <div className={`fs-vimg st-${v.status}`} style={{ textAlign: "center" }}><ModelImage name={m?.name ?? ""} url={vehicleImg(v.id, livery(m?.image_url, org.type))} stripe={stripe} height={80} /></div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                    <strong style={{ fontSize: 17 }}>
                      {needsCare(v) && <span title="Da sistemare in Officina" style={{ background: v.issue_open ? "#DC2626" : "#FACC15", color: v.issue_open ? "#fff" : "#111", borderRadius: 999, padding: "0 7px", marginRight: 4, fontWeight: 900 }}>!</span>}
                      {v.call_sign}{" "}
                      <button onClick={() => rename(v)} title="Cambia nome"
                              style={{ border: "none", background: "#f1f1f1", borderRadius: 6, padding: "2px 6px", cursor: "pointer", fontSize: 13 }}>✏️</button>
                    </strong>
                    <Pill cert={v.certification} />
                  </div>
                  <div style={{ fontSize: 13, color: "#666" }}>{m?.name} · {b?.name}
                    {v.converted_ordinaria && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 800, color: "#0E7490", background: "#CFFAFE", borderRadius: 999, padding: "1px 7px" }}>🚗 solo ordinari{v.km_retired ? " (limite km)" : ""}</span>}
                    {v.long_emergency && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 800, color: "#B91C1C", background: "#FEE2E2", borderRadius: 999, padding: "1px 7px" }}>🚨 anche emergenze</span>}
                  </div>
                  <div style={{ fontSize: 13, color: "#666", display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                    🏠 {bases.length > 1 ? (
                      <button onClick={() => { setMovePick(v); setMoveQ(""); setMoveErr(null); }}
                              style={{ fontSize: 13, padding: "4px 10px", borderRadius: 8, border: "1px solid #ccc", background: "#fff", color: "#13294B",
                                       cursor: "pointer", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 700 }}>
                        {byId.base[v.base_id]?.name ?? "Sede"} ▾ <span style={{ fontWeight: 500, color: "#64748B" }}>sposta</span></button>
                    ) : byId.base[v.base_id]?.name}
                  </div>
                  {(() => {
                    const tank = m?.tank_liters ?? 80;
                    const fuelPct = m?.electric ? Math.max(0, Math.min(100, Number(v.battery_pct ?? 100))) : Math.min(100, (v.fuel_liters / tank) * 100);
                    const servPct = m?.boat ? 0 : Math.min(100, (kmServ(v) / SERVICE_KM) * 100);
                    const g = (ico: string, label: string, pct: number, col: string) => (
                      <div className="fs-gauge" title={label}>
                        <span>{ico}</span>
                        <i><b style={{ width: `${Math.max(3, pct)}%`, background: col }} /></i>
                        <em>{Math.round(pct)}%</em>
                      </div>
                    );
                    return (
                      <div className="fs-vsum">
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}><StatusPill v={v} /></div>
                        <div className="fs-gauges">
                          {g(m?.electric ? "🔋" : "⛽", m?.electric ? "Batteria" : "Gasolio", fuelPct, fuelPct < 20 ? "#DC2626" : fuelPct < 50 ? "#EAB308" : "#0EA5E9")}
                          {g("🛠️", "Usura", v.wear, v.wear >= 80 ? "#DC2626" : v.wear >= 50 ? "#EAB308" : "#16A34A")}
                          {!m?.boat && g("📋", "Revisione (km fatti su 15.000)", servPct, servPct >= 100 ? "#DC2626" : servPct >= 85 ? "#EAB308" : "#7C3AED")}
                        </div>
                        {(v.issue_open || (!m?.boat && kmServ(v) >= SERVICE_KM)) && (
                          <button className="fs-valert" onClick={() => router.push("/officina")}>
                            {v.issue_open ? "⚠️ Guasto: fermo" : "📋 Revisione scaduta"} · vai in officina ›
                          </button>
                        )}
                        <button className="fs-vmore" onClick={() => setVOpen((o) => ({ ...o, [v.id]: !o[v.id] }))}>
                          {vOpen[v.id] ? "Chiudi dettagli ▲" : "Dettagli e azioni ▼"}
                        </button>
                      </div>
                    );
                  })()}
                  {vOpen[v.id] && <>
                  {(() => {
                    const lvl = v.speed_level ?? 0;
                    return (
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 13, fontWeight: 700 }}>⚡ Velocità</span>
                        <span style={{ display: "inline-flex", gap: 3 }}>
                          {[0, 1, 2].map((i) => (
                            <span key={i} style={{ width: 18, height: 8, borderRadius: 3, background: i < lvl ? "#F97316" : "#e5e5e0" }} />
                          ))}
                        </span>
                        {lvl < 3 ? (
                          <button onClick={() => upgradeSpeed(v)}
                                  style={{ border: "none", background: "#F97316", color: "#fff", borderRadius: 8, padding: "4px 10px",
                                           fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                            Migliora · {SPEED_COST[lvl].toLocaleString("it-IT")} €
                          </button>
                        ) : <span style={{ fontSize: 12, color: "#15803D", fontWeight: 700 }}>Massimo! 🏁</span>}
                      </div>
                    );
                  })()}
                  {v.equipment?.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, margin: "6px 0" }}>
                      {v.equipment.map((c) => (
                        <span key={c} title={eqName(c)} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11,
                                                                 background: "#f0f0ec", borderRadius: 6, padding: "2px 6px" }}>
                          <EquipmentIcon code={c} url={equip.find((e) => e.code === c)?.image_url} size={18} />{eqName(c)}
                        </span>
                      ))}
                    </div>
                  )}
                  <Bar label="Affidabilità" value={v.reliability} color="#16A34A" />
                  <Bar label="Durata" value={v.durability} color="#9333EA" />
                  <Bar label="Usura" value={v.wear} color={v.wear >= 80 ? "#DC2626" : v.wear >= 50 ? "#EAB308" : "#999"} />
                  {Number(v.body_damage ?? 0) > 0 && (
                    <Bar label="🚗 Danni carrozzeria" value={Number(v.body_damage)} text={`${Math.round(Number(v.body_damage))}%`} color={Number(v.body_damage) >= 30 ? "#DC2626" : "#EAB308"} />
                  )}
                  {v.issue_open && (
                    <button onClick={() => router.push("/officina")}
                            style={{ ...btn, width: "100%", marginTop: 8, background: "#DC2626", fontSize: 13 }}>
                      ⚠️ Guasto: il mezzo è fermo · vai in officina
                    </button>
                  )}
                  {(() => {
                    const conv = !!m && !m.automedica && !m.boat && !m.moto && !m.ordinaria && !m.aib && !m.maxi && !m.transfer_only;
                    const km = kmEm(v);
                    const tot = Number(v.odometer_km ?? 0);
                    const ks = kmServ(v);
                    const due = !m?.boat && ks >= SERVICE_KM;
                    const near = !m?.boat && ks >= SERVICE_KM - SERVICE_WARN;
                    return (
                      <>
                        {conv ? (
                          <Bar label="🛣️ Km in emergenza" value={(km / KM_LIMIT) * 100} text={`${kmFmt(km)} / ${kmFmt(KM_LIMIT)}`}
                               color={km >= KM_LIMIT ? "#DC2626" : km >= KM_LIMIT * 0.8 ? "#EAB308" : "#0EA5E9"} />
                        ) : <div style={{ fontSize: 12, color: "#555", marginTop: 4 }}>🛣️ Contachilometri: {kmFmt(tot)}</div>}
                        {!m?.boat && (
                          <Bar label="🔧 Prossima revisione" value={(ks / SERVICE_KM) * 100}
                               text={due ? "SCADUTA" : `tra ${kmFmt(SERVICE_KM - ks)}`}
                               color={due ? "#DC2626" : near ? "#EAB308" : "#7C3AED"} />
                        )}
                        {v.km_retired && (
                          <div style={{ fontSize: 12, color: "#991B1B", background: "#FEE2E2", borderRadius: 8, padding: "6px 8px", marginTop: 6 }}>
                            ⛔ Superati i {kmFmt(KM_LIMIT)}: non fa più emergenze, solo ordinari.
                          </div>
                        )}
                        {due && (
                          <div style={{ fontSize: 12, color: "#991B1B", background: "#FEE2E2", borderRadius: 8, padding: "6px 8px", marginTop: 6 }}>
                            🔧 Revisione scaduta: il mezzo non può partire finché non la fai.
                          </div>
                        )}
                        {v.status === "disponibile" && near && (
                          <button onClick={() => service(v)} disabled={busy || serviceCost(v) > org.funds}
                                  style={{ ...btn, width: "100%", marginTop: 8, background: due ? "#DC2626" : "#7C3AED", opacity: busy || serviceCost(v) > org.funds ? 0.4 : 1 }}>
                            🔧 Revisione · {euro(serviceCost(v))}
                          </button>
                        )}
                      </>
                    );
                  })()}
                  {m?.electric ? (() => {
                    const pct = Math.max(0, Math.min(100, Number(v.battery_pct ?? 100)));
                    const km = Math.round((pct / 100) * (m.range_km ?? 0));
                    return (
                      <div style={{ fontSize: 12, color: "#555", marginTop: 4 }}>
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <span>{pct < 100 ? "🔌" : "🔋"} Batteria{pct < 100 && v.status !== "in_servizio" ? " · in ricarica" : ""}</span>
                          <span>{Math.round(pct)}% · {km} / {m.range_km ?? 0} km</span>
                        </div>
                        <div style={{ height: 6, background: "#eee", borderRadius: 3 }}>
                          <div style={{ width: `${pct}%`, height: 6, borderRadius: 3,
                                        background: pct < 20 ? "#DC2626" : pct < 50 ? "#EAB308" : "#16A34A" }} />
                        </div>
                        <div style={{ color: "#15803D", marginTop: 3 }}>⚡ Si ricarica in 1 minuto in sede · 0,74 €/kWh</div>
                      </div>
                    );
                  })() : (() => {
                    const tank = m?.tank_liters ?? 80;
                    const pct = (v.fuel_liters / tank) * 100;
                    return (
                      <>
                        <div style={{ fontSize: 12, color: "#555", marginTop: 4 }}>
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>⛽ Gasolio{v.fuel_liters < RISERVA ? " · IN RISERVA" : ""}</span>
                            <span>{litri(v.fuel_liters)} / {tank} L</span>
                          </div>
                          <div style={{ height: 6, background: "#eee", borderRadius: 3 }}>
                            <div style={{ width: `${Math.min(100, pct)}%`, height: 6, borderRadius: 3,
                                          background: v.fuel_liters < RISERVA ? "#DC2626" : pct < 25 ? "#EAB308" : "#0EA5E9" }} />
                          </div>
                        </div>
                        {v.fuel_liters < tank - 0.5 && v.status !== "in_servizio" && (
                          <button onClick={() => refuel(v)} disabled={fuelStock <= 0}
                                  style={{ ...btn, width: "100%", marginTop: 8, background: v.fuel_liters < RISERVA ? "#DC2626" : "#0EA5E9",
                                           opacity: fuelStock <= 0 ? 0.4 : 1 }}>
                            {fuelStock <= 0 ? "Cisterna vuota: compra gasolio" : `Fai il pieno · ${litri(Math.min(tank - v.fuel_liters, fuelStock))}`}
                          </button>
                        )}
                      </>
                    );
                  })()}
                  <div style={{ marginTop: 8 }}><StatusPill v={v} /></div>
                  {v.status === "disponibile" && v.wear > 0 && (
                    <button onClick={() => maintain(v)} disabled={cost > org.funds}
                            style={{ ...btn, width: "100%", marginTop: 8, background: v.wear >= 80 ? "#DC2626" : "#111",
                                     opacity: cost > org.funds ? 0.4 : 1 }}>
                      Manutenzione · {euro(cost)}
                    </button>
                  )}
                  {m && !m.automedica && !m.boat && !m.moto && !m.ordinaria && !m.aib && !m.maxi && (() => {
                    const cur = v.converted_ordinaria ? "ordinari" : useBoth[v.id] ? "entrambi" : (m.transfer_only && !v.long_emergency) ? "trasferimenti" : "emergenze";
                    const opts: [string, string][] = m.transfer_only
                      ? [["trasferimenti", "⇄ Solo trasferimenti"], ["emergenze", "🚨 Trasf. + emergenze"], ["ordinari", "🚗 Solo ordinari"], ["entrambi", "🔁 Tutto"]]
                      : [["emergenze", "🚨 Solo emergenze"], ["ordinari", "🚗 Solo ordinari"], ["entrambi", "🔁 Entrambi"]];
                    return (
                      <div style={{ marginTop: 8 }}>
                        <div style={{ fontSize: 11, fontWeight: 800, color: "#64748B", marginBottom: 4 }}>USO DEL MEZZO (gratis, cambia quando vuoi)</div>
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          {opts.map(([k, label]) => (
                            <button key={k} onClick={() => k !== cur && setUse(v, k)}
                                    disabled={busy || (v.km_retired && k !== "ordinari")}
                                    style={{ ...btn, flex: 1, minWidth: 90, padding: "6px 4px", fontSize: 12,
                                             background: k === cur ? (k === "ordinari" ? "#0E7490" : k === "trasferimenti" ? "#6D28D9" : k === "entrambi" ? "#16A34A" : "#DC2626") : "#fff",
                                             color: k === cur ? "#fff" : "#334155", border: k === cur ? "none" : "1px solid #CBD5E1",
                                             opacity: v.km_retired && k !== "ordinari" ? 0.4 : 1 }}>
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  {v.status !== "fuori_servizio" && (
                    <button onClick={() => sell(v)}
                            style={{ ...btn, width: "100%", marginTop: 8, background: "#fff", color: "#B45309", border: "1px solid #B45309", opacity: v.status === "disponibile" ? 1 : 0.6 }}>
                      🏷️ Vendi all&apos;asta{v.status !== "disponibile" && <span style={{ fontWeight: 600, fontSize: 11 }}> (appena torna in sede)</span>}
                    </button>
                  )}
                  {v.status === "fuori_servizio" && (
                    <button onClick={() => router.push("/usate")}
                            style={{ ...btn, width: "100%", marginTop: 8, background: "#B45309" }}>🏷️ Vedi l&apos;asta</button>
                  )}
                                  </>}
                </div>
              );
            })}
                </div>
                )}
              </div>
              );
            })}
          </div>
        )}
        {vehicles.length > 0 && <div style={{ marginTop: 14 }}><details style={{ fontSize: 12, color: "#555", background: "#F0F9FF", borderRadius: 10, padding: "8px 10px" }}>
              <summary style={{ cursor: "pointer", fontWeight: 700, color: "#1E3A8A" }}>📘 Regole: limite chilometri e revisione</summary>
              <strong>Limite chilometrico:</strong> come previsto dalle regole sui mezzi di soccorso, un&apos;ambulanza che arriva a{" "}
              <strong>{kmFmt(KM_LIMIT)}</strong> in emergenza non può più fare emergenze e diventa da sola <strong>🚗 solo ordinari</strong>.
              È definitivo: da lì in poi fa solo dimissioni e trasporti ordinari.
              Automediche, moto, barche, antincendio e passi lunghi non hanno questo limite.
              <br />🔧 <strong>Revisione ogni {kmFmt(SERVICE_KM)}</strong> per tutti i mezzi di terra (barche escluse): se è scaduta il mezzo non parte.
              Costa 5.000 € + il 10% del prezzo del modello e il mezzo resta in officina 15 minuti (l&apos;usura torna a zero).
              Nelle sedi in automatico la revisione si fa da sola.
            </details></div>}
        </>}
      </div>
    </main>
  );
}

function garageError(m: string) {
  if (m.includes("BASE_FULL")) return "Il garage della sede è pieno: potenzia la sede o costruiscine un'altra.";
  if (m.includes("NEED_ONE_MONITOR")) return "Scegli un defibrillatore o un cardiomonitor.";
  if (m.includes("MOTO_LIMIT")) return "🛵 In questa sede ci sono già 2 moto: è il massimo.";
  if (m.includes("NEED_ONE_STRETCHER")) return "Scegli una barella.";
  if (m.includes("BAD_CALL_SIGN")) return "Il nome deve avere tra 2 e 20 caratteri.";
  if (m.includes("CALL_SIGN_TAKEN") || m.includes("vehicles_call_sign_unique"))
    return "Questo nome è già usato da un'altra ambulanza: scegline uno diverso.";
  if (m.includes("VEHICLE_BUSY")) return "Il mezzo è impegnato.";
  if (m.includes("KM_LIMIT")) return "⛔ Ha superato i 250.000 km: non può più fare emergenze.";
  if (m.includes("SERVICE_NOT_NEEDED")) return "La revisione non serve ancora.";
  if (m.includes("SERVICE_DUE")) return "🔧 Revisione scaduta: falla prima di uscire.";
  if (m.includes("INSUFFICIENT_FUNDS")) return "Soldi insufficienti.";
  if (m.includes("MAX_LEVEL")) return "È già al livello massimo.";
  if (m.includes("TANK_TOO_SMALL")) return `La cisterna è quasi piena: c'è posto solo per ${m.split("TANK_TOO_SMALL:")[1]?.split(/\D/)[0] ?? "pochi"} litri.`;
  if (m.includes("NO_FUEL_STOCK")) return "La cisterna è vuota: compra prima il gasolio al benzinaio.";
  if (m.includes("TANK_FULL")) return "Il serbatoio è già pieno.";
  if (m.includes("BAD_LITERS")) return "Scegli quanti litri comprare.";
  if (m.includes("buy_vehicle") || m.includes("function")) return "Il garage non è ancora attivo nel database.";
  return friendlyError(m);
}
