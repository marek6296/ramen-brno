import { ocistiNastavenia } from "@/lib/menu-nastavenia";
import { OREZ_NOVY, OREZ_POVODNY, cislo, ocistiOrez } from "@/lib/orez";
import { PRECHODY_HODNOTY } from "./types";
import type { PasMedia, PlaylistItem } from "./types";

/**
 * Jediné miesto, kde sa kontroluje položka sledu z prehliadača. Čo sa sem
 * nedopíše, to sa pri ukladaní ticho zahodí.
 */

export { OREZ_NOVY, OREZ_POVODNY, ocistiOrez };

const POLOHY: PasMedia["poloha"][] = ["hore", "dole", "vlavo", "vpravo"];

function ocistiPas(raw: unknown): PasMedia | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<PasMedia>;
  return {
    poloha: POLOHY.includes(r.poloha!) ? r.poloha! : "hore",
    podiel: Math.round(cislo(r.podiel, 15, 70, 35)),
    kind: r.kind === "image" ? "image" : "video",
    mediaPath: String(r.mediaPath ?? ""),
    orez: ocistiOrez(r.orez ?? OREZ_NOVY),
  };
}

export function ocistiPolozku(it: PlaylistItem): PlaylistItem {
  const kind =
    it.kind === "image" || it.kind === "video" || it.kind === "slide" ? it.kind : "menu";
  const von: PlaylistItem = {
    id: String(it.id),
    kind,
    mediaPath: String(it.mediaPath ?? ""),
    // pod 3 s by nikto nestihol prečítať, nad hodinu nemá zmysel
    durationS: Math.min(3600, Math.max(3, Math.round(Number(it.durationS) || 10))),
    transition: PRECHODY_HODNOTY.includes(it.transition) ? it.transition : "fade",
    // menej než raz nedáva zmysel, nad 20-krát by sled stál na jednej položke
    repeats: Math.min(20, Math.max(1, Math.round(Number(it.repeats)) || 1)),
    slideId: kind === "slide" ? String(it.slideId ?? "") : "",
  };
  const ms = Math.round(cislo(it.prechodMs, 0, 3000, 0));
  if (ms > 0) von.prechodMs = Math.max(200, ms);
  if ((kind === "image" || kind === "video") && it.orez) von.orez = ocistiOrez(it.orez);
  if (kind === "menu") {
    if (it.menu) von.menu = ocistiNastavenia(it.menu);
    const pas = ocistiPas(it.pas);
    if (pas) von.pas = pas;
  }
  return von;
}
