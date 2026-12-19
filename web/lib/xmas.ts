// Versione di Natale: attiva fino al 26 dicembre 2026 compreso (ora italiana), poi il gioco torna normale da solo.
export const XMAS_END = "2026-12-26";   // ultimo giorno col tema
export const XMAS_GIFT_DAY = "2026-12-25";

/** data di oggi in Italia, "AAAA-MM-GG" */
export function romeDay(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
export function isXmas(d = new Date()): boolean {
  const t = romeDay(d);
  return t >= "2026-12-01" && t <= XMAS_END;
}
