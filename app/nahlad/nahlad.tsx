"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Player from "@/app/tv/[slug]/player";
import { OREZ_POVODNY } from "@/lib/storage/polozka";
import Uchop from "./uchop";
import "./uchop.css";
import type { DoNahladu, StavNahladu, ZNahladu } from "@/lib/nahlad-spravy";

const posli = (s: ZNahladu) => window.parent.postMessage(s, window.location.origin);
const medzi = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

export default function Nahlad({ pociatok }: { pociatok?: StavNahladu }) {
  const [stav, setStav] = useState<StavNahladu | null>(pociatok ?? null);
  const stavRef = useRef(stav);
  stavRef.current = stav;
  const editor = !pociatok;

  useEffect(() => {
    if (!editor) return;
    const prijmi = (e: MessageEvent<DoNahladu>) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      if (e.data?.typ === "stav") setStav(e.data.stav);
    };
    window.addEventListener("message", prijmi);
    posli({ typ: "pripraveny" });
    return () => window.removeEventListener("message", prijmi);
  }, [editor]);

  const onIndex = useCallback((index: number) => posli({ typ: "index", index }), []);

  /* Posun médiom priamo v obraze. Beží tu, nie v editore: rámik je zmenšený
     zvonka, takže súradnice tu sedia s bodmi na televízore a netreba nič
     prepočítavať. */
  useEffect(() => {
    if (!editor) return;
    let tah: null | {
      kde: "polozka" | "pas"; x0: number; y0: number; px: number; py: number;
      zoom: number; volnoX: number; volnoY: number;
    } = null;

    const najdi = (e: Event) => {
      const plocha = (e.target as HTMLElement).closest?.<HTMLElement>("[data-medium]");
      const s = stavRef.current;
      const it = s?.screen.items[s.index];
      const el = plocha?.querySelector<HTMLImageElement | HTMLVideoElement>("img, video");
      if (!plocha || !s || !it || !el || s.hraj || plocha.closest("[data-blok]")) return null;
      const kde = plocha.dataset.medium as "polozka" | "pas";
      const orez = (kde === "pas" ? it.pas?.orez : it.orez) ?? OREZ_POVODNY;
      return { plocha, el, kde, orez };
    };

    const dole = (e: PointerEvent) => {
      const n = najdi(e);
      if (!n) return;
      const w = n.el instanceof HTMLVideoElement ? n.el.videoWidth : n.el.naturalWidth;
      const h = n.el instanceof HTMLVideoElement ? n.el.videoHeight : n.el.naturalHeight;
      if (!w || !h) return;
      const { clientWidth: pw, clientHeight: ph } = n.plocha;
      const k = n.orez.vypln ? Math.max(pw / w, ph / h) : Math.min(pw / w, ph / h);
      // o koľko bodov médium presahuje svoju plochu — toľko sa dá posúvať
      const z = n.orez.zoom;
      const presah = (rozmer: number, plocha: number) =>
        (rozmer * k - plocha) * z + plocha * (z - 1);
      tah = {
        kde: n.kde, x0: e.clientX, y0: e.clientY, px: n.orez.x, py: n.orez.y, zoom: z,
        volnoX: presah(w, pw), volnoY: presah(h, ph),
      };
      e.preventDefault();
    };
    const hyb = (e: PointerEvent) => {
      if (!tah) return;
      const os = (p: number, d: number, volno: number) =>
        volno > 1 ? medzi(p - (d / volno) * 100, 0, 100) : p;
      posli({
        typ: "orez", kde: tah.kde, zoom: tah.zoom,
        x: os(tah.px, e.clientX - tah.x0, tah.volnoX),
        y: os(tah.py, e.clientY - tah.y0, tah.volnoY),
      });
    };
    const hore = () => { tah = null; };
    const koliesko = (e: WheelEvent) => {
      const n = najdi(e);
      if (!n) return;
      e.preventDefault();
      posli({
        typ: "orez", kde: n.kde, x: n.orez.x, y: n.orez.y,
        zoom: medzi(Math.round((n.orez.zoom - Math.sign(e.deltaY) * 0.05) * 100) / 100, 1, 4),
      });
    };
    window.addEventListener("pointerdown", dole);
    window.addEventListener("pointermove", hyb);
    window.addEventListener("pointerup", hore);
    window.addEventListener("pointercancel", hore);
    window.addEventListener("wheel", koliesko, { passive: false });
    return () => {
      window.removeEventListener("pointerdown", dole);
      window.removeEventListener("pointermove", hyb);
      window.removeEventListener("pointerup", hore);
      window.removeEventListener("pointercancel", hore);
      window.removeEventListener("wheel", koliesko);
    };
  }, [editor]);

  if (!stav) return null;
  return (
    <div className={editor && !stav.hraj ? "nahlad-editor" : undefined}>
      <Player
        initial={stav.screen}
        initialSlides={stav.slides}
        nahlad={{ index: stav.index, hraj: stav.hraj, onIndex }}
      />
      {editor && !stav.hraj && <Uchop vyber={stav.vyber} mierka={stav.mierka} posli={posli} />}
    </div>
  );
}
