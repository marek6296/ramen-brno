"use client";

import { useEffect, useRef, useState } from "react";
import type { Vyber, ZNahladu } from "@/lib/nahlad-spravy";
import { MAX_STLPCOV, MIN_SIRKA, type Ciel } from "@/lib/rozlozenie";

/**
 * Priame ovládanie v náhľade: klik vyberie, ťahanie presúva. Beží v rámiku,
 * takže pozície berie rovno z dosky a nič neprepočítava; na server ani do
 * nastavení nesiaha — len povie editoru, čo klient spravil.
 */

type Ram = { x: number; y: number; w: number; h: number };
type Delic = Ram & { pas: string; i: number };
type Obraz = {
  vyber: Ram | null;
  nad: (Ram & { blok: string }) | null;
  delice: Delic[];
  ciara: Ram | null;
  duch: { x: number; y: number; text: string } | null;
};
const PRAZDNY: Obraz = { vyber: null, nad: null, delice: [], ciara: null, duch: null };

const ram = (e: Element | null | undefined): Ram | null => {
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
};
const koren = () => document.querySelector<HTMLElement>(".polozka--vidno");
const vsetky = (sel: string, z: ParentNode | null = koren()) => [...(z?.querySelectorAll<HTMLElement>(sel) ?? [])];
const podlaId = (atribut: string, id?: string) => vsetky(`[data-${atribut}]`).find((e) => e.getAttribute(`data-${atribut}`) === id);

function prvokVyberu(v: Vyber | null): Element | undefined | null {
  if (!v) return null;
  if (v.druh === "hlavicka") return vsetky("[data-hlavicka], .bs-top")[0];
  if (v.druh === "pas") return vsetky("[data-medium=pas]").find((e) => !e.closest("[data-blok]"));
  if (v.druh !== "blok" || !v.blok) return null;
  const b = podlaId("blok", v.blok);
  const j = v.jedlo && vsetky("[data-jedlo]", b).find((e) => e.dataset.jedlo === v.jedlo);
  return j || b;
}

/** kam by blok padol, keby ho klient teraz pustil, a čiara, ktorá to ukáže */
function najdiCiel(x: number, y: number, tahany: string, m: number): { ciel: Ciel; ciara: Ram } | null {
  const vzdial = (e: HTMLElement, os: "x" | "y") => {
    const r = e.getBoundingClientRect();
    const [p, a, b] = os === "x" ? [x, r.left, r.right] : [y, r.top, r.bottom];
    return p < a ? a - p : p > b ? p - b : 0;
  };
  const najblizsi = (es: HTMLElement[], os: "x" | "y") =>
    es.reduce<HTMLElement | null>((a, b) => (!a || vzdial(b, os) < vzdial(a, os) ? b : a), null);
  const hr = 4 / m;

  const pas = najblizsi(vsetky("[data-pas]"), "y");
  if (!pas) return null;
  const p = pas.getBoundingClientRect();
  const okrajY = Math.min(16 / m, p.height * 0.2);
  for (const kde of ["nad", "pod"] as const) {
    if (kde === "nad" ? y < p.top + okrajY : y > p.bottom - okrajY) {
      return {
        ciel: { druh: "novy-pas", pas: pas.dataset.pas!, kde },
        ciara: { x: p.left, y: (kde === "nad" ? p.top : p.bottom) - hr / 2, w: p.width, h: hr },
      };
    }
  }

  const stlpce = vsetky("[data-stlpec]", pas);
  const s = najblizsi(stlpce, "x");
  if (!s) return null;
  const r = s.getBoundingClientRect();
  const okrajX = Math.min(30 / m, r.width * 0.2);
  if (stlpce.length < MAX_STLPCOV) {
    for (const strana of ["vlavo", "vpravo"] as const) {
      if (strana === "vlavo" ? x < r.left + okrajX : x > r.right - okrajX) {
        return {
          ciel: { druh: "novy-stlpec", stlpec: s.dataset.stlpec!, strana },
          ciara: { x: (strana === "vlavo" ? r.left : r.right) - hr / 2, y: r.top, w: hr, h: r.height },
        };
      }
    }
  }
  const bloky = vsetky("[data-blok]", s).filter((b) => b.dataset.blok !== tahany);
  const pred = bloky.find((b) => {
    const q = b.getBoundingClientRect();
    return y < q.top + q.height / 2;
  });
  const posledny = bloky[bloky.length - 1];
  const cy = pred ? pred.getBoundingClientRect().top : posledny ? posledny.getBoundingClientRect().bottom : r.top;
  return {
    ciel: { druh: "stlpec", stlpec: s.dataset.stlpec!, pred: pred?.dataset.blok ?? null },
    ciara: { x: r.left, y: cy - hr / 2, w: r.width, h: hr },
  };
}

export default function Uchop({ vyber, mierka, posli }: { vyber: Vyber | null; mierka: number; posli: (s: ZNahladu) => void }) {
  const [o, setO] = useState<Obraz>(PRAZDNY);
  const m = Math.max(mierka, 0.05);
  const st = useRef({ vyber, m, nadBlok: "", ciara: null as Ram | null, duch: null as Obraz["duch"] });
  st.current.vyber = vyber;
  st.current.m = m;

  /* Doska sa po zmene ešte dolaďuje (písma, zmenšovanie), preto sa rámčeky
     merajú priebežne. Beží to len v editore, nikdy na televízore. */
  useEffect(() => {
    let id = 0;
    let stary = "";
    const krok = () => {
      const s = st.current;
      const nadEl = podlaId("blok", s.nadBlok);
      const novy: Obraz = {
        vyber: ram(prvokVyberu(s.vyber)),
        nad: nadEl ? { ...ram(nadEl)!, blok: s.nadBlok } : null,
        delice: s.duch ? [] : vsetky("[data-pas]").flatMap((p) =>
          vsetky("[data-stlpec]", p).slice(1).map((e, i) => {
            const r = e.getBoundingClientRect();
            return { pas: p.dataset.pas!, i, x: r.left, y: r.top, w: 0, h: r.height };
          })),
        ciara: s.ciara, duch: s.duch,
      };
      const text = JSON.stringify(novy);
      if (text !== stary) { stary = text; setO(novy); }
      id = requestAnimationFrame(krok);
    };
    id = requestAnimationFrame(krok);
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    type Tah =
      | { typ: "delic"; pas: string; i: number; x: number; sirky: number[]; celok: number }
      | { typ: "blok" | "jedlo" | "nic"; x: number; y: number; blok?: string; jedlo?: string; klik: Vyber | null; bezi: boolean; text: string; vysledok?: () => ZNahladu };
    let t: Tah | null = null;
    const s = st.current;

    const dole = (e: PointerEvent) => {
      if (e.button !== 0) return;
      // bez toho by klávesy (Delete, Ctrl+Z) po kliku ostali v okne editora
      window.focus();
      const el = e.target as HTMLElement;
      const delic = el.closest<HTMLElement>("[data-delic]");
      if (delic) {
        const pas = podlaId("pas", delic.dataset.pas)!;
        const w = vsetky("[data-stlpec]", pas).map((x) => x.getBoundingClientRect().width);
        const celok = w.reduce((a, b) => a + b, 0);
        t = { typ: "delic", pas: delic.dataset.pas!, i: Number(delic.dataset.delic), x: e.clientX, sirky: w.map((x) => (x / celok) * 100), celok };
        e.preventDefault();
        return;
      }
      const uchyt = el.closest<HTMLElement>("[data-uchyt]");
      const b = uchyt ? podlaId("blok", uchyt.dataset.uchyt) : el.closest<HTMLElement>("[data-blok]");
      const jedlo = uchyt ? null : el.closest<HTMLElement>("[data-jedlo]");
      let klik: Vyber | null = null;
      if (b) {
        klik = { druh: "blok", blok: b.dataset.blok, jedlo: jedlo?.dataset.jedlo, cast: uchyt ? undefined : el.closest<HTMLElement>("[data-cast]")?.dataset.cast };
      } else if (el.closest("[data-hlavicka], .bs-top")) klik = { druh: "hlavicka" };
      else if (el.closest("[data-medium=pas]")) klik = { druh: "pas" };
      else if (el.closest("[data-medium=polozka]")) klik = { druh: "medium" };
      else if (el.closest(".bs-board, .bp-doska:not(.bk-doska)")) klik = { druh: "blok" };
      t = {
        typ: jedlo ? "jedlo" : b ? "blok" : "nic", x: e.clientX, y: e.clientY,
        blok: b?.dataset.blok, jedlo: jedlo?.dataset.jedlo, klik, bezi: false,
        text: (jedlo?.querySelector("h3") ?? b?.querySelector("h2, h3"))?.textContent || "Blok",
      };
      if (b) e.preventDefault();
    };

    const hyb = (e: PointerEvent) => {
      if (!t) {
        const el = e.target as HTMLElement;
        const uchyt = el.closest?.<HTMLElement>("[data-uchyt]");
        s.nadBlok = uchyt?.dataset.uchyt ?? el.closest?.<HTMLElement>("[data-blok]")?.dataset.blok ?? "";
        return;
      }
      if (t.typ === "delic") {
        const { sirky, i, celok } = t;
        const spolu = sirky[i] + sirky[i + 1];
        const l = Math.min(spolu - MIN_SIRKA, Math.max(MIN_SIRKA, sirky[i] + ((e.clientX - t.x) / celok) * 100));
        const n = [...sirky];
        n[i] = Math.round(l * 10) / 10;
        n[i + 1] = Math.round((spolu - l) * 10) / 10;
        posli({ typ: "sirky", pas: t.pas, sirky: n });
        return;
      }
      if (t.typ === "nic") return;
      if (!t.bezi && Math.hypot(e.clientX - t.x, e.clientY - t.y) * s.m < 6) return;
      t.bezi = true;
      t.vysledok = undefined;
      s.ciara = null;
      s.duch = { x: e.clientX, y: e.clientY, text: t.text };
      const blok = t.blok!;
      if (t.typ === "blok") {
        const c = najdiCiel(e.clientX, e.clientY, blok, s.m);
        if (!c) return;
        s.ciara = c.ciara;
        t.vysledok = () => ({ typ: "presun", blok, ciel: c.ciel });
        return;
      }
      // jedlo sa presúva len vo svojej kategórii — tú určuje ChoiceQR
      const id = t.jedlo!;
      const jedla = vsetky("[data-jedlo]", podlaId("blok", blok));
      const stred = (j: HTMLElement) => { const r = j.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
      const ciel = jedla.reduce((a, b2) => {
        const d = (j: HTMLElement) => { const [x, y] = stred(j); return Math.hypot(x - e.clientX, y - e.clientY); };
        return d(b2) < d(a) ? b2 : a;
      });
      const r = ciel.getBoundingClientRect();
      const pod = e.clientY > r.top + r.height / 2;
      const hr = 4 / s.m;
      s.ciara = { x: r.left, y: (pod ? r.bottom : r.top) - hr / 2, w: r.width, h: hr };
      t.vysledok = () => {
        const idcka = jedla.map((j) => j.dataset.jedlo!);
        if (ciel.dataset.jedlo === id) return { typ: "jedla", blok, poradie: idcka };
        const bez = idcka.filter((x) => x !== id);
        bez.splice(bez.indexOf(ciel.dataset.jedlo!) + (pod ? 1 : 0), 0, id);
        return { typ: "jedla", blok, poradie: bez };
      };
    };

    const hore = () => {
      const x = t;
      t = null;
      s.ciara = null;
      s.duch = null;
      if (!x || x.typ === "delic") return;
      if (x.bezi) { if (x.vysledok) posli(x.vysledok()); }
      else posli({ typ: "klik", vyber: x.klik });
    };
    const zrus = () => { t = null; s.ciara = null; s.duch = null; };
    const klaves = (e: KeyboardEvent) => {
      const k = (e.metaKey || e.ctrlKey) && e.key === "s" ? "uloz" : (e.metaKey || e.ctrlKey) && e.key === "z" ? "spat"
        : e.key === "Delete" || e.key === "Backspace" ? "zmaz" : null;
      if (e.key === "Escape") { if (t) zrus(); else posli({ typ: "klik", vyber: null }); }
      if (k) { e.preventDefault(); posli({ typ: "klaves", kluc: k }); }
    };
    const von = () => { if (!t) s.nadBlok = ""; };
    window.addEventListener("pointerdown", dole);
    window.addEventListener("pointermove", hyb);
    window.addEventListener("pointerup", hore);
    window.addEventListener("pointercancel", zrus);
    window.addEventListener("keydown", klaves);
    document.documentElement.addEventListener("pointerleave", von);
    return () => {
      window.removeEventListener("pointerdown", dole);
      window.removeEventListener("pointermove", hyb);
      window.removeEventListener("pointerup", hore);
      window.removeEventListener("pointercancel", zrus);
      window.removeEventListener("keydown", klaves);
      document.documentElement.removeEventListener("pointerleave", von);
    };
  }, [posli]);

  const miesto = (r: Ram): React.CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h });
  const uchytPri = o.nad ?? (o.vyber && vyber?.blok ? { ...ram(podlaId("blok", vyber.blok))!, blok: vyber.blok } : null);
  return (
    <div className="uchop" style={{ "--px": `${1 / m}px` } as React.CSSProperties}>
      {o.nad && !o.duch && <div className="uchop__ram uchop__ram--nad" style={miesto(o.nad)} />}
      {o.vyber && <div className="uchop__ram uchop__ram--vyber" style={miesto(o.vyber)} />}
      {o.delice.map((d) => (
        <div className="uchop__delic" key={`${d.pas}-${d.i}`} data-delic={d.i} data-pas={d.pas} title="Potiahni a zmeň šírku"
          style={{ left: d.x, top: d.y, height: d.h }} />
      ))}
      {uchytPri && !o.duch && uchytPri.w > 0 && (
        <div className="uchop__uchyt" data-uchyt={uchytPri.blok} title="Potiahni a presuň celý blok"
          style={{ left: uchytPri.x + uchytPri.w / 2, top: uchytPri.y }}>⠿</div>
      )}
      {o.ciara && <div className="uchop__ciara" style={miesto(o.ciara)} />}
      {o.duch && <div className="uchop__duch" style={{ left: o.duch.x, top: o.duch.y }}>{o.duch.text}</div>}
    </div>
  );
}
