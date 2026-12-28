"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BoardBloky from "@/app/board-bloky";
import BoardSirka from "@/app/board-sirka";
import BoardPortrait from "@/app/board-portrait";
import SlideView from "@/app/slides/slide-view";
import { jeSlidePrazdny } from "@/lib/slides/jedla";
import type { MenuData } from "@/lib/menu";
import { ocistiNastavenia, pouziNastavenia } from "@/lib/menu-nastavenia";
import { Pas, stylOrezu, triedaPozadia } from "./medium";
import type { PlaylistItem, Screen } from "@/lib/storage/types";
import type { Slide } from "@/lib/slides/types";
import "./player.css";

/**
 * Ako dlho po prepnutí ešte držíme odchádzajúcu položku v obraze. Musí byť
 * dlhšie než najdlhšia animácia prechodu v `player.css` (`--prechod-dlzka`,
 * teraz 1100 ms) — keby bolo kratšie, odchádzajúca by zmizla uprostred
 * pohybu a namiesto plynulého vytlačenia by to preskočilo.
 */
const TRVANIE_PRECHODU = 1400;

/** ako často sa TV pýta, či klient niečo nezmenil */
const DOPYT_MS = 15_000;

/** kľúč, pod ktorým si televízor pamätá posledné dobré nastavenie */
export const klucZalohy = (slug: string) => `tv-zaloha:${slug}`;

/** od ktorej sekundy sa video hrá */
const zaciatok = (it?: PlaylistItem) => it?.orez?.od ?? 0;

/**
 * Živé menu podľa nastavení položky. Samostatný komponent kvôli `useMemo`:
 * prehrávač sa prekresľuje pri každom prepnutí, menu sa filtrovať nemusí.
 */
function MenuPlocha({
  it,
  screen,
  menu,
  hraj,
}: {
  it: PlaylistItem;
  screen: Screen;
  menu: MenuData;
  /** položku je práve vidieť — inak videá v blokoch stoja */
  hraj: boolean;
}) {
  const kluc = JSON.stringify(it.menu ?? null);
  const n = useMemo(
    () => ocistiNastavenia(JSON.parse(kluc), screen.menuPhotos),
    [kluc, screen.menuPhotos],
  );
  const data = useMemo(() => pouziNastavenia(menu, n), [menu, n]);
  if (n.rozlozenie) {
    return <BoardBloky menu={menu} n={n} orientacia={screen.orientation} hraj={hraj} />;
  }
  /* Na výšku sa jedálny lístok skladá inak než na šírku — sekcie idú pod
     sebou. To isté platí, keď z obrazovky na šírku ukrojí video taký kus,
     že pre menu ostane skôr štvorec: tri stĺpce by sa tam nezmestili. */
  const bokom =
    !!it.pas?.mediaPath && (it.pas.poloha === "vlavo" || it.pas.poloha === "vpravo");
  const naVysku =
    screen.orientation === "portrait" || (bokom && (it.pas?.podiel ?? 0) >= 45);
  return naVysku ? <BoardPortrait data={data} n={n} /> : <BoardSirka data={data} n={n} uzka={bokom} />;
}

export default function Player({
  initial,
  initialSlides,
  nahlad,
}: {
  initial: Screen;
  initialSlides: Record<string, Slide>;
  /**
   * Náhľad v adminovi: obrazovka sa mení zvonku, na server sa nepýta a stojí
   * na zvolenej položke, kým sa nespustí prehrávanie. Inak je to presne ten
   * istý prehrávač ako na televízore — preto náhľad neklame.
   */
  nahlad?: { index: number; hraj: boolean; onIndex: (i: number) => void };
}) {
  const [screen, setScreen] = useState(initial);
  const [slides, setSlides] = useState(initialSlides);
  const [menu, setMenu] = useState<MenuData | null>(null);
  const [index, setIndex] = useState(0);
  /** položka, ktorá práve odchádza z obrazu; null, keď sa nič neprepína */
  const [odchadzajuci, setOdchadzajuci] = useState<number | null>(null);
  const [bezKurzora, setBezKurzora] = useState(false);
  const casovac = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** index, ktorý bol zobrazený naposledy — podľa neho vieme, čo odchádza */
  const predosly = useRef(0);
  /** prvky <video> podľa id položky — cez ne sa púšťa a zastavuje prehrávanie */
  const videa = useRef(new Map<string, HTMLVideoElement>());
  /** koľkokrát už práve zobrazené video dohralo od začiatku svojho kola */
  const prehratia = useRef(0);
  /** true = aktívne video má odhraté svoje a čaká sa len na prepnutie */
  const dohrate = useRef(false);

  const items = screen.items;
  // Slidy s jedlami berú ceny z menu tiež — aj keď samo v slede nie je.
  const maMenu = items.some((i) => i.kind === "menu" || i.kind === "slide");
  const jeNahlad = !!nahlad;
  const stoji = !!nahlad && !nahlad.hraj;

  useEffect(() => {
    if (jeNahlad) setScreen(initial);
  }, [jeNahlad, initial]);
  useEffect(() => {
    if (jeNahlad) setSlides(initialSlides);
  }, [jeNahlad, initialSlides]);

  /* Posledné dobré nastavenie si televízor odloží. Keby sa reštartoval vo
     chvíli, keď databáza nebeží, nabehne z neho (viď `zaloha.tsx`). */
  useEffect(() => {
    if (jeNahlad) return;
    try {
      localStorage.setItem(klucZalohy(screen.slug), JSON.stringify({ screen, slides }));
    } catch {
      /* súkromný režim alebo plné úložisko — bez zálohy sa dá žiť */
    }
  }, [jeNahlad, screen, slides]);

  /* Nastavenia: pýtame sa pravidelne, nech sa zmena z adminu prejaví sama
     a nikto nemusí ísť k TV reštartovať prehliadač. */
  useEffect(() => {
    if (jeNahlad) return;
    const id = setInterval(async () => {
      try {
        const r = await fetch(`/api/screens/${screen.slug}`, { cache: "no-store" });
        if (!r.ok) return;
        const data = (await r.json()) as { screen: Screen; slides: Record<string, Slide> };
        setScreen((stary) =>
          data.screen.updatedAt !== stary.updatedAt ? data.screen : stary,
        );
        // Slidy sa menia nezávisle od obrazovky — porovnávame ich zvlášť,
        // inak by úprava slidu na TV nedošla, kým sa nezmení aj obrazovka.
        setSlides((stare) => {
          const novy = JSON.stringify(data.slides);
          return novy === JSON.stringify(stare) ? stare : data.slides;
        });
      } catch {
        /* výpadok siete nesmie zhodiť obrazovku — skúsime o 15 s znova */
      }
    }, DOPYT_MS);
    return () => clearInterval(id);
  }, [screen.slug, jeNahlad]);

  /* Menu ťaháme cez existujúci proxy, ten istý, čo používa produkčná TV.
     Obnovuje sa každých päť minút na JEDNOM mieste pre celý sled — dosky aj
     slidy tak vždy ukazujú to isté. Kým prvé načítanie nevyjde, skúša sa
     častejšie, nech TV po výpadku siete neostane päť minút prázdna. */
  const mameMenu = menu !== null;
  useEffect(() => {
    if (!maMenu) return;
    let zive = true;
    const nacitaj = async () => {
      try {
        const r = await fetch("/api/menu", { cache: "no-store" });
        if (!r.ok) return;
        const d = (await r.json()) as MenuData;
        // `updatedAt` je iný pri každom dopyte; rovnaké menu nekreslíme znova
        const bezCasu = (m: MenuData | null) => JSON.stringify({ ...m, updatedAt: "" });
        if (zive) setMenu((stare) => (bezCasu(stare) === bezCasu(d) ? stare : d));
      } catch {
        /* keď ChoiceQR chvíľu nič nepošle, necháme na obrazovke to staré */
      }
    };
    if (!mameMenu) nacitaj();
    const id = setInterval(nacitaj, mameMenu ? 5 * 60_000 : 15_000);
    return () => {
      zive = false;
      clearInterval(id);
    };
  }, [maMenu, mameMenu]);

  /* Striedanie položiek. Beží podľa trvania práve zobrazenej položky —
     pri videu však podľa počtu prehratí, viď efekt s videami nižšie. */
  const podpis = useMemo(
    () =>
      items
        .map(
          (i) =>
            `${i.id}:${i.kind}:${i.durationS}:${i.repeats}:${i.transition}:${i.mediaPath}:${i.orez?.od}:${i.orez?.do}`,
        )
        .join(","),
    [items],
  );

  useEffect(() => {
    if (!jeNahlad) setIndex(0);
  }, [podpis, jeNahlad]);

  /* Náhľad: položku určuje admin; pri prehrávaní mu naopak hlásime, kde sme. */
  const nahladIndex = nahlad?.index;
  const hlasIndex = useRef(nahlad?.onIndex);
  hlasIndex.current = nahlad?.onIndex;
  useEffect(() => {
    if (nahladIndex !== undefined) setIndex(nahladIndex);
  }, [nahladIndex]);
  useEffect(() => {
    if (jeNahlad && !stoji) hlasIndex.current?.(index);
  }, [index, jeNahlad, stoji]);

  /** prepne na ďalšiu položku sledu; pri jedinej položke nemá kam */
  const dalsia = useCallback(() => {
    if (stoji) return;
    setIndex((i) => (items.length < 2 ? i : (i + 1) % items.length));
  }, [items.length, stoji]);

  useEffect(() => {
    if (items.length < 2 || stoji) return;

    /* Slide, ktorý stojí na jedlách a ani jedno z nich už v ChoiceQR nie je,
       nemá čo ukázať. Preskočíme ho — prázdny rámec cez celú stenu je horší
       než o položku kratší sled. Klient mení menu často, takže toto nastane.

       Preskakujeme však len vtedy, keď je kam ísť. Keby boli prázdne všetky
       položky (napr. ChoiceQR dočasne nevracia nič), skákali by sme dokola
       niekoľkokrát za sekundu celý deň. V takom prípade radšej ostaneme stáť
       a počkáme, kým sa dáta vrátia — obraz je rovnako prázdny tak či tak. */
    const prazdny = (it: PlaylistItem) =>
      it.kind === "slide" &&
      !!slides[it.slideId] &&
      jeSlidePrazdny(slides[it.slideId], menu);

    const jeKamIst = items.some((it) => !prazdny(it));

    if (jeKamIst && prazdny(items[index])) {
      const preskoc = setTimeout(() => setIndex((i) => (i + 1) % items.length), 50);
      return () => clearTimeout(preskoc);
    }

    /* Video sa neodmeriava sekundami — nikto nevie, koľko klip trvá, a keď sa
       netrafí, buď sa ustrihne, alebo potom stojí na poslednom snímku.
       Prepína ho efekt nižšie, keď dohrá zadaný počet ráz. */
    if (items[index]?.kind === "video") return;
    const trvanie = Math.max(3, items[index]?.durationS ?? 10) * 1000;
    casovac.current = setTimeout(
      () => setIndex((i) => (i + 1) % items.length),
      trvanie,
    );
    return () => {
      if (casovac.current) clearTimeout(casovac.current);
    };
  }, [index, items, podpis, slides, menu, stoji]);

  /* Videá: hrá len to, ktoré je práve vidieť, ostatné stoja.
     Prvky <video> pritom ZOSTÁVAJÚ V DOM celý čas — presne ako obrázky.
     Keby sa skrytá položka odpájala, televízor by si súbor stiahol znova pri
     každom kole sledu; pri niekoľkomegabajtovom videu a kole každých pár
     minút je to nonstop, 24/7, a mesačný prenos dát vyletí na stovky GB.
     Preto sa mení len viditeľnosť a prehrávanie, nikdy nie obsah DOM.

     Skryté video sa zároveň nemá točiť do prázdna: zbytočne by žralo výkon
     televízora a po návrate by začalo v náhodnom mieste. */
  useEffect(() => {
    const aktivna = items[index];
    const aktivne = aktivna?.id;
    const jeVideo = aktivna?.kind === "video";
    const odchodMs = Math.max(TRVANIE_PRECHODU, (aktivna?.prechodMs ?? 0) + 200);
    const opakovani = Math.max(1, Math.round(aktivna?.repeats ?? 1));

    // Nové kolo: počítadlo prehratí ide od nuly a klip od prvého snímku.
    prehratia.current = 0;
    dohrate.current = false;
    const aktivnyPrvok = aktivne ? videa.current.get(aktivne) : undefined;
    const od = zaciatok(aktivna);
    if (jeVideo && aktivnyPrvok) aktivnyPrvok.currentTime = od;
    const nastup = Date.now();

    const zrovnaj = () => {
      for (const [id, el] of videa.current) {
        if (id === aktivne) {
          // Keď už klip odhral svoje a čaká sa len na prepnutie, strážca ho
          // NESMIE rozbehnúť znova — inak by sa po dohraní na okamih rozbehol
          // ďalšie kolo a divák by videl trhnutie.
          if (dohrate.current) continue;
          // Bez zvuku (`muted`) prehliadače automatické prehratie dovolia;
          // keby ho aj tak odmietli, obrazovka kvôli tomu nesmie spadnúť.
          if (el.paused) el.play().catch(() => {});
        } else {
          const kde = zaciatok(items.find((x) => x.id === id));
          if (!el.paused) el.pause();
          // Odchádzajúce video stojí na poslednom zábere, kým prechod
          // neskončí — pretočenie hneď by bolo počas neho vidieť.
          if (Date.now() - nastup < odchodMs) continue;
          if (Math.abs(el.currentTime - kde) < 0.05) continue;
          // Návrat na začiatok, nech klip vždy nastúpi od prvého záberu. Súbor
          // je už stiahnutý, takže sa tým nič neťahá znova — je to to isté
          // pretočenie, aké robíme po každom dohraní.
          el.currentTime = kde;
        }
      }
    };

    zrovnaj();

    /* JEDEN pokus nestačí a stálo nás to celý večer ladenia. Prehliadač vie
       `play()` odmietnuť (ešte nie sú dáta, pravidlá pre automatické
       prehrávanie) a chyba sa pritom ticho zahodí, takže video zostane stáť
       na prvom snímku a na televízore, ktorý beží celý deň, si toho nikto
       nevšimne. Preto sa stav pravidelne porovná a v prípade potreby naprávi.
       Pri sekundovom intervale bolo pri každom pretočení vidieť zámrz; 250 ms
       je nepostrehnuteľné a stojí to rovnako nič — je to len kontrola
       príznaku `paused`, nesťahuje sa pri nej nič. */
    const strazca = setInterval(zrovnaj, 250);

    /* Skrátené video (`do`) udalosť `ended` nevyšle, koniec preto strážime
       sami — po snímkoch, nech neprejde ani kúsok, ktorý klient odstrihol. */
    const koniec = aktivna?.orez?.do ?? 0;
    let snimka = 0;
    if (jeVideo && koniec > 0) {
      const sleduj = () => {
        const el = aktivne ? videa.current.get(aktivne) : undefined;
        if (el && !dohrate.current && el.currentTime >= koniec) dohraloRef.current(el);
        snimka = requestAnimationFrame(sleduj);
      };
      snimka = requestAnimationFrame(sleduj);
    }

    /* POISTKA. Prepnutie ďalej visí na udalosti `ended`. Keby neprišla —
       poškodený súbor, zaseknutý dekodér televízora, uspatá karta — obrazovka
       by na tom videu zostala navždy a klient by o tom vedel až od hostí.
       Preto tu beží záložný časovač na o päť sekúnd dlhšie, než by mal celý
       zadaný počet prehratí trvať; keď dĺžku klipu ešte nepoznáme (metadáta
       nie sú načítané, `duration` je NaN), rátame konzervatívne s minútou. */
    if (!jeVideo || items.length < 2) {
      return () => {
        clearInterval(strazca);
        cancelAnimationFrame(snimka);
      };
    }

    const dlzkaS = koniec > 0 ? koniec : aktivnyPrvok?.duration;
    const jednoKoloS = Number.isFinite(dlzkaS) && (dlzkaS as number) > od
      ? (dlzkaS as number) - od
      : 60;
    const poistka = setTimeout(dalsia, (opakovani * jednoKoloS + 5) * 1000);

    return () => {
      clearInterval(strazca);
      cancelAnimationFrame(snimka);
      clearTimeout(poistka);
    };
    /* Zámerne `podpis` a nie `items`: dopyt na nastavenia beží každých 15 s
       a vracia nové pole aj vtedy, keď sa v ňom nič nezmenilo. Pri závislosti
       na identite poľa sa tým efekt spustil znova a vynuloval počítadlo
       prehratí — klip potom zahral raz navyše. Podpis sa zmení len vtedy,
       keď sa naozaj zmení obsah. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, podpis, dalsia]);

  /** aktívne video dohralo jedno kolo */
  function dohralo(el: HTMLVideoElement) {
    const it = items[index];
    if (it?.kind !== "video") return;
    const potrebne = Math.max(1, Math.round(it.repeats ?? 1));
    prehratia.current += 1;

    // Pri jedinej položke v slede (a v stojacom náhľade) nie je kam
    // prepnúť — klip sa teda púšťa dookola.
    const dookola = items.length < 2 || stoji;
    if (prehratia.current < potrebne || dookola) {
      if (dookola) prehratia.current = 0;
      el.currentTime = zaciatok(it);
      el.play().catch(() => {});
      return;
    }

    // Odhrané. Strážcovi tým povieme, že video už nemá rozbiehať.
    dohrate.current = true;
    el.pause();
    dalsia();
  }
  const dohraloRef = useRef(dohralo);
  dohraloRef.current = dohralo;

  /** pás bez vybraného súboru vidno len v editore, na TV by bol prázdny pruh */
  const maPas = (it: PlaylistItem) => !!it.pas && (jeNahlad || !!it.pas.mediaPath);

  /* Kurzor zmizne, keď sa myš nehýbe — na TV nemá čo robiť. */
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const posun = () => {
      setBezKurzora(false);
      clearTimeout(id);
      id = setTimeout(() => setBezKurzora(true), 4000);
    };
    posun();
    window.addEventListener("mousemove", posun);
    return () => {
      window.removeEventListener("mousemove", posun);
      clearTimeout(id);
    };
  }, []);

  async function celuObrazovku() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      /* niektoré TV prehliadače to nedovolia — tlačidlo potom len nič neurobí */
    }
  }

  /** prechod, podľa ktorého sa práve prepína — určuje ho prichádzajúca položka */
  const prechodTeraz = items[index]?.transition ?? "fade";
  /** vlastná dĺžka prechodu; platí pre obe položky naraz, inak by sa rozišli */
  const msTeraz = items[index]?.prechodMs;

  /* Prechody ako „vytlačenie" musia hýbať oboma položkami naraz. Odchádzajúca
     preto ešte chvíľu zostáva v obraze s vlastnou triedou — bez toho by
     zmizla skôr, než by ju nová stihla vytlačiť, a z celého prechodu by
     ostalo obyčajné preblikntie. */
  useEffect(() => {
    if (predosly.current === index) return;
    const odisiel = predosly.current;
    predosly.current = index;
    setOdchadzajuci(odisiel);
    const t = setTimeout(() => setOdchadzajuci(null), Math.max(TRVANIE_PRECHODU, (msTeraz ?? 0) + 200));
    return () => clearTimeout(t);
    // Dĺžku berieme pri prepnutí; jej neskoršia zmena prechod nereštartuje.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  return (
    /* Televízor zavesený na výšku aj tak posiela obraz na šírku, takže o 90°
       musí otočiť samotná stránka. Rámec dostane vymenené rozmery a preklopí
       sa; všetko vnútri si potom počíta veľkosti z neho, nie z okna. */
    <div className={`ram ram--${jeNahlad ? "none" : screen.rotation}`}>
      <div
        className={`prehravac prehravac--${screen.orientation}${
          bezKurzora ? " prehravac--bez-kurzora" : ""
        }`}
      >
        {items.length === 0 && (
          <p className="prazdne">
            Obrazovka „{screen.name}" zatiaľ nemá nastavený žiadny obsah.
          </p>
        )}

        {items.map((it, i) => {
          const vidno = i === index;
          const odchadza = i === odchadzajuci;
          /* Prechod určuje PRICHÁDZAJÚCA položka — a platí aj pre odchádzajúcu.
             Inak by sa pri vytláčaní každá hýbala podľa svojho a rozišli by sa. */
          const prechod = vidno || odchadza ? prechodTeraz : it.transition;
          return (
          <div
            className={`polozka polozka--prechod-${prechod}${
              it.kind === "menu" ? " polozka--menu" : ""
            }${vidno ? " polozka--vidno" : ""}${
              odchadza ? " polozka--odchadza" : ""
            }`}
            key={it.id}
            aria-hidden={!vidno}
            style={
              msTeraz && (vidno || odchadza)
                ? ({
                    "--prechod-dlzka": `${msTeraz}ms`,
                    "--prechod-dlzka-kratka": `${msTeraz}ms`,
                    "--prelinanie": `${msTeraz}ms`,
                  } as React.CSSProperties)
                : undefined
            }
          >
            {it.kind === "menu" ? (
              <div
                className={`plocha${maPas(it) ? ` plocha--${it.pas!.poloha}` : ""}`}
                style={{ "--podiel": `${it.pas?.podiel ?? 0}%` } as React.CSSProperties}
              >
                {maPas(it) && <Pas pas={it.pas!} hraj={vidno} />}
                <div className="plocha__menu">
                  {menu ? (
                    <MenuPlocha it={it} screen={screen} menu={menu} hraj={vidno} />
                  ) : (
                    <p className="prazdne">Menu se načítá…</p>
                  )}
                </div>
              </div>
            ) : it.kind === "video" ? (
              <div className={triedaPozadia(it.orez)} data-medium="polozka">
              <video
                style={stylOrezu(it.orez)}
                /* Tu sa počítajú prehratia. `loop` na prvku ZÁMERNE NIE JE:
                   s ním prehliadač udalosť `ended` vôbec nevyšle (overené —
                   chodilo len `seeking`) a bez nej by sa nedalo zistiť, koľko
                   ráz už klip dohral. Pretočenie si preto robíme sami. */
                onEnded={(e) => {
                  // Dohrať môže len to video, ktoré je práve vidieť; ostatné
                  // stoja. Keby predsa prišlo od skrytého, nemá čo počítať.
                  if (i === index) dohralo(e.currentTarget);
                }}
                ref={(el) => {
                  if (el) videa.current.set(it.id, el);
                  else videa.current.delete(it.id);
                }}
                src={it.mediaPath}
                // Zvuk je vypnutý zámerne a natrvalo: prehliadače automatické
                // prehratie so zvukom nedovolia a obísť sa to nedá.
                muted
                playsInline
                preload="auto"
              />
              </div>
            ) : it.kind === "slide" ? (
              slides[it.slideId] ? (
                <SlideView
                  slide={slides[it.slideId]}
                  menu={menu}
                  orientation={screen.orientation}
                  currency={menu?.currency ?? "Kč"}
                />
              ) : null
            ) : (
              <div className={triedaPozadia(it.orez)} data-medium="polozka">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={it.mediaPath} alt="" style={stylOrezu(it.orez)} />
              </div>
            )}
          </div>
          );
        })}

        {!jeNahlad && (
          <button className="celu-obrazovku" onClick={celuObrazovku}>
            Celá obrazovka
          </button>
        )}
      </div>
    </div>
  );
}
