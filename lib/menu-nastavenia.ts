import type { Dish, Group, MenuData } from "./menu";
import { ocistiRozlozenie, type Rozlozenie } from "./rozlozenie";

/**
 * Nastavenia menu pre TV z adminu. Žijú pri položke `menu` v slede
 * (`items` je jsonb), takže nepotrebujú migráciu databázy.
 *
 * Chýbajúce nastavenie = doska presne ako predtým. Hlavná TV (`/`) o tomto
 * súbore nevie a nesmie ho použiť.
 */

export type Tema = "papier" | "biela" | "tmava";
export type Akcent = "oranzova" | "cervena" | "zelena" | "modra" | "zlata";

/** časti dosky, ktorým sa dá meniť veľkosť; 1 = pôvodná */
export type Velkosti = {
  celkovo: number;
  hlavicka: number;
  nadpisy: number;
  nazvy: number;
  popisy: number;
  ceny: number;
  detaily: number;
};

export type Ukazat = {
  hlavicka: boolean;
  hodiny: boolean;
  textura: boolean;
  anglictina: boolean;
  popisy: boolean;
  kalorie: boolean;
  alergeny: boolean;
  stitky: boolean;
  volby: boolean;
  pridavky: boolean;
  vypredane: boolean;
  fotky: boolean;
};

export type MenuNastavenia = {
  nadpis: string;
  tema: Tema;
  akcent: Akcent;
  velkosti: Velkosti;
  ukazat: Ukazat;
  /** poradie id kategórií; prázdne = ako v ChoiceQR */
  poradie: string[];
  /** id skrytých kategórií — nová kategória z ChoiceQR sa teda ukáže sama */
  skryte: string[];
  /** voľné rozloženie z blokov; chýba = pôvodné automatické */
  rozlozenie?: Rozlozenie;
};

export const TEMY: { hodnota: Tema; popis: string; farby: [string, string] }[] = [
  { hodnota: "papier", popis: "Papier", farby: ["#f7f5f0", "#14110f"] },
  { hodnota: "biela", popis: "Biela", farby: ["#ffffff", "#14110f"] },
  { hodnota: "tmava", popis: "Tmavá", farby: ["#171412", "#f6f1e8"] },
];

/** `tmavy` je na svetlý podklad (ceny musia byť čitateľné), `svetly` na tmavý */
export const AKCENTY: { hodnota: Akcent; popis: string; tmavy: string; svetly: string }[] = [
  { hodnota: "oranzova", popis: "Oranžová", tmavy: "#a8500c", svetly: "#f39a45" },
  { hodnota: "cervena", popis: "Červená", tmavy: "#a32020", svetly: "#f2796d" },
  { hodnota: "zelena", popis: "Zelená", tmavy: "#2f6338", svetly: "#8cc48f" },
  { hodnota: "modra", popis: "Modrá", tmavy: "#1f4f7d", svetly: "#86b8e6" },
  { hodnota: "zlata", popis: "Zlatá", tmavy: "#7a5a10", svetly: "#e3bd5c" },
];

export const ROZSAH_VELKOSTI = { min: 0.6, max: 1.6 } as const;

export const PREDVOLENE: MenuNastavenia = {
  nadpis: "MENU",
  tema: "papier",
  akcent: "oranzova",
  velkosti: {
    celkovo: 1,
    hlavicka: 1,
    nadpisy: 1,
    nazvy: 1,
    popisy: 1,
    ceny: 1,
    detaily: 1,
  },
  ukazat: {
    hlavicka: true,
    hodiny: true,
    textura: true,
    anglictina: true,
    popisy: true,
    kalorie: true,
    alergeny: true,
    stitky: true,
    volby: true,
    pridavky: true,
    vypredane: true,
    fotky: false,
  },
  poradie: [],
  skryte: [],
};

const idcka = (v: unknown): string[] =>
  Array.isArray(v)
    ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length < 80))].slice(0, 60)
    : [];

/**
 * Doplní chýbajúce a zahodí nezmyselné. Beží pri ukladaní aj pri kreslení —
 * doska sa nesmie rozsypať ani na ručne upravenom riadku v databáze.
 */
export function ocistiNastavenia(raw: unknown, fotky = false): MenuNastavenia {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const velkosti = { ...PREDVOLENE.velkosti };
  for (const k of Object.keys(velkosti) as (keyof Velkosti)[]) {
    const n = Number(r.velkosti?.[k]);
    if (r.velkosti?.[k] == null || !Number.isFinite(n)) continue;
    // Celková mierka len zmenšuje: 1 už je najväčšie písmo, aké sa zmestí.
    const max = k === "celkovo" ? 1 : ROZSAH_VELKOSTI.max;
    velkosti[k] = Math.round(Math.min(max, Math.max(ROZSAH_VELKOSTI.min, n)) * 100) / 100;
  }
  const ukazat = { ...PREDVOLENE.ukazat, fotky };
  for (const k of Object.keys(ukazat) as (keyof Ukazat)[]) {
    if (typeof r.ukazat?.[k] === "boolean") ukazat[k] = r.ukazat[k];
  }
  const rozlozenie = ocistiRozlozenie(r.rozlozenie);
  return {
    ...(rozlozenie ? { rozlozenie } : {}),
    nadpis:
      typeof r.nadpis === "string" ? r.nadpis.trim().slice(0, 24) : PREDVOLENE.nadpis,
    tema: TEMY.some((t) => t.hodnota === r.tema) ? r.tema : PREDVOLENE.tema,
    akcent: AKCENTY.some((a) => a.hodnota === r.akcent) ? r.akcent : PREDVOLENE.akcent,
    velkosti,
    ukazat,
    poradie: idcka(r.poradie),
    skryte: idcka(r.skryte),
  };
}

/* ------------------------------------------------------- kategórie --- */

/** hlavná kategória nemá v dátach id — nesú ho jej jedlá */
const hlavnaAkoSkupina = (d: MenuData): Group[] =>
  d.main && d.main.dishes.length
    ? [
        {
          id: d.main.dishes[0].categoryId,
          name: d.main.name,
          nameEn: d.main.nameEn,
          dishes: d.main.dishes,
        },
      ]
    : [];

/** všetky kategórie v poradí podľa nastavenia; neznáme (nové) idú na koniec */
export function zoradKategorie(d: MenuData, poradie: string[]): Group[] {
  const vsetky = [...d.left, ...hlavnaAkoSkupina(d), ...d.right];
  if (!poradie.length) return vsetky;
  const miesto = new Map(poradie.map((id, i) => [id, i]));
  return vsetky
    .map((g, i) => ({ g, k: miesto.get(g.id) ?? poradie.length + i }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.g);
}

/* ------------------------------------------------ použitie na dáta --- */

/**
 * Menu z ChoiceQR → menu, ktoré má táto TV ukázať. Dosky potom o väčšine
 * nastavení nemusia vedieť, len vykreslia, čo dostanú.
 */
export function pouziNastavenia(d: MenuData, n: MenuNastavenia): MenuData {
  const u = n.ukazat;
  const jedlo = (x: Dish): Dish => ({
    ...x,
    nameEn: u.anglictina ? x.nameEn : undefined,
    parts: u.popisy ? x.parts : [],
    partsEn: u.popisy && u.anglictina ? x.partsEn : [],
    kcal: u.kalorie ? x.kcal : undefined,
    allergens: u.alergeny ? x.allergens : [],
    labels: u.stitky ? x.labels : [],
  });
  const skupina = <G extends { nameEn?: string; dishes: Dish[] }>(g: G): G => ({
    ...g,
    nameEn: u.anglictina ? g.nameEn : undefined,
    dishes: g.dishes.filter((x) => u.vypredane || x.available).map(jedlo),
  });
  const volby = (zapnute: boolean, gs: MenuData["choices"]) =>
    zapnute
      ? gs.map((g) => ({
          ...g,
          nameEn: u.anglictina ? g.nameEn : undefined,
          items: g.items.map((i) => ({ ...i, nameEn: u.anglictina ? i.nameEn : undefined })),
        }))
      : [];

  const vysledok: MenuData = {
    ...d,
    place: { ...d.place, background: u.textura ? d.place.background : undefined },
    left: d.left.map(skupina).filter((g) => g.dishes.length),
    main: d.main ? skupina(d.main) : null,
    right: d.right.map(skupina).filter((g) => g.dishes.length),
    choices: volby(u.volby, d.choices),
    extras: volby(u.pridavky, d.extras),
  };
  if (vysledok.main && !vysledok.main.dishes.length) vysledok.main = null;
  if (vysledok.main && !n.skryte.length && !n.poradie.length) return vysledok;

  // Klient kategórie preskladal alebo skryl: stred ostáva hlavnej kategórii
  // (keď je skrytá, zaujme ho najväčšia z ostatných) a zvyšok sa v zvolenom
  // poradí rozdelí na kraje tak, aby boli podobne plné.
  const idHlavnej = hlavnaAkoSkupina(vysledok)[0]?.id;
  const viditelne = zoradKategorie(vysledok, n.poradie).filter((g) => !n.skryte.includes(g.id));
  const stred =
    viditelne.find((g) => g.id === idHlavnej) ??
    [...viditelne].sort((a, b) => b.dishes.length - a.dishes.length)[0] ??
    null;
  const kraje = viditelne.filter((g) => g !== stred);
  const pocet = (gs: Group[]) => gs.reduce((s, g) => s + g.dishes.length, 0);
  let rez = kraje.length ? 1 : 0;
  for (let i = 1; i <= kraje.length; i++) {
    const rozdiel = (k: number) =>
      Math.abs(pocet(kraje.slice(0, k)) - pocet(kraje.slice(k)));
    if (rozdiel(i) < rozdiel(rez)) rez = i;
  }
  return {
    ...vysledok,
    left: kraje.slice(0, rez),
    main: stred,
    right: kraje.slice(rez),
  };
}

/* ---------------------------------------------------------- farby --- */

const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ");

/**
 * CSS premenné dosky. `prefix` je "--" pre dosku na šírku a "--bp-" pre dosku
 * na výšku. Pri predvolenej téme sa farby neposielajú vôbec — doska si nechá
 * svoje pôvodné.
 */
export function premenneDosky(
  n: MenuNastavenia,
  prefix: "--" | "--bp-",
): Record<string, string> {
  const v: Record<string, string> = {};
  for (const [k, x] of Object.entries(n.velkosti)) {
    if (x !== 1) v[`${prefix}k-${k}`] = String(x);
  }
  const tmava = n.tema === "tmava";
  if (n.tema !== "papier") {
    const [paper, ink] = TEMY.find((t) => t.hodnota === n.tema)!.farby;
    Object.assign(v, {
      [`${prefix}paper`]: paper,
      [`${prefix}ink`]: ink,
      [`${prefix}rule`]: ink,
      [`${prefix}ink-2`]: tmava ? "#ddd5c9" : "#37302a",
      [`${prefix}ink-3`]: tmava ? "#b0a698" : "#6b6459",
      [`${prefix}ink-rgb`]: rgb(ink),
      [`${prefix}box-rgb`]: tmava ? "0, 0, 0" : "255, 255, 255",
    });
  }
  if (tmava || n.akcent !== "oranzova") {
    const a = AKCENTY.find((x) => x.hodnota === n.akcent)!;
    const f = tmava ? a.svetly : a.tmavy;
    Object.assign(v, {
      [`${prefix}accent`]: f,
      [`${prefix}accent-deep`]: f,
      [`${prefix}accent-rgb`]: rgb(f),
      [`${prefix}accent-deep-rgb`]: rgb(f),
    });
  }
  return v;
}
