"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { MediaFile } from "@/lib/media-typy";
import type { MenuData } from "@/lib/menu";
import { ocistiNastavenia, type MenuNastavenia } from "@/lib/menu-nastavenia";
import type { DoNahladu, StavNahladu, Vyber, ZNahladu } from "@/lib/nahlad-spravy";
import { presunBlok, ucinneRozlozenie, vsetkyBloky, zmenBlok, zmenSirky } from "@/lib/rozlozenie";
import { novyId, polozkaMenu } from "@/lib/sablony";
import type { Slide } from "@/lib/slides/types";
import { OREZ_NOVY, OREZ_POVODNY } from "@/lib/storage/polozka";
import type { Orientation, PlaylistItem, Rotation, Screen } from "@/lib/storage/types";
import { Prepinac } from "../../prvky";
import Ramik from "../../ramik";
import Kniznica, { Miniatura, citatelnyNazov } from "./kniznica";
import { PanelBlok, PanelBloky } from "./panel-blok";
import { PanelObsah, PanelPrechod, PanelVzhlad } from "./panely";
import "../../studio.css";

/** všetko, čo sa ukladá — jeden objekt, aby fungoval krok späť */
type Navrh = Pick<Screen, "name" | "orientation" | "rotation" | "items">;
type Karta = "obsah" | "vzhlad" | "prechod" | "tv";

const KARTY: { hodnota: Karta; popis: string }[] = [
  { hodnota: "obsah", popis: "Obsah" },
  { hodnota: "vzhlad", popis: "Vzhľad" },
  { hodnota: "prechod", popis: "Prechod" },
  { hodnota: "tv", popis: "TV" },
];

/** cesta k prvej zmenenej hodnote, napr. `menu.velkosti.nazvy` */
function rozdiel(a: unknown, b: unknown): string {
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return "";
  const [x, y] = [a, b] as Record<string, unknown>[];
  const k = Object.keys({ ...x, ...y }).find((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k]));
  return k ? `${k}.${rozdiel(x[k], y[k])}` : "";
}

export default function Editor({
  screen, slidy, media: mediaZoServera, mediaDostupne,
}: {
  screen: Screen;
  slidy: Slide[];
  media: MediaFile[];
  mediaDostupne: boolean;
}) {
  const [navrh, setNavrh] = useState<Navrh>({
    name: screen.name, orientation: screen.orientation, rotation: screen.rotation, items: screen.items,
  });
  const { items, orientation } = navrh;
  const [vybrany, setVybrany] = useState(0);
  const [karta, setKarta] = useState<Karta>(screen.items.length ? "obsah" : "tv");
  const [hraj, setHraj] = useState(false);
  const [media, setMedia] = useState(mediaZoServera);
  const [menu, setMenu] = useState<MenuData | null>(null);
  const [okno, setOkno] = useState<"" | "sled" | "polozka" | "pas" | "blok">("");
  /** čo klient vybral v náhľade */
  const [cast, setCast] = useState<Vyber | null>(null);
  const [mierka, setMierka] = useState(1);
  const it = items[vybrany] as PlaylistItem | undefined;
  const vybranyRef = useRef(vybrany);
  vybranyRef.current = vybrany;

  /* ---- zmeny a krok späť ---- */

  const historia = useRef<Navrh[]>([]);
  const poslednaZmena = useRef({ kluc: "", cas: 0 });
  const [maSpat, setMaSpat] = useState(false);
  const navrhRef = useRef(navrh);
  navrhRef.current = navrh;

  /** `kluc` spája rýchle zmeny toho istého (ťahanie posuvníka) do jedného kroku */
  const zmen = useCallback((f: (n: Navrh) => Navrh, kluc = "") => {
    const teraz = Date.now();
    const p = poslednaZmena.current;
    if (!kluc || p.kluc !== kluc || teraz - p.cas > 800) {
      historia.current = [...historia.current.slice(-49), navrhRef.current];
      setMaSpat(true);
    }
    poslednaZmena.current = { kluc, cas: teraz };
    const novy = f(navrhRef.current);
    navrhRef.current = novy;
    setNavrh(novy);
  }, []);

  const spat = useCallback(() => {
    const n = historia.current.pop();
    if (!n) return;
    poslednaZmena.current = { kluc: "", cas: 0 };
    setMaSpat(historia.current.length > 0);
    setNavrh(n);
    setVybrany((i) => Math.max(0, Math.min(i, n.items.length - 1)));
  }, []);

  const zmenPolozku = useCallback(
    (index: number, z: Partial<PlaylistItem>) => {
      const id = navrhRef.current.items[index]?.id;
      if (!id) return;
      setHraj(false);
      zmen(
        (n) => ({ ...n, items: n.items.map((x) => (x.id === id ? { ...x, ...z } : x)) }),
        `${id}:${rozdiel(navrhRef.current.items[index], { ...navrhRef.current.items[index], ...z })}`,
      );
    },
    [zmen],
  );
  const zmenIt = useCallback((z: Partial<PlaylistItem>) => zmenPolozku(vybrany, z), [zmenPolozku, vybrany]);

  /* ---- rozloženie z blokov ---- */

  /** nastavenia menu položky a rozloženie, ktoré sa naozaj kreslí */
  const rozloz = useCallback((p: PlaylistItem | undefined, n: Navrh, m: MenuData | null) => {
    if (p?.kind !== "menu" || !m) return null;
    const nastavenia = ocistiNastavenia(p.menu, screen.menuPhotos);
    if (!nastavenia.rozlozenie) return null;
    return { nastavenia, r: ucinneRozlozenie(nastavenia.rozlozenie, m, n.orientation, nastavenia.skryte) };
  }, [screen.menuPhotos]);
  const bloky = useMemo(() => rozloz(it, navrh, menu), [rozloz, it, navrh, menu]);
  const menuRef = useRef(menu);
  menuRef.current = menu;

  const zmenMenu = useCallback((z: Partial<MenuNastavenia>) => {
    const p = navrhRef.current.items[vybranyRef.current];
    if (p?.kind === "menu") zmenPolozku(vybranyRef.current, { menu: { ...ocistiNastavenia(p.menu, screen.menuPhotos), ...z } });
  }, [zmenPolozku, screen.menuPhotos]);

  function odoberVybrany() {
    const b = bloky && cast?.blok ? vsetkyBloky(bloky.r).find((x) => x.id === cast.blok) : null;
    if (!b || !bloky) return;
    const kluc = b.id.startsWith("kat:") ? b.id.slice(4) : /^(volby|pridavky)$/.test(b.id) ? b.id : null;
    zmenMenu({
      rozlozenie: { pasy: bloky.r.pasy.map((p) => ({ ...p, stlpce: p.stlpce.map((s) => ({ ...s, bloky: s.bloky.filter((x) => x.id !== b.id) })) })) },
      ...(kluc ? { skryte: [...bloky.nastavenia.skryte, kluc] } : {}),
    });
    setCast(null);
  }

  /* ---- ukladanie ---- */

  const [ulozeny, setUlozeny] = useState(() => JSON.stringify(navrh));
  const [stav, setStav] = useState<"" | "uklada" | "hotovo">("");
  const [chyba, setChyba] = useState("");
  const neulozene = JSON.stringify(navrh) !== ulozeny;

  const uloz = useCallback(async () => {
    const posielane = navrhRef.current;
    if (!posielane.name.trim()) return setChyba("TV potrebuje názov");
    setStav("uklada");
    setChyba("");
    try {
      const r = await fetch(`/api/admin/screens/${screen.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(posielane),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error);
      setUlozeny(JSON.stringify(posielane));
      setStav("hotovo");
    } catch (e) {
      setStav("");
      setChyba((e as Error).message || "Uloženie zlyhalo, skús to znova");
    }
  }, [screen.id]);

  useEffect(() => {
    const klaves = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === "s") { e.preventDefault(); uloz(); }
      // v textovom poli patrí krok späť písaniu, nie editoru
      const pole = e.target as HTMLElement;
      const pise = pole.matches?.("input[type=text], input[type=number]");
      if (e.key === "z" && !e.shiftKey && !pise) { e.preventDefault(); spat(); }
    };
    window.addEventListener("keydown", klaves);
    return () => window.removeEventListener("keydown", klaves);
  }, [uloz, spat]);

  useEffect(() => {
    if (!neulozene) return;
    const varuj = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", varuj);
    return () => window.removeEventListener("beforeunload", varuj);
  }, [neulozene]);

  /* ---- menu z ChoiceQR kvôli zoznamu kategórií ---- */

  useEffect(() => {
    fetch("/api/menu").then((r) => (r.ok ? r.json() : null)).then(setMenu).catch(() => {});
  }, []);

  /* ---- náhľad ---- */

  const ram = useRef<HTMLIFrameElement>(null);
  const slidyPodlaId = useMemo(() => Object.fromEntries(slidy.map((s) => [s.id, s])), [slidy]);
  /** ukážka prechodu: na chvíľu sa ukáže susedná položka a z nej sa prejde späť */
  const [zoSuseda, setZoSuseda] = useState<number | null>(null);

  const stavNahladu = useMemo<StavNahladu>(
    () => ({
      screen: {
        ...screen, ...navrh,
        // sused nabehne bez vlastného prechodu, nech vidno len ten skúšaný
        items: zoSuseda === null ? items : items.map((x, i) => (i === zoSuseda ? { ...x, transition: "none" } : x)),
      },
      slides: slidyPodlaId,
      index: zoSuseda ?? vybrany,
      hraj,
      vyber: cast,
      mierka,
    }),
    [screen, navrh, items, slidyPodlaId, vybrany, hraj, zoSuseda, cast, mierka],
  );
  const stavRef = useRef(stavNahladu);
  stavRef.current = stavNahladu;
  const posli = useCallback(() => {
    const s: DoNahladu = { typ: "stav", stav: stavRef.current };
    ram.current?.contentWindow?.postMessage(s, window.location.origin);
  }, []);
  useEffect(posli, [posli, stavNahladu]);

  useEffect(() => {
    const prijmi = (e: MessageEvent<ZNahladu>) => {
      if (e.origin !== window.location.origin || e.source !== ram.current?.contentWindow) return;
      const s = e.data;
      if (s.typ === "pripraveny") posli();
      if (s.typ === "index" && stavRef.current.hraj) setVybrany(s.index);
      if (s.typ === "klik") {
        const v = s.vyber;
        setCast(v);
        if (!v) return;
        if (v.druh === "hlavicka" || v.druh === "medium") setKarta("vzhlad");
        else setKarta("obsah");
        const kam = v.druh === "hlavicka" ? "hlavicka" : v.druh === "pas" ? "pas-media" : v.druh === "blok" && !v.blok ? "zapnut-bloky" : "";
        if (kam) {
          setTimeout(() => {
            const el = document.getElementById(kam);
            el?.scrollIntoView({ block: matchMedia("(max-width: 64rem)").matches ? "start" : "center" });
            el?.classList.add("zvyraznene");
            setTimeout(() => el?.classList.remove("zvyraznene"), 1400);
          }, 60);
        }
      }
      if (s.typ === "presun" || s.typ === "jedla" || s.typ === "sirky") {
        const n = navrhRef.current;
        const x = rozloz(n.items[vybranyRef.current], n, menuRef.current);
        if (!x) return;
        const r = s.typ === "presun" ? presunBlok(x.r, s.blok, s.ciel)
          : s.typ === "sirky" ? zmenSirky(x.r, s.pas, s.sirky)
          : zmenBlok(x.r, s.blok, { poradieJedal: [...s.poradie, ...(vsetkyBloky(x.r).find((b) => b.id === s.blok)?.skryteJedla ?? []).filter((y) => !s.poradie.includes(y))] });
        if (r === x.r) return;
        zmenMenu({ rozlozenie: r });
        if (s.typ === "presun") { setCast({ druh: "blok", blok: s.blok }); setKarta("obsah"); }
      }
      if (s.typ === "klaves") klavesyRef.current[s.kluc]();
      if (s.typ === "orez") {
        const i = stavRef.current.index;
        const p = navrhRef.current.items[i];
        if (!p) return;
        const { x, y, zoom } = s;
        if (s.kde === "pas" && p.pas) zmenPolozku(i, { pas: { ...p.pas, orez: { ...p.pas.orez, x, y, zoom } } });
        if (s.kde === "polozka") zmenPolozku(i, { orez: { ...(p.orez ?? OREZ_POVODNY), x, y, zoom } });
      }
    };
    window.addEventListener("message", prijmi);
    return () => window.removeEventListener("message", prijmi);
  }, [posli, zmenPolozku, rozloz, zmenMenu]);

  const klavesyRef = useRef({ uloz: () => {}, spat: () => {}, zmaz: () => {} });
  klavesyRef.current = { uloz, spat, zmaz: odoberVybrany };

  const casovac = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (casovac.current) clearTimeout(casovac.current); }, []);
  function ukazPrechod() {
    if (navrhRef.current.items.length < 2) return;
    setHraj(false);
    setZoSuseda(vybrany === 0 ? navrhRef.current.items.length - 1 : vybrany - 1);
    if (casovac.current) clearTimeout(casovac.current);
    casovac.current = setTimeout(() => setZoSuseda(null), 700);
  }

  /* ---- sled ---- */

  function vyber(i: number) {
    setCast(null);
    setHraj(false);
    setZoSuseda(null);
    setVybrany(i);
    if (karta === "tv") setKarta("obsah");
  }
  function pridaj(p: PlaylistItem) {
    setHraj(false);
    zmen((n) => ({ ...n, items: [...n.items, p] }));
    setVybrany(navrhRef.current.items.length - 1);
    setCast(null);
    setKarta("obsah");
    setOkno("");
  }
  function odober(i: number) {
    zmen((n) => ({ ...n, items: n.items.filter((_, k) => k !== i) }));
    setVybrany((v) => Math.max(0, Math.min(v > i ? v - 1 : v, navrhRef.current.items.length - 1)));
  }
  function presun(od: number, na: number) {
    if (na < 0 || na >= items.length || od === na) return;
    zmen((n) => {
      const z = [...n.items];
      z.splice(na, 0, ...z.splice(od, 1));
      return { ...n, items: z };
    });
    setVybrany(na);
  }

  function vybralMedium(m: MediaFile) {
    if (okno === "sled") {
      return pridaj({
        id: novyId(), kind: m.kind, mediaPath: m.url, durationS: 10,
        transition: "fade", repeats: 1, slideId: "", orez: OREZ_NOVY,
      });
    }
    // nový súbor má inú dĺžku aj pomer strán, starý strih a posun by nesedeli
    if (okno === "polozka") zmenIt({ kind: m.kind, mediaPath: m.url, orez: OREZ_NOVY });
    if (okno === "blok" && bloky && cast?.blok) {
      const b = vsetkyBloky(bloky.r).find((x) => x.id === cast.blok);
      if (b) zmenMenu({ rozlozenie: zmenBlok(bloky.r, b.id, { medium: { ...b.medium, kind: m.kind, mediaPath: m.url, orez: OREZ_NOVY } }) });
    }
    if (okno === "pas" && it?.pas) {
      zmenIt({ pas: { ...it.pas, kind: m.kind, mediaPath: m.url, orez: OREZ_NOVY } });
    }
    setOkno("");
  }

  /* Ťahanie dlaždíc sledu. Pointer events, nie HTML5 drag — ten na dotyku
     nefunguje. Dlaždice sú rovnako široké, takže cieľ je obyčajný podiel. */
  const pas = useRef<HTMLOListElement>(null);
  const [tah, setTah] = useState<{ od: number; na: number; dx: number; krok: number } | null>(null);
  const start = useRef(0);
  function zacni(e: React.PointerEvent<HTMLElement>, i: number) {
    if (e.button !== 0 || items.length < 2) return;
    const d = pas.current!.children;
    start.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
    setTah({ od: i, na: i, dx: 0, krok: d[1].getBoundingClientRect().left - d[0].getBoundingClientRect().left });
  }
  function hyb(e: React.PointerEvent) {
    const dx = e.clientX - start.current;
    setTah((t) => t && { ...t, dx, na: Math.min(items.length - 1, Math.max(0, t.od + Math.round(dx / t.krok))) });
  }
  function pusti(uloz: boolean) {
    if (tah && uloz) presun(tah.od, tah.na);
    setTah(null);
  }
  const posunutie = (i: number) => {
    if (!tah) return undefined;
    if (i === tah.od) return `translateX(${tah.dx}px)`;
    if (i > tah.od && i <= tah.na) return `translateX(${-tah.krok}px)`;
    if (i < tah.od && i >= tah.na) return `translateX(${tah.krok}px)`;
    return "translateX(0)";
  };

  const nazov = (p: PlaylistItem) =>
    p.kind === "menu" ? "Menu"
    : p.kind === "slide" ? (slidyPodlaId[p.slideId]?.name ?? "Zmazaný slide")
    : citatelnyNazov(p.mediaPath);
  const trvanie = (p: PlaylistItem) =>
    items.length < 2 ? "stále" : p.kind === "video" ? `${p.repeats}× prehrať` : `${p.durationS} s`;

  const [adresa, setAdresa] = useState(`/tv/${screen.slug}`);
  const [skopirovane, setSkopirovane] = useState(false);
  useEffect(() => setAdresa(`${location.origin}/tv/${screen.slug}`), [screen.slug]);
  async function kopiruj() {
    await navigator.clipboard?.writeText(adresa).catch(() => {});
    setSkopirovane(true);
    setTimeout(() => setSkopirovane(false), 2000);
  }

  return (
    <div className="siroky studio">
      <header className="studio__lista">
        <Link className="tl tl--tmave" href="/admin"
          onClick={(e) => { if (neulozene && !confirm("Zmeny nie sú uložené. Odísť bez uloženia?")) e.preventDefault(); }}>
          Späť
        </Link>
        <h1>{navrh.name || "Bez názvu"}</h1>
        <div className="studio__akcie">
          <span className="studio__stav" role="status">
            {chyba ? <b className="zle">{chyba}</b>
              : stav === "uklada" ? "Ukladám…"
              : neulozene ? "Neuložené zmeny"
              : stav === "hotovo" ? "Uložené, TV sa zmení do 15 sekúnd" : ""}
          </span>
          <button type="button" className="tl tl--tmave" disabled={!maSpat} onClick={spat}>Krok späť</button>
          <button type="button" className="tl tl--hlavne" disabled={!neulozene || stav === "uklada"} onClick={uloz}>Uložiť</button>
        </div>
      </header>

      <div className="studio__plocha">
        <section className={`studio__nahlad studio__nahlad--${orientation}`} aria-label="Náhľad">
          <Ramik key={orientation} orientacia={orientation} src="/nahlad" nazov="Náhľad TV" ramRef={ram} zivy onMierka={setMierka} />
          {items.length === 0 && (
            <div className="studio__prazdno">
              <p>Táto TV zatiaľ nič neukazuje.</p>
              <button type="button" className="tl tl--hlavne" onClick={() => setOkno("sled")}>Pridať obsah</button>
            </div>
          )}
        </section>

        <aside className="panel">
          <div className="panel__karty" role="tablist" aria-label="Nastavenia">
            {KARTY.map((k) => (
              <button type="button" role="tab" key={k.hodnota} aria-selected={karta === k.hodnota}
                disabled={k.hodnota !== "tv" && !it} onClick={() => setKarta(k.hodnota)}>
                {k.popis}
              </button>
            ))}
          </div>
          <div className="panel__telo" role="tabpanel" key={`${it?.id}-${karta}`}>
            {karta === "obsah" && bloky && menu && cast?.druh === "blok" && vsetkyBloky(bloky.r).some((b) => b.id === cast.blok) ? (
              <PanelBlok vyber={cast} r={bloky.r} n={bloky.nastavenia} menu={menu}
                onVyber={setCast} onNastav={zmenMenu} onSubor={() => setOkno("blok")} />
            ) : karta === "obsah" && it && (
              <PanelObsah it={it} sam={items.length < 2} orientacia={orientation} menu={menu}
                menuPhotos={screen.menuPhotos} zmen={zmenIt}
                rozlozenie={it.kind !== "menu" ? null : bloky && menu ? (
                  <PanelBloky r={bloky.r} n={bloky.nastavenia} menu={menu} onNastav={zmenMenu}
                    onVyber={(id) => setCast({ druh: "blok", blok: id })} />
                ) : !it.menu?.rozlozenie && (
                  <section id="zapnut-bloky" className="ponuka">
                    <h3>Voľné rozloženie</h3>
                    <p>Zapni ho a sekcie aj jedlá budeš môcť v náhľade chytiť, presunúť a každú nastaviť zvlášť. Menu sa pritom trochu preusporiada, krokom späť sa vrátiš.</p>
                    <button type="button" className="tl tl--hlavne" disabled={!menu} onClick={() => zmenMenu({ rozlozenie: { pasy: [] } })}>Zapnúť voľné rozloženie</button>
                  </section>
                )}
                slideNazov={slidyPodlaId[it.slideId]?.name}
                onVyber={() => setOkno(it.kind === "menu" ? "pas" : "polozka")} />
            )}
            {karta === "vzhlad" && it && <PanelVzhlad it={it} menuPhotos={screen.menuPhotos} zmen={zmenIt} />}
            {karta === "prechod" && it && <PanelPrechod it={it} sam={items.length < 2} zmen={zmenIt} onUkaz={ukazPrechod} />}
            {(karta === "tv" || !it) && (
              <section>
                <h3>Nastavenie TV</h3>
                <label className="prvok">
                  <span className="prvok__popis">Názov</span>
                  <input type="text" maxLength={60} value={navrh.name}
                    onChange={(e) => { const name = e.target.value; zmen((n) => ({ ...n, name }), "name"); }} />
                </label>
                <Prepinac<Orientation> popis="Ako TV visí" hodnota={orientation}
                  moznosti={[{ hodnota: "portrait", popis: "Na výšku" }, { hodnota: "landscape", popis: "Na šírku" }]}
                  onZmena={(o) => zmen((n) => ({ ...n, orientation: o, rotation: o === "portrait" ? "right" : "none" }))} />
                {orientation === "portrait" && (
                  <>
                    <Prepinac<Rotation> popis="Otočenie obrazu" hodnota={navrh.rotation}
                      moznosti={[
                        { hodnota: "right", popis: "Doprava" },
                        { hodnota: "left", popis: "Doľava" },
                        { hodnota: "none", popis: "Neotáčať" },
                      ]}
                      onZmena={(rotation) => zmen((n) => ({ ...n, rotation }))} />
                    <p className="ticho">Keď je obraz na TV hore nohami, prepni na opačnú stranu. TV, ktorá si obraz otočí sama, sa druhýkrát neotočí.</p>
                  </>
                )}
                <div className="prvok">
                  <span className="prvok__popis">Adresa do prehliadača na TV</span>
                  <code className="adresa-tv">{adresa}</code>
                  <div className="dvojica">
                    <button type="button" className="tl tl--ticho" onClick={kopiruj}>{skopirovane ? "Skopírované" : "Kopírovať"}</button>
                    <a className="tl tl--ticho" href={`/tv/${screen.slug}`} target="_blank" rel="noopener">Otvoriť</a>
                  </div>
                  <p className="ticho">Adresa ostáva rovnaká, aj keď TV premenuješ.</p>
                </div>
              </section>
            )}
          </div>
        </aside>
      </div>

      <section className="sled-pas" aria-label="Sled na TV">
        <button type="button" className="sled-pas__hraj" disabled={items.length === 0} onClick={() => { setZoSuseda(null); setHraj((h) => !h); }}>
          <span aria-hidden="true">{hraj ? "❚❚" : "▶"}</span>
          {hraj ? "Zastaviť" : "Prehrať"}
        </button>
        <div className="sled-pas__posun">
          <ol ref={pas}>
            {items.map((p, i) => (
              <li key={p.id} style={{ transform: posunutie(i) }}
                className={`dl${i === vybrany ? " dl--vybrana" : ""}${tah?.od === i ? " dl--tahana" : ""}`}>
                <button type="button" className="dl__plocha" aria-current={i === vybrany} onClick={() => vyber(i)}>
                  <span className={`dl__obraz dl__obraz--${p.kind}`}>
                    {p.kind === "image" || p.kind === "video" ? <Miniatura kind={p.kind} src={p.mediaPath} /> : p.kind === "menu" ? "Menu" : "Slide"}
                  </span>
                  <span className="dl__nazov">{nazov(p)}</span>
                  <span className="dl__cas">{trvanie(p)}</span>
                </button>
                <span className="dl__uchyt" title="Potiahni a zmeň poradie" aria-hidden="true"
                  onPointerDown={(e) => zacni(e, i)} onPointerMove={hyb}
                  onPointerUp={() => pusti(true)} onPointerCancel={() => pusti(false)}>⠿</span>
                <button type="button" className="dl__x" aria-label={`Odobrať ${nazov(p)} zo sledu`} onClick={() => odober(i)}>×</button>
                {i === vybrany && items.length > 1 && (
                  <span className="dl__sipky">
                    <button type="button" aria-label="Posunúť skôr" disabled={i === 0} onClick={() => presun(i, i - 1)}>‹</button>
                    <button type="button" aria-label="Duplikovať" title="Duplikovať" onClick={() => pridaj({ ...p, id: novyId() })}>⧉</button>
                    <button type="button" aria-label="Posunúť neskôr" disabled={i === items.length - 1} onClick={() => presun(i, i + 1)}>›</button>
                  </span>
                )}
              </li>
            ))}
          </ol>
          <button type="button" className="sled-pas__pridaj" onClick={() => setOkno("sled")}>
            <span aria-hidden="true">+</span>Pridať
          </button>
        </div>
      </section>

      {okno && (
        <Kniznica
          nadpis={okno === "sled" ? "Pridať do sledu" : "Vybrať video alebo obrázok"}
          lenMedia={okno !== "sled"} media={media} slidy={slidy} dostupne={mediaDostupne}
          onMedia={vybralMedium} onMenu={() => pridaj(polozkaMenu())}
          onSlide={(s) => pridaj({ id: novyId(), kind: "slide", mediaPath: "", slideId: s.id, durationS: 10, transition: "fade", repeats: 1 })}
          onZoznam={setMedia} onZavri={() => setOkno("")}
        />
      )}
    </div>
  );
}
