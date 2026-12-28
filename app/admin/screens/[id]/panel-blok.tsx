"use client";

import { useEffect, useRef } from "react";
import type { MenuData } from "@/lib/menu";
import type { MenuNastavenia } from "@/lib/menu-nastavenia";
import type { Vyber } from "@/lib/nahlad-spravy";
import {
  BLOK_VELKOSTI, MIN_SIRKA, druhBloku, idKategorie, kategorieMenu, odoberBlok, presunBlok,
  pridajBlok, novyBlok, vsetkyBloky, zmenBlok, zmenSirky, zoradJedla,
  type Blok, type BlokUkazat, type BlokVelkosti, type Ciel, type Rozlozenie,
} from "@/lib/rozlozenie";
import { Posuvnik, Prepinac, Vypinac } from "../../prvky";
import { Orez, Strih, Subor } from "./panely";

export function nazovBloku(b: Pick<Blok, "id" | "nadpis" | "text">, menu: MenuData | null): string {
  if (b.nadpis) return b.nadpis;
  switch (druhBloku(b.id)) {
    case "kat": return (menu && kategorieMenu(menu).find((g) => g.id === idKategorie(b))?.name) ?? "Kategória";
    case "volby": return menu?.choices[0]?.name ?? "Nudle";
    case "pridavky": return "Prídavky";
    case "text": return b.text.slice(0, 24) || "Text";
    default: return "Video alebo obrázok";
  }
}

/** zoznam blokov a ponuka toho, čo sa dá pridať */
export function PanelBloky({ r, n, menu, onVyber, onNastav }: {
  r: Rozlozenie; n: MenuNastavenia; menu: MenuData;
  onVyber: (id: string) => void;
  onNastav: (z: Partial<MenuNastavenia>) => void;
}) {
  const mam = new Set(vsetkyBloky(r).map((b) => b.id));
  const ponuka = [
    ...kategorieMenu(menu).map((g) => ({ id: `kat:${g.id}`, popis: g.name })),
    ...(menu.choices.length ? [{ id: "volby", popis: menu.choices[0].name }] : []),
    ...(menu.extras.length ? [{ id: "pridavky", popis: "Prídavky" }] : []),
  ].filter((x) => !mam.has(x.id));
  const pridaj = (id: string) => {
    const b = novyBlok(id);
    const skryte = n.skryte.filter((x) => x !== (idKategorie(b) ?? b.id));
    onNastav({ rozlozenie: pridajBlok(r, b), skryte });
    onVyber(b.id);
  };
  return (
    <section>
      <h3>Rozloženie</h3>
      <p className="ticho">Klikni v náhľade na čokoľvek a uprav to. Sekciu presunieš potiahnutím za nadpis alebo oranžový úchyt, jedlo potiahnutím priamo.</p>
      <ul className="bloky">
        {r.pasy.map((p) => (
          <li key={p.id}>
            {p.stlpce.map((s) => (
              <div key={s.id} style={{ flex: s.sirka }}>
                {s.bloky.map((b) => (
                  <button type="button" key={b.id} onClick={() => onVyber(b.id)}>{nazovBloku(b, menu)}</button>
                ))}
              </div>
            ))}
          </li>
        ))}
      </ul>
      <span className="prvok__popis">Pridať blok</span>
      <div className="pridat-blok">
        {ponuka.map((x) => <button type="button" key={x.id} onClick={() => pridaj(x.id)}>+ {x.popis}</button>)}
        <button type="button" onClick={() => pridaj("text")}>+ Text</button>
        <button type="button" onClick={() => pridaj("medium")}>+ Video alebo obrázok</button>
      </div>
    </section>
  );
}

const VELKOSTI: { k: keyof BlokVelkosti; popis: string; kde: string[] }[] = [
  { k: "celok", popis: "Celý blok", kde: ["kat", "volby", "pridavky", "text"] },
  { k: "nadpisy", popis: "Nadpis", kde: ["kat", "text"] },
  { k: "nazvy", popis: "Názvy jedál", kde: ["kat"] },
  { k: "popisy", popis: "Popisy", kde: ["kat"] },
  { k: "ceny", popis: "Ceny", kde: ["kat"] },
  { k: "detaily", popis: "Alergény a štítky", kde: ["kat"] },
];
const UKAZAT: { k: BlokUkazat; popis: string }[] = [
  { k: "popisy", popis: "Popisy" }, { k: "anglictina", popis: "Angličtina" },
  { k: "stitky", popis: "Štítky" }, { k: "kalorie", popis: "Kalórie" }, { k: "alergeny", popis: "Alergény" },
];

export function PanelBlok({ vyber, r, n, menu, onVyber, onNastav, onSubor }: {
  vyber: Vyber; r: Rozlozenie; n: MenuNastavenia; menu: MenuData;
  onVyber: (v: Vyber | null) => void;
  onNastav: (z: Partial<MenuNastavenia>) => void;
  onSubor: () => void;
}) {
  const id = vyber.blok!;
  const telo = useRef<HTMLDivElement>(null);
  /* Klik na text v náhľade otvorí rovno jeho nastavenie. */
  useEffect(() => {
    const ciel = vyber.cast === "text" ? "text" : vyber.jedlo && !vyber.cast ? "jedlo" : vyber.cast;
    const e = ciel ? telo.current?.querySelector<HTMLElement>(`[data-pre="${ciel}"]`) : null;
    if (!e) return;
    e.scrollIntoView({ block: matchMedia("(max-width: 64rem)").matches ? "start" : "center" });
    e.classList.add("zvyraznene");
    const t = setTimeout(() => e.classList.remove("zvyraznene"), 1400);
    return () => { clearTimeout(t); e.classList.remove("zvyraznene"); };
  }, [vyber]);

  const b = vsetkyBloky(r).find((x) => x.id === id);
  if (!b) return null;
  const druh = druhBloku(id);
  const z = (x: Partial<Blok>) => onNastav({ rozlozenie: zmenBlok(r, id, x) });
  const presun = (c: Ciel) => onNastav({ rozlozenie: presunBlok(r, id, c) });

  const pi = r.pasy.findIndex((p) => p.stlpce.some((s) => s.bloky.some((x) => x.id === id)));
  const pas = r.pasy[pi];
  const si = pas.stlpce.findIndex((s) => s.bloky.some((x) => x.id === id));
  const stlpec = pas.stlpce[si];
  const bi = stlpec.bloky.findIndex((x) => x.id === id);
  const sam = pas.stlpce.length === 1 && stlpec.bloky.length === 1;

  const vyssie = bi > 0 ? () => presun({ druh: "stlpec", stlpec: stlpec.id, pred: stlpec.bloky[bi - 1].id })
    : !sam ? () => presun({ druh: "novy-pas", pas: pas.id, kde: "nad" })
    : pi > 0 ? () => presun({ druh: "novy-pas", pas: r.pasy[pi - 1].id, kde: "nad" }) : null;
  const nizsie = bi < stlpec.bloky.length - 1
    ? () => presun({ druh: "stlpec", stlpec: stlpec.id, pred: stlpec.bloky[bi + 2]?.id ?? null })
    : !sam ? () => presun({ druh: "novy-pas", pas: pas.id, kde: "pod" })
    : pi < r.pasy.length - 1 ? () => presun({ druh: "novy-pas", pas: r.pasy[pi + 1].id, kde: "pod" }) : null;
  const vedla = (o: -1 | 1) => {
    const s = pas.stlpce[si + o];
    if (s) return () => presun({ druh: "stlpec", stlpec: s.id, pred: null });
    if (stlpec.bloky.length > 1) return () => presun({ druh: "novy-stlpec", stlpec: stlpec.id, strana: o < 0 ? "vlavo" : "vpravo" });
    return null;
  };

  const g = druh === "kat" ? kategorieMenu(menu).find((x) => x.id === idKategorie(b)) : undefined;
  const jedla = g ? zoradJedla(b, g.dishes) : [];
  const jedlo = jedla.find((d) => d.id === vyber.jedlo);
  const posunJedlo = (i: number, o: number) => {
    const p = jedla.map((d) => d.id);
    [p[i], p[i + o]] = [p[i + o], p[i]];
    z({ poradieJedal: p });
  };
  const prepni = (zoznam: string[], x: string) => (zoznam.includes(x) ? zoznam.filter((y) => y !== x) : [...zoznam, x]);
  const zmaz = () => {
    const kluc = idKategorie(b) ?? (druh === "volby" || druh === "pridavky" ? druh : null);
    onNastav({ rozlozenie: odoberBlok(r, id), skryte: kluc ? [...n.skryte.filter((x) => x !== kluc), kluc] : n.skryte });
    onVyber(null);
  };

  return (
    <div ref={telo}>
      <div className="vybrane">
        <button type="button" className="tl tl--ticho" onClick={() => onVyber(null)}>Celé menu</button>
        <h3>{nazovBloku(b, menu)}</h3>
      </div>

      {jedlo && (
        <section className="jedlo-karta" data-pre="jedlo">
          <h3>{jedlo.name}</h3>
          <Vypinac popis="Zobraziť na tejto TV" zapnute={!b.skryteJedla.includes(jedlo.id)} onZmena={() => z({ skryteJedla: prepni(b.skryteJedla, jedlo.id) })} />
          <Vypinac popis="Zvýrazniť rámčekom" zapnute={b.zvyraznene.includes(jedlo.id)} onZmena={() => z({ zvyraznene: prepni(b.zvyraznene, jedlo.id) })} />
          <p className="ticho">Názov, popis a cenu zmeníš v ChoiceQR.</p>
        </section>
      )}

      {druh === "text" && (
        <section data-pre="text">
          <h3>Text</h3>
          <label className="prvok"><span className="prvok__popis">Nadpis</span>
            <input type="text" maxLength={60} value={b.nadpis} onChange={(e) => z({ nadpis: e.target.value })} /></label>
          <label className="prvok"><span className="prvok__popis">Text pod nadpisom</span>
            <textarea rows={4} maxLength={600} value={b.text} onChange={(e) => z({ text: e.target.value })} /></label>
        </section>
      )}

      {druh === "medium" && (
        <section>
          <h3>Súbor</h3>
          <Subor kind={b.medium.kind} src={b.medium.mediaPath} onVymen={onSubor} />
          <Posuvnik popis="Výška" hodnota={b.medium.vyska} min={5} max={80} text={`${b.medium.vyska} %`} onZmena={(vyska) => z({ medium: { ...b.medium, vyska } })} />
          {b.medium.mediaPath && (
            <>
              {b.medium.kind === "video" && <Strih src={b.medium.mediaPath} orez={b.medium.orez} onZmena={(orez) => z({ medium: { ...b.medium, orez } })} />}
              <Orez orez={b.medium.orez} bezTahania onZmena={(orez) => z({ medium: { ...b.medium, orez } })} />
            </>
          )}
        </section>
      )}

      {druh !== "medium" && (
        <section>
          <h3>Veľkosť v tomto bloku</h3>
          {VELKOSTI.filter((v) => v.kde.includes(druh)).map((v) => (
            <div key={v.k} data-pre={v.k}>
              <Posuvnik popis={v.popis} hodnota={b.velkosti[v.k]} min={0.5} max={2.5} krok={0.05}
                text={`${Math.round(b.velkosti[v.k] * 100)} %`}
                onZmena={(x) => z({ velkosti: { ...b.velkosti, [v.k]: x } })} />
            </div>
          ))}
          {druh === "text" && (
            <Posuvnik popis="Text pod nadpisom" hodnota={b.velkosti.popisy} min={0.5} max={2.5} krok={0.05}
              text={`${Math.round(b.velkosti.popisy * 100)} %`} onZmena={(popisy) => z({ velkosti: { ...b.velkosti, popisy } })} />
          )}
          <button type="button" className="tl tl--ticho" onClick={() => z({ velkosti: BLOK_VELKOSTI })}>Pôvodné veľkosti</button>
        </section>
      )}

      {g && (
        <section>
          <h3>Jedlá</h3>
          <ul className="kategorie">
            {jedla.map((d, i) => (
              <li key={d.id}>
                <Vypinac popis={d.name} zapnute={!b.skryteJedla.includes(d.id)} onZmena={() => z({ skryteJedla: prepni(b.skryteJedla, d.id) })} />
                <button type="button" className="ikona" aria-label={`${d.name} skôr`} disabled={i === 0} onClick={() => posunJedlo(i, -1)}>↑</button>
                <button type="button" className="ikona" aria-label={`${d.name} neskôr`} disabled={i === jedla.length - 1} onClick={() => posunJedlo(i, 1)}>↓</button>
              </li>
            ))}
          </ul>
          {b.poradieJedal.length > 0 && (
            <button type="button" className="tl tl--ticho" onClick={() => z({ poradieJedal: [] })}>Poradie ako v ChoiceQR</button>
          )}
        </section>
      )}

      {g && (
        <section>
          <h3>Čo ukázať pri jedlách</h3>
          <div className="vypinace">
            {UKAZAT.map((u) => (
              <Vypinac key={u.k} popis={u.popis} zapnute={b.ukazat[u.k] ?? n.ukazat[u.k]} onZmena={(v) => z({ ukazat: { ...b.ukazat, [u.k]: v } })} />
            ))}
            <Vypinac popis="Nadpis" zapnute={!b.bezNadpisu} onZmena={(v) => z({ bezNadpisu: !v })} />
          </div>
        </section>
      )}

      {druh !== "medium" && (
        <section>
          <h3>Vzhľad bloku</h3>
          {druh !== "text" && (
            <label className="prvok"><span className="prvok__popis">Vlastný nadpis</span>
              <input type="text" maxLength={60} value={b.nadpis} placeholder={nazovBloku({ ...b, nadpis: "" }, menu)} onChange={(e) => z({ nadpis: e.target.value })} /></label>
          )}
          {(g || druh === "pridavky") && (
            <Prepinac popis="Položky v stĺpcoch" hodnota={String(b.stlpce)}
              moznosti={[{ hodnota: "0", popis: "Samo" }, { hodnota: "1", popis: "1" }, { hodnota: "2", popis: "2" }, ...(g ? [{ hodnota: "3", popis: "3" }, { hodnota: "4", popis: "4" }] : [])]}
              onZmena={(v) => z({ stlpce: Number(v) })} />
          )}
          {(g || druh === "text") && (
            <>
              <Prepinac popis={druh === "text" ? "Zarovnanie" : "Zarovnanie nadpisu"} hodnota={b.zarovnanie}
                moznosti={[{ hodnota: "vlavo", popis: "Vľavo" }, { hodnota: "stred", popis: "Stred" }, { hodnota: "vpravo", popis: "Vpravo" }]}
                onZmena={(zarovnanie) => z({ zarovnanie })} />
              <Prepinac popis="Podklad" hodnota={b.styl}
                moznosti={[{ hodnota: "ziadny", popis: "Žiadny" }, { hodnota: "ram", popis: "Rámček" }, { hodnota: "vypln", popis: "Farebný" }]}
                onZmena={(styl) => z({ styl })} />
            </>
          )}
        </section>
      )}

      <section>
        <h3>Miesto na obrazovke</h3>
        <div className="smery">
          {([["Vyššie", "↑", vyssie], ["Nižšie", "↓", nizsie], ["Doľava", "←", vedla(-1)], ["Doprava", "→", vedla(1)]] as const).map(([t, s, f]) => (
            <button type="button" className="tl tl--ticho" key={t} disabled={!f} onClick={() => f?.()}><span aria-hidden="true">{s}</span>{t}</button>
          ))}
        </div>
        {pas.stlpce.length > 1 && (
          <Posuvnik popis="Šírka stĺpca" hodnota={Math.round(stlpec.sirka)} min={MIN_SIRKA}
            max={100 - MIN_SIRKA * (pas.stlpce.length - 1)} text={`${Math.round(stlpec.sirka)} %`}
            onZmena={(v) => {
              const zvysok = 100 - stlpec.sirka;
              onNastav({ rozlozenie: zmenSirky(r, pas.id, pas.stlpce.map((s, i) => (i === si ? v : (s.sirka / zvysok) * (100 - v)))) });
            }} />
        )}
        <button type="button" className="tl tl--zle" onClick={zmaz}>Odobrať z tejto TV</button>
      </section>
    </div>
  );
}
