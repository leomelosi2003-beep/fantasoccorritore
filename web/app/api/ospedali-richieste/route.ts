// Zone (arrotondate a ~10 km) delle sedi senza ospedale vicino: le legge la GitHub Action "ospedali" (server/ospedali.sh le scrive).
import { readFile } from "fs/promises";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const txt = await readFile("/opt/fantasoccorritore/ospedali-richieste.json", "utf8");
    return new Response(txt.trim() || "[]", { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch { return Response.json([]); }
}
