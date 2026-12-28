"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Dish, MenuData } from "@/lib/menu";
import { premenneDosky, type MenuNastavenia } from "@/lib/menu-nastavenia";
import {
  druhBloku, idKategorie, kategorieMenu, ucinneRozlozenie, zoradJedla,
  type Blok, type BlokUkazat, type Stlpec,
} from "@/lib/rozlozenie";
import type { Orientation } from "@/lib/storage/types";
import { BoxVolieb, Hlavicka, Stitky, Zlozky, kanaFor } from "./board-portrait";
import { Pas } from "./tv/[slug]/medium";
import "./board-bloky.css";

/**
 * Doska poskladaná z blokov (`lib/rozlozenie.ts`). Vyzerá ako doska na výšku
 * — požičiava si jej triedy — len miesto a veľkosti určuje klient. Atribúty
 * `data-*` sú pre editor: podľa nich vie, na čo klient v náhľade klikol.
 */

function Jedlo({ d, mena, zvyraznene, en }: { d: Dish; mena: string; zvyraznene: boolean; en: boolean }) {
  const nazovEn = d.nameEn && d.nameEn.toLowerCase() !== d.name.toLowerCase() ? d.nameEn : "";
  return (
    <article
      className={`bp-jedlo bk-jedlo${d.available ? "" : " out"}${zvyraznene ? " bk-jedlo--top" : ""}`}
      data-jedlo={d.id}
    >
      {/* Časti sú tu vždy, aj prázdne: v riadku mriežky majú rovnakú výšku,
          takže popisy začínajú vľavo aj vpravo na tej istej úrovni. */}
      <h3 className="bp-nazov" data-cast="nazvy">{d.name}</h3>
      <div className="bp-cena" data-cast="ceny">{d.price}<small>{mena}</small></div>
      <div className="bp-nazov-en" data-cast="nazvy">{nazovEn}</div>
      <div className="bk-cz" data-cast="popisy"><Zlozky parts={d.parts} className="bp-popis" /></div>
      <div className="bk-en" data-cast="popisy"><Zlozky parts={d.partsEn} className="bp-popis-en" /></div>
      <div className={`bk-detaily${en ? "" : " bk-detaily--bez-en"}`} data-cast="detaily">
        {(d.kcal || d.allergens.length > 0) && (
          <div className="bp-stitky bp-stitky--alg">
            {d.kcal ? <span>{d.kcal} kcal</span> : null}
            {d.allergens.length ? <span>alerg. {d.allergens.join(", ")}</span> : null}
          </div>
        )}
        {d.labels.length > 0 && <div className="bp-stitky"><Stitky labels={d.labels} /></div>}
      </div>
    </article>
  );
}

const CASTI = [".bp-nazov", ".bp-nazov-en", ".bk-cz", ".bk-en"];

/** každá časť jedla v riadku mriežky rovnako vysoká, viď `zarovnajRiadky` v board.tsx */
function zarovnaj(el: HTMLElement) {
  const mriezky = [...el.querySelectorAll<HTMLElement>("[data-riadkov]")];
  const casti = mriezky.flatMap((m) => {
    const riadkov = Number(m.dataset.riadkov);
    const jedla = [...m.querySelectorAll<HTMLElement>("[data-jedlo]")];
    return Array.from({ length: riadkov }, (_, r) => jedla.filter((_, i) => i % riadkov === r));
  }).filter((r) => r.length > 1);
  for (const sel of CASTI) {
    const skupiny = casti.map((r) => r.map((j) => j.querySelector<HTMLElement>(sel)!));
    for (const e of skupiny.flat()) e.style.minHeight = "";
    // najprv všetko odmerať, potom zapísať — jedno prepočítanie stránky, nie desiatky
    const vysky = skupiny.map((s) => Math.max(...s.map((e) => e.getBoundingClientRect().height)));
    skupiny.forEach((s, i) => s.forEach((e) => { e.style.minHeight = `${vysky[i]}px`; }));
  }
}

const MIN = 0.3;
const MAX = 2.8;
/** o koľko smie byť vedľajší stĺpec menší, než sa začne zmenšovať celá doska */
const MIN_STLPEC = 0.7;

/**
 * Najväčšie písmo, pri ktorom sa zmestí VŠETKO. Keď prekáža len úzky vedľajší
 * stĺpec (dlhé prídavky), najprv sa zmenší on sám — kvôli nemu sa nemajú
 * zmenšiť rameny.
 */
function prisposob(el: HTMLElement, mierka: number) {
  // Pri meraní má stĺpec výšku svojho obsahu, inak je roztiahnutý na pás.
  el.classList.add("bk-meram");
  const pasy = [...el.children].filter((c) => c.matches("[data-pas]")) as HTMLElement[];
  const nastav = (e: HTMLElement, k: string, v: number) => e.style.setProperty(k, String(v));
  const sedi = () =>
    el.scrollHeight <= el.clientHeight + 1 &&
    ![...el.querySelectorAll<HTMLElement>(".bk-blok")].some((b) => b.scrollWidth > b.clientWidth + 2);
  const vyska = (s: Element) => (s.firstElementChild as HTMLElement).getBoundingClientRect().height;

  const skus = (f: number) => {
    nastav(el, "--bp-fit", f);
    const stlpce = [...el.querySelectorAll<HTMLElement>("[data-stlpec]")];
    for (const s of stlpce) nastav(s, "--bk-stlpec", 1);
    zarovnaj(el);
    if (sedi()) return true;
    for (const p of pasy) {
      const s = [...p.children] as HTMLElement[];
      if (s.length < 2) continue;
      const hlavny = s.reduce((a, b) =>
        b.querySelectorAll("[data-jedlo]").length > a.querySelectorAll("[data-jedlo]").length ? b : a);
      // jediný pás má k dispozícii celú dosku, nielen výšku hlavného stĺpca
      const strop = Math.max(vyska(hlavny), pasy.length === 1 ? el.clientHeight * 0.97 : 0);
      for (const x of s) {
        if (x === hlavny) continue;
        for (let c = 0.95; c >= MIN_STLPEC && (vyska(x) > strop || x.scrollWidth > x.clientWidth + 2); c -= 0.05) {
          nastav(x, "--bk-stlpec", Math.round(c * 100) / 100);
        }
      }
    }
    return sedi();
  };

  let dole = MIN;
  let hore = MAX;
  if (skus(MAX)) dole = MAX;
  else {
    for (let i = 0; i < 8; i++) {
      const stred = (dole + hore) / 2;
      if (skus(stred)) dole = stred;
      else hore = stred;
    }
  }
  skus(Math.round(dole * mierka * 1000) / 1000);
  el.classList.remove("bk-meram");
}

function Kategoria({ b, menu, n, stlpec }: { b: Blok; menu: MenuData; n: MenuNastavenia; stlpec: Stlpec }) {
  const g = kategorieMenu(menu).find((x) => x.id === idKategorie(b));
  if (!g) return null;
  const vidno = (k: BlokUkazat) => b.ukazat[k] ?? n.ukazat[k];
  const en = vidno("anglictina");
  const jedla = zoradJedla(b, g.dishes)
    .filter((d) => !b.skryteJedla.includes(d.id) && (n.ukazat.vypredane || d.available))
    .map((d): Dish => ({
      ...d,
      nameEn: en ? d.nameEn : undefined,
      parts: vidno("popisy") ? d.parts : [],
      partsEn: vidno("popisy") && en ? d.partsEn : [],
      kcal: vidno("kalorie") ? d.kcal : undefined,
      allergens: vidno("alergeny") ? d.allergens : [],
      labels: vidno("stitky") ? d.labels : [],
    }));
  const stlpcov = Math.min(b.stlpce || (stlpec.sirka >= 45 ? 2 : 1), Math.max(1, jedla.length));
  const riadkov = Math.max(1, Math.ceil(jedla.length / stlpcov));
  const nadpis = b.nadpis || g.name;
  const nadpisEn = en && !b.nadpis && g.nameEn && g.nameEn.trim().toLowerCase() !== g.name.trim().toLowerCase() ? g.nameEn : "";
  return (
    <>
      {!b.bezNadpisu && (
        <div className="bp-nadpis" data-cast="nadpisy">
          <h2>{nadpis}</h2>
          {stlpec.sirka >= 30 && b.zarovnanie === "vlavo" &&
            (nadpisEn ? <span className="bp-en">{nadpisEn}</span>
              : kanaFor(nadpis) && <span className="bp-kana">{kanaFor(nadpis)}</span>)}
        </div>
      )}
      <div
        // dlhá kategória sa rozprestrie na výšku, krátka ostane hore pri nadpise
        className={`bk-mriezka${riadkov > 3 ? " bk-mriezka--rozpre" : ""}`}
        data-riadkov={riadkov}
        style={{ gridTemplateColumns: `repeat(${stlpcov}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${riadkov}, auto)` }}
      >
        {jedla.map((d, i) => (
          <div className={`bk-slot${i >= riadkov ? " bk-slot--dalsi" : ""}${
            i >= riadkov * (stlpcov - 1) ? " bk-slot--posledny" : ""
          }`} key={d.id}>
            <Jedlo d={d} mena={menu.currency} en={en} zvyraznene={b.zvyraznene.includes(d.id)} />
          </div>
        ))}
      </div>
    </>
  );
}

function Obsah(p: { b: Blok; menu: MenuData; n: MenuNastavenia; stlpec: Stlpec; hraj: boolean }) {
  const { b, menu, n, stlpec } = p;
  const en = b.ukazat.anglictina ?? n.ukazat.anglictina;
  switch (druhBloku(b.id)) {
    case "kat":
      return <Kategoria b={b} menu={menu} n={n} stlpec={stlpec} />;
    case "volby":
      return menu.choices.map((g) => (
        <BoxVolieb key={g.id} title={b.nadpis || g.name} titleEn={en ? g.nameEn : undefined}
          groups={[g]} currency={menu.currency} variant="choice" />
      ));
    case "pridavky":
      return (
        <BoxVolieb title={b.nadpis || "PŘÍDAVKY"} titleEn={en ? "Extras — add to any bowl" : undefined}
          groups={menu.extras} currency={menu.currency} siroky={b.stlpce ? b.stlpce > 1 : stlpec.sirka >= 45} />
      );
    case "text":
      return (
        <div className="bk-text" data-cast="text">
          {b.nadpis && <h2>{b.nadpis}</h2>}
          {b.text && <p>{b.text}</p>}
          {!b.nadpis && !b.text && <p className="bk-napoveda">Sem napíš text</p>}
        </div>
      );
    default:
      return (
        <div className="bk-medium" style={{ height: `${b.medium.vyska}cqh` }}>
          {b.medium.mediaPath
            ? <Pas pas={{ ...b.medium, poloha: "hore", podiel: 0 }} hraj={p.hraj} />
            : <p className="bk-napoveda">Vyber video alebo obrázok</p>}
        </div>
      );
  }
}

export default function BoardBloky({
  menu, n, orientacia, hraj,
}: {
  /** celé menu z ChoiceQR — každý blok si z neho vyberie svoje */
  menu: MenuData;
  n: MenuNastavenia;
  orientacia: Orientation;
  hraj: boolean;
}) {
  const r = useMemo(
    () => ucinneRozlozenie(n.rozlozenie ?? { pasy: [] }, menu, orientacia, n.skryte),
    [n, menu, orientacia],
  );
  const ref = useRef<HTMLElement>(null);
  const bg = n.ukazat.textura ? menu.place.background : undefined;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const meraj = () => prisposob(el, n.velkosti.celkovo);
    meraj();
    document.fonts?.ready.then(meraj).catch(() => {});
    let rozmer = `${el.clientWidth}x${el.clientHeight}`;
    const o = new ResizeObserver(() => {
      const teraz = `${el.clientWidth}x${el.clientHeight}`;
      if (teraz === rozmer) return;
      rozmer = teraz;
      meraj();
    });
    o.observe(el);
    return () => o.disconnect();
  }, [r, n, menu]);

  const triedy = [
    "bp-doska bk-doska",
    orientacia === "landscape" && "bk-doska--sirka",
    n.tema === "tmava" && "bp-doska--tmava",
    !n.ukazat.hlavicka && "bp-doska--bez-hlavicky",
  ];
  return (
    <div className={triedy.filter(Boolean).join(" ")} style={premenneDosky(n, "--bp-") as React.CSSProperties} data-bloky="">
      {bg && <div className="bp-doska__pozadie" style={{ backgroundImage: `url(${bg})` }} />}
      <Hlavicka data={menu} n={n} />
      <main className="bp-telo bk-telo" ref={ref}>
        {r.pasy.map((p) => (
          <section className="bk-pas" key={p.id} data-pas={p.id}
            style={{ gridTemplateColumns: p.stlpce.map((s) => `minmax(0, ${s.sirka}fr)`).join(" ") }}>
            {p.stlpce.map((s) => (
              <div className="bk-stlpec" key={s.id} data-stlpec={s.id}>
                <div className="bk-stlpec__obsah">
                  {s.bloky.map((b) => {
                    const v = b.velkosti;
                    const k = (x: "nadpisy" | "nazvy" | "popisy" | "ceny" | "detaily") => n.velkosti[x] * v[x];
                    return (
                      <div
                        className={`bk-blok bk-blok--${druhBloku(b.id)} bk-blok--${b.styl} bk-blok--${b.zarovnanie}${
                          (b.ukazat.anglictina ?? n.ukazat.anglictina) ? "" : " bp-doska--bez-en"
                        }`}
                        key={b.id}
                        data-blok={b.id}
                        style={{
                          "--bk-blok": v.celok, "--bp-k-nadpisy": k("nadpisy"), "--bp-k-nazvy": k("nazvy"),
                          "--bp-k-popisy": k("popisy"), "--bp-k-ceny": k("ceny"), "--bp-k-detaily": k("detaily"),
                        } as React.CSSProperties}
                      >
                        <Obsah b={b} menu={menu} n={n} stlpec={s} hraj={hraj} />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        ))}
      </main>
    </div>
  );
}
