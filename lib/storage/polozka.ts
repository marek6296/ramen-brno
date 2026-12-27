import { ocistiNastavenia } from "@/lib/menu-nastavenia";
import { PRECHODY_HODNOTY } from "./types";
import type { OrezMedia, PasMedia, PlaylistItem } from "./types";

/**
 * Jediné miesto, kde sa kontroluje položka sledu z prehliadača. Čo sa sem
 * nedopíše, to sa pri ukladaní ticho zahodí.
 */

const cislo = (v: unknown, min: number, max: number, inak: number) => {
  const n = Number(v);
  return v == null || v === "" || !Number.isFinite(n) ? inak : Math.min(max, Math.max(min, n));
};
const na2 = (n: number) => Math.round(n * 100) / 100;

/** bez uloženého orezu: celé médium v obraze, presne ako pred jeho zavedením */
export const OREZ_POVODNY: OrezMedia = {
  vypln: false, x: 50, y: 50, zoom: 1, od: 0, do: 0, pozadie: "papier",
};
/** nové médiá vypĺňajú plochu — pruhy po stranách klient nechce */
export const OREZ_NOVY: OrezMedia = { ...OREZ_POVODNY, vypln: true };

export function ocistiOrez(raw: unknown): OrezMedia {
  if (!raw || typeof raw !== "object") return OREZ_POVODNY;
  const r = raw as Partial<OrezMedia>;
  const od = na2(cislo(r.od, 0, 36000, 0));
  const koniec = na2(cislo(r.do, 0, 36000, 0));
  return {
    vypln: r.vypln === true,
    x: na2(cislo(r.x, 0, 100, 50)),
    y: na2(cislo(r.y, 0, 100, 50)),
    zoom: na2(cislo(r.zoom, 1, 4, 1)),
    od,
    // koniec pred začiatkom by video zasekol; 0 = až do konca
    do: koniec > od + 0.5 ? koniec : 0,
    pozadie: r.pozadie === "cierna" || r.pozadie === "biela" ? r.pozadie : "papier",
  };
}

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
