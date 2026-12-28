import type { Dish, Group, MenuData } from "./menu";
import { OREZ_NOVY, ocistiOrez } from "./orez";
import type { OrezMedia, Orientation } from "./storage/types";

/**
 * Voľné rozloženie menu: pásy pod sebou → v páse stĺpce vedľa seba → v stĺpci
 * bloky pod sebou. Blok sa teda nikdy s iným neprekryje a keď v ChoiceQR
 * pribudne jedlo, všetko sa posunie s ním — na rozdiel od polí na pevných
 * súradniciach.
 *
 * `pasy: []` znamená „poskladaj sám" (viď `predvolene`).
 */

export type BlokVelkosti = {
  celok: number; nadpisy: number; nazvy: number; popisy: number; ceny: number; detaily: number;
};
export type BlokUkazat = "popisy" | "anglictina" | "kalorie" | "alergeny" | "stitky";

export type Blok = {
  /** `kat:<id>`, `volby`, `pridavky`, `text:<…>`, `medium:<…>` */
  id: string;
  velkosti: BlokVelkosti;
  /** vlastný nadpis; prázdny = z ChoiceQR */
  nadpis: string;
  bezNadpisu: boolean;
  /** v koľkých stĺpcoch sú jedlá; 0 = podľa šírky */
  stlpce: number;
  styl: "ziadny" | "ram" | "vypln";
  zarovnanie: "vlavo" | "stred" | "vpravo";
  /** len to, čo sa líši od nastavenia celého menu */
  ukazat: Partial<Record<BlokUkazat, boolean>>;
  skryteJedla: string[];
  poradieJedal: string[];
  zvyraznene: string[];
  text: string;
  medium: { kind: "image" | "video"; mediaPath: string; vyska: number; orez: OrezMedia };
};
export type Stlpec = { id: string; sirka: number; bloky: Blok[] };
export type PasBlokov = { id: string; stlpce: Stlpec[] };
export type Rozlozenie = { pasy: PasBlokov[] };

/** kam sa má blok presunúť */
export type Ciel =
  | { druh: "stlpec"; stlpec: string; pred: string | null }
  | { druh: "novy-stlpec"; stlpec: string; strana: "vlavo" | "vpravo" }
  | { druh: "novy-pas"; pas: string; kde: "nad" | "pod" };

export const MAX_STLPCOV = 5;
export const MIN_SIRKA = 10;
export const BLOK_VELKOSTI: BlokVelkosti = {
  celok: 1, nadpisy: 1, nazvy: 1, popisy: 1, ceny: 1, detaily: 1,
};

export const idKategorie = (b: Pick<Blok, "id">) =>
  b.id.startsWith("kat:") ? b.id.slice(4) : null;
export const druhBloku = (id: string) => id.split(":")[0] as "kat" | "volby" | "pridavky" | "text" | "medium";

let poradove = 0;
const noveId = (p: string) => `${p}${Date.now().toString(36)}${(poradove++).toString(36)}`;

export function novyBlok(id: string): Blok {
  return {
    id: id === "text" || id === "medium" ? noveId(`${id}:`) : id,
    velkosti: { ...BLOK_VELKOSTI }, nadpis: "", bezNadpisu: false, stlpce: 0,
    styl: "ziadny", zarovnanie: "vlavo", ukazat: {},
    skryteJedla: [], poradieJedal: [], zvyraznene: [], text: "",
    medium: { kind: "video", mediaPath: "", vyska: 20, orez: OREZ_NOVY },
  };
}

/* ------------------------------------------------------ čistenie --- */

const cislo = (v: unknown, a: number, b: number, inak: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : inak;
const zoznam = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length < 80).slice(0, 200) : [];

function ocistiBlok(raw: unknown): Blok | null {
  const r = raw as Partial<Blok> | null;
  if (!r || typeof r.id !== "string" || !/^(kat:.+|text:.+|medium:.+|volby|pridavky)$/.test(r.id)) return null;
  const b = { ...novyBlok("volby"), id: r.id.slice(0, 90) };
  for (const k of Object.keys(b.velkosti) as (keyof BlokVelkosti)[]) {
    b.velkosti[k] = Math.round(cislo(r.velkosti?.[k], 0.5, 2.5, 1) * 100) / 100;
  }
  b.nadpis = String(r.nadpis ?? "").slice(0, 60);
  b.bezNadpisu = r.bezNadpisu === true;
  b.stlpce = Math.round(cislo(r.stlpce, 0, 4, 0));
  if (r.styl === "ram" || r.styl === "vypln") b.styl = r.styl;
  if (r.zarovnanie === "stred" || r.zarovnanie === "vpravo") b.zarovnanie = r.zarovnanie;
  for (const k of ["popisy", "anglictina", "kalorie", "alergeny", "stitky"] as const) {
    if (typeof r.ukazat?.[k] === "boolean") b.ukazat[k] = r.ukazat[k];
  }
  b.skryteJedla = zoznam(r.skryteJedla);
  b.poradieJedal = zoznam(r.poradieJedal);
  b.zvyraznene = zoznam(r.zvyraznene);
  b.text = String(r.text ?? "").slice(0, 600);
  b.medium = {
    kind: r.medium?.kind === "image" ? "image" : "video",
    mediaPath: String(r.medium?.mediaPath ?? ""),
    vyska: Math.round(cislo(r.medium?.vyska, 5, 80, 20)),
    orez: ocistiOrez(r.medium?.orez ?? OREZ_NOVY),
  };
  return b;
}

export function ocistiRozlozenie(raw: unknown): Rozlozenie | undefined {
  const r = raw as Partial<Rozlozenie> | null | undefined;
  if (!r || !Array.isArray(r.pasy)) return undefined;
  const videne = new Set<string>();
  const raz = (b: Blok | null): b is Blok => !!b && !videne.has(b.id) && !!videne.add(b.id);
  return uprac({
    pasy: r.pasy.slice(0, 30).map((p, i) => ({
      id: String(p?.id ?? `p${i}`),
      stlpce: (Array.isArray(p?.stlpce) ? p.stlpce : []).slice(0, MAX_STLPCOV).map((s, j) => ({
        id: String(s?.id ?? `s${i}-${j}`),
        sirka: cislo(s?.sirka, 1, 100, 50),
        bloky: (Array.isArray(s?.bloky) ? s.bloky : []).slice(0, 40).map(ocistiBlok).filter(raz),
      })),
    })),
  });
}

/** zahodí prázdne stĺpce a pásy a šírky v páse dorovná na 100 */
function uprac(r: Rozlozenie): Rozlozenie {
  return {
    pasy: r.pasy
      .map((p) => {
        const s = p.stlpce.filter((x) => x.bloky.length);
        const spolu = s.reduce((a, x) => a + x.sirka, 0) || 1;
        return { ...p, stlpce: s.map((x) => ({ ...x, sirka: Math.round((x.sirka / spolu) * 1000) / 10 })) };
      })
      .filter((p) => p.stlpce.length),
  };
}

/* ---------------------------------------- predvolené a doplnené --- */

export const kategorieMenu = (d: MenuData): Group[] => [
  ...d.left,
  ...(d.main?.dishes.length ? [{ ...d.main, id: d.main.dishes[0].categoryId }] : []),
  ...d.right,
];

function predvolene(d: MenuData, o: Orientation, skryte: string[]): Rozlozenie {
  const vidno = (id: string) => !skryte.includes(id);
  const b = (gs: Group[]) => gs.filter((g) => vidno(g.id)).map((g) => novyBlok(`kat:${g.id}`));
  const volby = d.choices.length && vidno("volby") ? [novyBlok("volby")] : [];
  const pridavky = d.extras.length && vidno("pridavky") ? [novyBlok("pridavky")] : [];
  const hlavna = b(kategorieMenu(d).filter((g) => g.id === d.main?.dishes[0]?.categoryId));
  const s = (i: string, sirka: number, bloky: Blok[]): Stlpec => ({ id: `s${i}`, sirka, bloky });

  if (o === "landscape") {
    return uprac({
      pasy: [{ id: "p0", stlpce: [
        s("0-0", 16, b(d.left)), s("0-1", 66, hlavna), s("0-2", 18, [...b(d.right), ...volby, ...pridavky]),
      ] }],
    });
  }
  const kraje = [...d.left, ...d.right];
  const drobne = b(kraje.filter((g) => g.dishes.length <= 2));
  return uprac({
    pasy: [
      ...b(kraje.filter((g) => g.dishes.length > 2)).map((x, i) => ({ id: `p-v${i}`, stlpce: [s(`v${i}`, 100, [x])] })),
      { id: "p-h", stlpce: [s("h", 100, hlavna)] },
      { id: "p-d", stlpce: drobne.map((x, i) => s(`d${i}`, 50, [x])) },
      { id: "p-b", stlpce: [s("b0", 34, volby), s("b1", 66, pridavky)] },
    ],
  });
}

/**
 * Rozloženie, ktoré sa naozaj kreslí. Kategória, ktorá v ChoiceQR pribudla
 * neskôr, sa pridá sama — klient by inak hľadal, prečo ju TV neukazuje.
 */
export function ucinneRozlozenie(
  r: Rozlozenie, d: MenuData, o: Orientation, skryte: string[],
): Rozlozenie {
  if (!r.pasy.length) return predvolene(d, o, skryte);
  const mam = new Set(vsetkyBloky(r).map((b) => b.id));
  const nove = kategorieMenu(d)
    .filter((g) => !mam.has(`kat:${g.id}`) && !skryte.includes(g.id))
    .map((g) => novyBlok(`kat:${g.id}`));
  if (!nove.length) return r;
  return { pasy: [...r.pasy, { id: "p-nove", stlpce: nove.slice(0, MAX_STLPCOV).map((b, i) => ({ id: `s-nove${i}`, sirka: 100 / Math.min(nove.length, MAX_STLPCOV), bloky: [b] })) }] };
}

export const vsetkyBloky = (r: Rozlozenie): Blok[] =>
  r.pasy.flatMap((p) => p.stlpce.flatMap((s) => s.bloky));

/* --------------------------------------------------------- úpravy --- */

export const zmenBlok = (r: Rozlozenie, id: string, z: Partial<Blok>): Rozlozenie => ({
  pasy: r.pasy.map((p) => ({
    ...p,
    stlpce: p.stlpce.map((s) => ({ ...s, bloky: s.bloky.map((b) => (b.id === id ? { ...b, ...z } : b)) })),
  })),
});

const bezBloku = (r: Rozlozenie, id: string): Rozlozenie => ({
  pasy: r.pasy.map((p) => ({
    ...p, stlpce: p.stlpce.map((s) => ({ ...s, bloky: s.bloky.filter((b) => b.id !== id) })),
  })),
});
export const odoberBlok = (r: Rozlozenie, id: string) => uprac(bezBloku(r, id));

/** nový blok dostane vlastný pás dole; odtiaľ si ho klient potiahne */
export const pridajBlok = (r: Rozlozenie, b: Blok): Rozlozenie => ({
  pasy: [...r.pasy, { id: noveId("p"), stlpce: [{ id: noveId("s"), sirka: 100, bloky: [b] }] }],
});

export function presunBlok(r: Rozlozenie, id: string, c: Ciel): Rozlozenie {
  const blok = vsetkyBloky(r).find((b) => b.id === id);
  if (!blok || (c.druh === "stlpec" && c.pred === id)) return r;
  const bez = bezBloku(r, id);
  const stlpec = (sirka: number): Stlpec => ({ id: noveId("s"), sirka, bloky: [blok] });
  let vlozene = false;
  const pasy = bez.pasy.flatMap((p): PasBlokov[] => {
    if (c.druh === "novy-pas") {
      if (p.id !== c.pas) return [p];
      vlozene = true;
      const n = { id: noveId("p"), stlpce: [stlpec(100)] };
      return c.kde === "nad" ? [n, p] : [p, n];
    }
    const i = p.stlpce.findIndex((s) => s.id === c.stlpec);
    if (i < 0) return [p];
    if (c.druh === "stlpec") {
      vlozene = true;
      const bloky = [...p.stlpce[i].bloky];
      const kam = c.pred ? bloky.findIndex((b) => b.id === c.pred) : -1;
      bloky.splice(kam < 0 ? bloky.length : kam, 0, blok);
      return [{ ...p, stlpce: p.stlpce.map((s, k) => (k === i ? { ...s, bloky } : s)) }];
    }
    if (p.stlpce.filter((s) => s.bloky.length).length >= MAX_STLPCOV) return [p];
    vlozene = true;
    // Nový stĺpec si miesto ukrojí zo suseda; ostatné v páse sa nepohnú.
    const pol = p.stlpce[i].sirka / 2;
    const stlpce = p.stlpce.map((s, k) => (k === i ? { ...s, sirka: s.bloky.length ? pol : s.sirka } : s));
    stlpce.splice(c.strana === "vlavo" ? i : i + 1, 0, stlpec(pol));
    return [{ ...p, stlpce }];
  });
  return vlozene ? uprac({ pasy }) : r;
}

export const zmenSirky = (r: Rozlozenie, pas: string, sirky: number[]): Rozlozenie => ({
  pasy: r.pasy.map((p) =>
    p.id === pas && p.stlpce.length === sirky.length
      ? { ...p, stlpce: p.stlpce.map((s, i) => ({ ...s, sirka: Math.max(MIN_SIRKA, sirky[i]) })) }
      : p,
  ),
});

/** jedlá bloku v zvolenom poradí; neznáme (nové) idú na koniec */
export function zoradJedla(b: Blok, jedla: Dish[]): Dish[] {
  if (!b.poradieJedal.length) return jedla;
  const m = new Map(b.poradieJedal.map((id, i) => [id, i]));
  return jedla
    .map((d, i) => ({ d, k: m.get(d.id) ?? b.poradieJedal.length + i }))
    .sort((x, y) => x.k - y.k)
    .map((x) => x.d);
}
