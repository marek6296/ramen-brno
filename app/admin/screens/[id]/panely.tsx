"use client";

import { useEffect, useState } from "react";
import type { MenuData } from "@/lib/menu";
import {
  AKCENTY,
  PREDVOLENE,
  ROZSAH_VELKOSTI,
  TEMY,
  ocistiNastavenia,
  zoradKategorie,
  type MenuNastavenia,
  type Ukazat,
  type Velkosti,
} from "@/lib/menu-nastavenia";
import { OREZ_NOVY, OREZ_POVODNY } from "@/lib/storage/polozka";
import { PRECHODY } from "@/lib/storage/types";
import type { OrezMedia, Orientation, PasMedia, PlaylistItem } from "@/lib/storage/types";
import { Cislo, Posuvnik, Prepinac, Vypinac } from "../../prvky";
import { Miniatura, citatelnyNazov } from "./kniznica";

type Zmen = (z: Partial<PlaylistItem>) => void;
const percent = (n: number) => `${Math.round(n * 100)} %`;
const cas = (s: number) =>
  `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0").replace(".", ",")}`;

/* -------------------------------------------------------- médium --- */

export function Orez({ orez, bezTahania, onZmena }: { orez: OrezMedia; bezTahania?: boolean; onZmena: (o: OrezMedia) => void }) {
  const z = (x: Partial<OrezMedia>) => onZmena({ ...orez, ...x });
  return (
    <>
      <Prepinac
        popis="Veľkosť"
        hodnota={orez.vypln ? "vypln" : "cele"}
        moznosti={[
          { hodnota: "vypln", popis: "Vyplniť plochu" },
          { hodnota: "cele", popis: "Ukázať celé" },
        ]}
        onZmena={(v) => z({ vypln: v === "vypln" })}
      />
      <Posuvnik popis="Priblíženie" hodnota={orez.zoom} min={1} max={4} krok={0.05} text={percent(orez.zoom)} onZmena={(zoom) => z({ zoom })} />
      <Posuvnik popis="Vodorovne" hodnota={orez.x} min={0} max={100} text={`${Math.round(orez.x)} %`} onZmena={(x) => z({ x })} />
      <Posuvnik popis="Zvisle" hodnota={orez.y} min={0} max={100} text={`${Math.round(orez.y)} %`} onZmena={(y) => z({ y })} />
      {!orez.vypln && (
        <Prepinac
          popis="Farba okolo"
          hodnota={orez.pozadie}
          moznosti={[
            { hodnota: "papier", popis: "Papier" },
            { hodnota: "biela", popis: "Biela" },
            { hodnota: "cierna", popis: "Čierna" },
          ]}
          onZmena={(pozadie) => z({ pozadie })}
        />
      )}
      {!bezTahania && <p className="ticho">Obraz môžeš aj chytiť a posunúť priamo v náhľade, kolieskom myši ho priblížiš.</p>}
      <button type="button" className="tl tl--ticho" onClick={() => z({ vypln: true, zoom: 1, x: 50, y: 50 })}>
        Vycentrovať
      </button>
    </>
  );
}

/** začiatok a koniec videa; dĺžku si zistí z hlavičky súboru */
export function Strih({ src, orez, onZmena }: { src: string; orez: OrezMedia; onZmena: (o: OrezMedia) => void }) {
  const [dlzka, setDlzka] = useState(0);
  useEffect(() => {
    setDlzka(0);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const zapis = () => {
      if (Number.isFinite(v.duration)) setDlzka(Math.floor(v.duration * 10) / 10);
      // niektoré súbory dĺžku v hlavičke nemajú; po skoku na koniec ju prehliadač zistí
      else v.currentTime = 1e7;
    };
    v.addEventListener("loadedmetadata", zapis);
    v.addEventListener("durationchange", zapis);
    v.src = src;
    return () => {
      v.removeEventListener("loadedmetadata", zapis);
      v.removeEventListener("durationchange", zapis);
      v.removeAttribute("src");
      v.load();
    };
  }, [src]);

  if (dlzka < 2) return null;
  const koniec = orez.do || dlzka;
  return (
    <>
      <Posuvnik popis="Začiatok" hodnota={orez.od} min={0} max={dlzka} krok={0.1} text={cas(orez.od)}
        onZmena={(od) => onZmena({ ...orez, od: Math.min(od, koniec - 1) })} />
      <Posuvnik popis="Koniec" hodnota={koniec} min={0} max={dlzka} krok={0.1} text={cas(koniec)}
        onZmena={(k) => {
          const n = Math.max(k, orez.od + 1);
          onZmena({ ...orez, do: n >= dlzka ? 0 : n });
        }} />
      <p className="ticho">Prehrá sa {cas(koniec - orez.od)} z {cas(dlzka)}.</p>
    </>
  );
}

export function Subor({ kind, src, onVymen }: { kind: "image" | "video"; src: string; onVymen: () => void }) {
  return (
    <div className="subor">
      <span className="subor__obraz"><Miniatura kind={kind} src={src} /></span>
      <span className="subor__nazov">{src ? citatelnyNazov(src) : "Zatiaľ nič nevybrané"}</span>
      <button type="button" className={src ? "tl tl--ticho" : "tl tl--hlavne"} onClick={onVymen}>
        {src ? "Vymeniť" : "Vybrať"}
      </button>
    </div>
  );
}

/* ---------------------------------------------------------- menu --- */

const UKAZAT: { k: keyof Ukazat; popis: string }[] = [
  { k: "hlavicka", popis: "Hlavička" },
  { k: "hodiny", popis: "Hodiny" },
  { k: "popisy", popis: "Popisy jedál" },
  { k: "anglictina", popis: "Angličtina" },
  { k: "stitky", popis: "Štítky" },
  { k: "kalorie", popis: "Kalórie" },
  { k: "alergeny", popis: "Alergény" },
  { k: "volby", popis: "Výber nudlí" },
  { k: "pridavky", popis: "Prídavky" },
  { k: "vypredane", popis: "Vypredané" },
  { k: "textura", popis: "Textúra" },
];

function Kategorie({ n, menu, onZmena }: { n: MenuNastavenia; menu: MenuData | null; onZmena: (n: MenuNastavenia) => void }) {
  if (!menu) return <p className="ticho">Kategórie sa načítavajú z ChoiceQR…</p>;
  const zoznam = zoradKategorie(menu, n.poradie);
  const posun = (i: number, o: number) => {
    const id = zoznam.map((g) => g.id);
    [id[i], id[i + o]] = [id[i + o], id[i]];
    onZmena({ ...n, poradie: id });
  };
  return (
    <ul className="kategorie">
      {zoznam.map((g, i) => {
        const vidno = !n.skryte.includes(g.id);
        return (
          <li key={g.id}>
            <Vypinac
              popis={`${g.name} (${g.dishes.length})`}
              zapnute={vidno}
              onZmena={(v) =>
                onZmena({ ...n, skryte: v ? n.skryte.filter((x) => x !== g.id) : [...n.skryte, g.id] })
              }
            />
            <button type="button" className="ikona" aria-label={`${g.name} vyššie`} disabled={i === 0} onClick={() => posun(i, -1)}>↑</button>
            <button type="button" className="ikona" aria-label={`${g.name} nižšie`} disabled={i === zoznam.length - 1} onClick={() => posun(i, 1)}>↓</button>
          </li>
        );
      })}
    </ul>
  );
}

function PasPanel({ it, orientacia, zmen, onVyber }: { it: PlaylistItem; orientacia: Orientation; zmen: Zmen; onVyber: () => void }) {
  const pas = it.pas;
  const z = (x: Partial<PasMedia>) => pas && zmen({ pas: { ...pas, ...x } });
  return (
    <section id="pas-media">
      <h3>Video alebo obrázok vedľa menu</h3>
      <Prepinac<"nic" | PasMedia["poloha"]>
        popis="Kde"
        hodnota={pas?.poloha ?? "nic"}
        moznosti={[
          { hodnota: "nic", popis: "Nikde" },
          { hodnota: "hore", popis: "Hore" },
          { hodnota: "dole", popis: "Dole" },
          { hodnota: "vlavo", popis: "Vľavo" },
          { hodnota: "vpravo", popis: "Vpravo" },
        ]}
        onZmena={(p) =>
          p === "nic"
            ? zmen({ pas: undefined })
            : pas
              ? z({ poloha: p })
              : zmen({ pas: { poloha: p, podiel: orientacia === "portrait" ? 30 : 35, kind: "video", mediaPath: "", orez: OREZ_NOVY } })
        }
      />
      {pas && (
        <>
          <Subor kind={pas.kind} src={pas.mediaPath} onVymen={onVyber} />
          <Posuvnik popis="Koľko z obrazovky" hodnota={pas.podiel} min={15} max={70} text={`${pas.podiel} %`} onZmena={(podiel) => z({ podiel })} />
          {pas.mediaPath && (
            <>
              {pas.kind === "video" && <Strih src={pas.mediaPath} orez={pas.orez} onZmena={(orez) => z({ orez })} />}
              <Orez orez={pas.orez} onZmena={(orez) => z({ orez })} />
            </>
          )}
        </>
      )}
    </section>
  );
}

/* --------------------------------------------------- karta Obsah --- */

export function PanelObsah({
  it, sam, orientacia, menu, menuPhotos, zmen, onVyber, slideNazov, rozlozenie,
}: {
  /** pri voľnom rozložení panel blokov, inak ponuka zapnúť ho */
  rozlozenie?: React.ReactNode;
  it: PlaylistItem;
  /** jediná položka v slede — trvanie potom nič nerobí */
  sam: boolean;
  orientacia: Orientation;
  menu: MenuData | null;
  menuPhotos: boolean;
  zmen: Zmen;
  onVyber: () => void;
  slideNazov?: string;
}) {
  const n = ocistiNastavenia(it.menu, menuPhotos);
  const trvanie = sam ? (
    <p className="ticho">Je to jediná položka, takže svieti stále.</p>
  ) : it.kind === "video" ? (
    <Cislo popis="Koľkokrát sa prehrá" hodnota={it.repeats} min={1} max={20} jednotka="×" onZmena={(repeats) => zmen({ repeats })} />
  ) : (
    <Cislo popis="Ako dlho svieti" hodnota={it.durationS} min={3} max={3600} jednotka="s" onZmena={(durationS) => zmen({ durationS })} />
  );

  if (it.kind === "slide") {
    return (
      <section>
        <h3>{slideNazov ?? "Zmazaný slide"}</h3>
        {trvanie}
        {slideNazov ? (
          <a className="tl tl--ticho" href={`/admin/slides/${it.slideId}`} target="_blank" rel="noopener">Upraviť slide</a>
        ) : (
          <p className="ticho">Tento slide už neexistuje. Odober ho zo sledu.</p>
        )}
      </section>
    );
  }

  if (it.kind !== "menu") {
    const orez = it.orez ?? OREZ_POVODNY;
    return (
      <section>
        <h3>{it.kind === "video" ? "Video" : "Obrázok"}</h3>
        <Subor kind={it.kind} src={it.mediaPath} onVymen={onVyber} />
        {it.kind === "video" && <Strih src={it.mediaPath} orez={orez} onZmena={(o) => zmen({ orez: o })} />}
        {trvanie}
      </section>
    );
  }

  const pasPanel = <PasPanel it={it} orientacia={orientacia} zmen={zmen} onVyber={onVyber} />;
  // Nová TV „Menu s videom" ešte video nemá — jeho výber je prvé, čo treba.
  const chybaVideo = !!it.pas && !it.pas.mediaPath;
  return (
    <>
      {chybaVideo && pasPanel}
      {rozlozenie}
      {!n.rozlozenie && (
        <section>
          <h3>Kategórie</h3>
          <Kategorie n={n} menu={menu} onZmena={(menu) => zmen({ menu })} />
        </section>
      )}
      <section>
        <h3>Čo ukázať</h3>
        <div className="vypinace">
          {[...UKAZAT.filter((u) => !n.rozlozenie || (u.k !== "volby" && u.k !== "pridavky")), ...(orientacia === "landscape" && !n.rozlozenie ? [{ k: "fotky" as const, popis: "Fotky jedál" }] : [])].map((u) => (
            <Vypinac key={u.k} popis={u.popis} zapnute={n.ukazat[u.k]}
              onZmena={(v) => zmen({ menu: { ...n, ukazat: { ...n.ukazat, [u.k]: v } } })} />
          ))}
        </div>
      </section>
      {!chybaVideo && pasPanel}
      <section>
        <h3>Trvanie</h3>
        {trvanie}
      </section>
    </>
  );
}

/* --------------------------------------------------- karta Vzhľad --- */

const VELKOSTI: { k: keyof Velkosti; popis: string }[] = [
  { k: "nazvy", popis: "Názvy jedál" },
  { k: "popisy", popis: "Popisy" },
  { k: "ceny", popis: "Ceny" },
  { k: "nadpisy", popis: "Nadpisy kategórií" },
  { k: "detaily", popis: "Alergény a štítky" },
  { k: "hlavicka", popis: "Hlavička" },
  { k: "celkovo", popis: "Všetko naraz" },
];

export function PanelVzhlad({ it, menuPhotos, zmen }: { it: PlaylistItem; menuPhotos: boolean; zmen: Zmen }) {
  if (it.kind === "slide") {
    return <p className="ticho">Farby, texty a animáciu slidu zmeníš v sekcii Slidy.</p>;
  }
  if (it.kind !== "menu") {
    return (
      <section>
        <h3>Orez</h3>
        <Orez orez={it.orez ?? OREZ_POVODNY} onZmena={(orez) => zmen({ orez })} />
      </section>
    );
  }
  const n = ocistiNastavenia(it.menu, menuPhotos);
  const z = (x: Partial<MenuNastavenia>) => zmen({ menu: { ...n, ...x } });
  const tmava = n.tema === "tmava";
  return (
    <>
      <section>
        <h3>Veľkosť textov</h3>
        {VELKOSTI.map((v) => (
          <Posuvnik key={v.k} popis={v.popis} hodnota={n.velkosti[v.k]}
            min={ROZSAH_VELKOSTI.min} max={v.k === "celkovo" ? 1 : ROZSAH_VELKOSTI.max} krok={0.05}
            text={percent(n.velkosti[v.k])}
            onZmena={(x) => z({ velkosti: { ...n.velkosti, [v.k]: x } })} />
        ))}
        <p className="ticho">
          Menu sa vždy zmestí celé. Keď jeden text zväčšíš a miesto dôjde, ostatné sa o kúsok zmenšia.
        </p>
        <button type="button" className="tl tl--ticho" onClick={() => z({ velkosti: PREDVOLENE.velkosti })}>
          Pôvodné veľkosti
        </button>
      </section>
      <section>
        <h3>Farby</h3>
        <div className="vzorky" role="group" aria-label="Podklad">
          {TEMY.map((t) => (
            <button type="button" key={t.hodnota} aria-pressed={t.hodnota === n.tema} onClick={() => z({ tema: t.hodnota })}>
              <i style={{ background: t.farby[0], color: t.farby[1] }}>Aa</i>
              {t.popis}
            </button>
          ))}
        </div>
        <div className="vzorky vzorky--farby" role="group" aria-label="Farba cien">
          {AKCENTY.map((a) => (
            <button type="button" key={a.hodnota} aria-pressed={a.hodnota === n.akcent} onClick={() => z({ akcent: a.hodnota })}>
              <i style={{ background: tmava ? a.svetly : a.tmavy }} />
              {a.popis}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h3 id="hlavicka">Nadpis v hlavičke</h3>
        <label className="prvok">
          <span className="prvok__popis">Text</span>
          <input type="text" maxLength={24} value={it.menu?.nadpis ?? n.nadpis} onChange={(e) => z({ nadpis: e.target.value })} />
        </label>
      </section>
    </>
  );
}

/* -------------------------------------------------- karta Prechod --- */

const RYCHLOSTI = [
  { hodnota: "0", popis: "Pôvodná" },
  { hodnota: "400", popis: "Rýchla" },
  { hodnota: "900", popis: "Stredná" },
  { hodnota: "1800", popis: "Pomalá" },
];

export function PanelPrechod({ it, sam, zmen, onUkaz }: { it: PlaylistItem; sam: boolean; zmen: Zmen; onUkaz: () => void }) {
  // Prechody, ktoré menu zväčšujú, by mu skreslili meranie písma.
  const moznosti = PRECHODY.filter((p) => it.kind !== "menu" || !p.skresluje);
  return (
    <section>
      <h3>Ako položka príde na obrazovku</h3>
      {sam && <p className="ticho">Prechod uvidíš, keď budú v slede aspoň dve položky.</p>}
      <div className="prechody" role="group" aria-label="Prechod">
        {moznosti.map((p) => (
          <button type="button" key={p.hodnota} aria-pressed={p.hodnota === it.transition}
            onClick={() => { zmen({ transition: p.hodnota }); onUkaz(); }}>
            {p.popis}
          </button>
        ))}
      </div>
      {it.transition !== "none" && (
        <Prepinac popis="Rýchlosť" hodnota={String(it.prechodMs ?? 0)} moznosti={RYCHLOSTI}
          onZmena={(v) => { zmen({ prechodMs: Number(v) || undefined }); onUkaz(); }} />
      )}
      <button type="button" className="tl tl--ticho" disabled={sam} onClick={onUkaz}>Prehrať ukážku</button>
    </section>
  );
}
