import type { OrezMedia } from "./storage/types";

export const cislo = (v: unknown, min: number, max: number, inak: number) => {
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
