// Stato del server scritto ogni minuto dalla sentinella (server/sentinella.sh). Nessun dato personale.
import { readFile } from "fs/promises";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const j = JSON.parse(await readFile("/opt/fantasoccorritore/sentinella.json", "utf8"));
    return Response.json(j, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "sentinella non ancora attiva" }, { status: 503 });
  }
}
