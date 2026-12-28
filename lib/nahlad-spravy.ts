import type { Ciel } from "./rozlozenie";
import type { Slide } from "./slides/types";
import type { Screen } from "./storage/types";

/** Čo si medzi sebou posielajú editor a rámik s náhľadom (`postMessage`). */
export type StavNahladu = {
  screen: Screen;
  slides: Record<string, Slide>;
  index: number;
  /** true = sled beží ako na TV, false = stojí na `index` */
  hraj: boolean;
  /** čo je v editore práve otvorené — náhľad to orámuje */
  vyber: Vyber | null;
  /** zmenšenie rámika, aby úchyty mali na každej obrazovke rovnakú veľkosť */
  mierka: number;
};

/** na čo klient klikol */
export type Vyber = {
  druh: "blok" | "hlavicka" | "pas" | "medium";
  blok?: string;
  /** ktorý text v bloku */
  cast?: string;
  jedlo?: string;
};

export type DoNahladu = { typ: "stav"; stav: StavNahladu };

export type ZNahladu =
  | { typ: "pripraveny" }
  | { typ: "index"; index: number }
  | { typ: "klik"; vyber: Vyber | null }
  | { typ: "presun"; blok: string; ciel: Ciel }
  | { typ: "jedla"; blok: string; poradie: string[] }
  | { typ: "sirky"; pas: string; sirky: number[] }
  | { typ: "klaves"; kluc: "uloz" | "spat" | "zmaz" }
  /** klient potiahol alebo priblížil médium priamo v obraze */
  | { typ: "orez"; kde: "polozka" | "pas"; x: number; y: number; zoom: number };
