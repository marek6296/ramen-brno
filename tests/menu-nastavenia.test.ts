import { describe, expect, it } from "vitest";
import type { Dish, Group, MenuData } from "@/lib/menu";
import { PREDVOLENE, ocistiNastavenia, pouziNastavenia, premenneDosky } from "@/lib/menu-nastavenia";
import { polozkySablony } from "@/lib/sablony";
import { ocistiOrez, ocistiPolozku } from "@/lib/storage/polozka";
import type { PlaylistItem } from "@/lib/storage/types";

const jedlo = (id: string, categoryId: string, x: Partial<Dish> = {}): Dish => ({
  id, categoryId, category: categoryId, name: id, nameEn: `${id} en`, parts: ["a"], partsEn: ["b"],
  price: 1, kcal: 100, allergens: [1], labels: [{ type: "new" }], options: [], available: true, ...x,
});
const skupina = (id: string, n: number): Group => ({
  id, name: id, nameEn: `${id} en`, dishes: Array.from({ length: n }, (_, i) => jedlo(`${id}${i}`, id)),
});
const ramen = skupina("ramen", 8);
const menu: MenuData = {
  updatedAt: "", currency: "Kč", place: { name: "R", opened: true, background: "bg" },
  left: [skupina("chutovky", 3)],
  main: { name: ramen.name, nameEn: ramen.nameEn, dishes: ramen.dishes },
  right: [skupina("detske", 1), skupina("dezert", 1)],
  choices: [], extras: [{ id: "e", name: "Extra", required: false, items: [{ name: "vejce", nameEn: "egg", price: 30 }] }],
};
const s = (x: object) => pouziNastavenia(menu, ocistiNastavenia(x));
const ids = (gs: Group[]) => gs.map((g) => g.id);

describe("nastavenia menu", () => {
  it("bez nastavení menu nezmenia — TV2 vyzerá ako predtým", () => {
    expect(s({})).toEqual(menu);
    expect(premenneDosky(PREDVOLENE, "--")).toEqual({});
  });

  it("skrytá kategória zmizne a ostatné ostanú", () => {
    const m = s({ skryte: ["chutovky"] });
    expect([...ids(m.left), ...ids(m.right)].sort()).toEqual(["detske", "dezert"]);
    expect(m.main?.dishes).toHaveLength(8);
  });

  it("keď sú skryté rameny, stred zaujme najväčšia z ostatných", () => {
    expect(s({ skryte: ["ramen"] }).main?.name).toBe("chutovky");
  });

  it("všetko skryté doska prežije", () => {
    const m = s({ skryte: ["ramen", "chutovky", "detske", "dezert"] });
    expect([m.left, m.main, m.right]).toEqual([[], null, []]);
  });

  it("drží zvolené poradie a novú kategóriu nestratí", () => {
    const m = s({ poradie: ["dezert", "chutovky"] });
    expect([...ids(m.left), ...ids(m.right)]).toEqual(["dezert", "chutovky", "detske"]);
  });

  it("vypnutá angličtina zmizne z jedál, kategórií aj prídavkov", () => {
    const m = s({ ukazat: { anglictina: false } });
    expect(JSON.stringify(m)).not.toContain(" en");
    expect(m.extras[0].items[0].nameEn).toBeUndefined();
  });

  it("nezmysly nahradí predvolenými a veľkosti drží v rozsahu", () => {
    const n = ocistiNastavenia({ tema: "x", velkosti: { nazvy: 99, ceny: "abc", celkovo: 5 }, skryte: "nie" });
    expect(n.tema).toBe("papier");
    expect(n.velkosti).toMatchObject({ nazvy: 1.6, ceny: 1, celkovo: 1 });
    expect(n.skryte).toEqual([]);
  });
});

describe("položka sledu", () => {
  const zaklad: PlaylistItem = {
    id: "1", kind: "video", mediaPath: "v.mp4", durationS: 10, transition: "fade", repeats: 1, slideId: "",
  };

  it("stará položka ostane bez nových polí", () => {
    expect(ocistiPolozku(zaklad)).toEqual(zaklad);
  });

  it("orez, strih aj rýchlosť prechodu prežijú uloženie", () => {
    const orez = { vypln: true, x: 20, y: 80, zoom: 2, od: 1, do: 5, pozadie: "cierna" as const };
    expect(ocistiPolozku({ ...zaklad, orez, prechodMs: 900 })).toEqual({ ...zaklad, orez, prechodMs: 900 });
  });

  it("koniec pred začiatkom video nezasekne", () => {
    expect(ocistiOrez({ od: 5, do: 3 }).do).toBe(0);
  });

  it("každý layout prejde ukladaním bez zmeny", () => {
    for (const o of ["portrait", "landscape"] as const) {
      for (const p of polozkySablony("menu-video", o)) expect(ocistiPolozku(p)).toEqual(p);
    }
  });
});
