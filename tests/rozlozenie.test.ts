import { describe, expect, it } from "vitest";
import type { Dish, Group, MenuData } from "@/lib/menu";
import { ocistiNastavenia } from "@/lib/menu-nastavenia";
import {
  MAX_STLPCOV, novyBlok, ocistiRozlozenie, odoberBlok, presunBlok, pridajBlok,
  ucinneRozlozenie, vsetkyBloky, zmenBlok, zoradJedla, type Rozlozenie,
} from "@/lib/rozlozenie";

const g = (id: string, n: number): Group => ({
  id, name: id, dishes: Array.from({ length: n }, (_, i) => ({ id: `${id}${i}`, categoryId: id }) as Dish),
});
const menu = {
  left: [g("chut", 3)], main: { name: "RAMEN", dishes: g("ramen", 8).dishes }, right: [g("deti", 1), g("dezert", 1)],
  choices: [{ id: "n", name: "NUDLE", items: [] }], extras: [{ id: "e", name: "EX", items: [] }],
} as unknown as MenuData;
const tvar = (r: Rozlozenie) => r.pasy.map((p) => p.stlpce.map((s) => s.bloky.map((b) => b.id.replace("kat:", ""))));
const auto = (o: "portrait" | "landscape") => ucinneRozlozenie({ pasy: [] }, menu, o, []);
const stlpec = (r: Rozlozenie, id: string) => r.pasy.flatMap((p) => p.stlpce).find((s) => s.bloky.some((b) => b.id === id))!.id;

describe("voľné rozloženie", () => {
  it("samo sa poskladá ako doterajšie dosky", () => {
    expect(tvar(auto("landscape"))).toEqual([[["chut"], ["ramen"], ["deti", "dezert", "volby", "pridavky"]]]);
    expect(tvar(auto("portrait"))).toEqual([[["chut"]], [["ramen"]], [["deti"], ["dezert"]], [["volby"], ["pridavky"]]]);
  });

  it("presun do stĺpca, vedľa aj do nového pása nič nestratí ani nezdvojí", () => {
    const r = auto("landscape");
    const pred = vsetkyBloky(r).map((b) => b.id).sort();
    const a = presunBlok(r, "kat:dezert", { druh: "stlpec", stlpec: stlpec(r, "kat:chut"), pred: "kat:chut" });
    expect(tvar(a)[0][0]).toEqual(["dezert", "chut"]);
    const b = presunBlok(a, "volby", { druh: "novy-stlpec", stlpec: stlpec(a, "kat:ramen"), strana: "vpravo" });
    expect(tvar(b)[0][2]).toEqual(["volby"]);
    const c = presunBlok(b, "pridavky", { druh: "novy-pas", pas: b.pasy[0].id, kde: "pod" });
    expect(tvar(c)[1]).toEqual([["pridavky"]]);
    for (const x of [a, b, c]) {
      expect(vsetkyBloky(x).map((y) => y.id).sort()).toEqual(pred);
      for (const p of x.pasy) expect(p.stlpce.reduce((s, y) => s + y.sirka, 0)).toBeCloseTo(100, 0);
    }
  });

  it("presun jediného bloku pása nad vlastný pás ho nestratí", () => {
    const r = auto("portrait");
    const x = presunBlok(r, "kat:ramen", { druh: "novy-pas", pas: "p-h", kde: "nad" });
    expect(tvar(x)).toEqual(tvar(r));
  });

  it("plný pás ďalší stĺpec neprijme", () => {
    let r = auto("landscape");
    for (const id of ["kat:deti", "kat:dezert", "volby", "pridavky"]) {
      r = presunBlok(r, id, { druh: "novy-stlpec", stlpec: stlpec(r, "kat:ramen"), strana: "vpravo" });
    }
    expect(r.pasy[0].stlpce.length).toBeLessThanOrEqual(MAX_STLPCOV);
    expect(vsetkyBloky(r)).toHaveLength(6);
  });

  it("nová kategória z ChoiceQR sa ukáže sama, odobraná sa nevráti", () => {
    const r = odoberBlok(auto("portrait"), "kat:dezert");
    expect(JSON.stringify(tvar(ucinneRozlozenie(r, menu, "portrait", ["dezert"])))).not.toContain("dezert");
    expect(JSON.stringify(tvar(ucinneRozlozenie(r, menu, "portrait", [])))).toContain("dezert");
  });

  it("prežije uloženie bez zmeny a nezmysly zahodí", () => {
    const r = pridajBlok(zmenBlok(auto("landscape"), "kat:ramen", { stlpce: 3, zvyraznene: ["ramen1"] }), { ...novyBlok("text"), text: "Wifi" });
    const n = ocistiNastavenia({ rozlozenie: JSON.parse(JSON.stringify(r)) });
    expect(n.rozlozenie).toEqual(r);
    expect(ocistiNastavenia(n)).toEqual(n);
    expect(ocistiRozlozenie({ pasy: [{ stlpce: [{ bloky: [{ id: "zle" }, null] }] }, 5] })).toEqual({ pasy: [] });
    expect(ocistiNastavenia({}).rozlozenie).toBeUndefined();
  });

  it("nové jedlo ide na koniec vlastného poradia", () => {
    const b = { ...novyBlok("kat:ramen"), poradieJedal: ["ramen2", "ramen0"] };
    expect(zoradJedla(b, g("ramen", 4).dishes).map((d) => d.id)).toEqual(["ramen2", "ramen0", "ramen1", "ramen3"]);
  });
});
