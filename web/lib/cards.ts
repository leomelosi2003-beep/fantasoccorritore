// Tutte le carte della mia associazione in una sola chiamata (la vista my_cards via REST si ferma a 1000 righe).
import { supabase } from "@/lib/supabase";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadMyCards<T = any>(withExpired = false): Promise<{ data: T[] | null; error: unknown }> {
  const r = await supabase.rpc("my_cards_all", { p_with_expired: withExpired });
  if (!r.error && Array.isArray(r.data)) return { data: r.data as T[], error: null };
  // riserva: vecchio modo (max 1000)
  let q = supabase.from("my_cards").select("*");
  if (!withExpired) q = q.neq("state", "scaduta");
  const v = await q.order("acquired_at", { ascending: false });
  return { data: (v.data as T[]) ?? null, error: v.error };
}
