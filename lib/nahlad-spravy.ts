import type { Slide } from "./slides/types";
import type { Screen } from "./storage/types";

/** Čo si medzi sebou posielajú editor a rámik s náhľadom (`postMessage`). */
export type StavNahladu = {
  screen: Screen;
  slides: Record<string, Slide>;
  index: number;
  /** true = sled beží ako na TV, false = stojí na `index` */
  hraj: boolean;
};

export type DoNahladu = { typ: "stav"; stav: StavNahladu };

export type ZNahladu =
  | { typ: "pripraveny" }
  | { typ: "index"; index: number }
  /** klient potiahol alebo priblížil médium priamo v obraze */
  | { typ: "orez"; kde: "polozka" | "pas"; x: number; y: number; zoom: number };
