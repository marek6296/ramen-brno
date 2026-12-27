"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Screen } from "@/lib/storage/types";
import NovaTv from "./nova-tv";
import Ramik from "./ramik";
import "./studio.css";

function pocetPoloziek(n: number) {
  if (n === 0) return "Zatiaľ prázdna";
  if (n === 1) return "1 položka v slede";
  return n < 5 ? `${n} položky v slede` : `${n} položiek v slede`;
}

function Adresa({ cesta }: { cesta: string }) {
  const [host, setHost] = useState("");
  const [stav, setStav] = useState("Kopírovať");
  useEffect(() => setHost(location.host), []);
  async function kopiruj() {
    try {
      await navigator.clipboard.writeText(`${location.origin}${cesta}`);
      setStav("Skopírované");
    } catch {
      setStav("Nejde to");
    }
    setTimeout(() => setStav("Kopírovať"), 2000);
  }
  return (
    <p className="tv__adresa">
      <a href={cesta} target="_blank" rel="noopener" title="Otvoriť na novej karte">
        {host}
        {cesta === "/" ? "" : cesta}
      </a>
      <button type="button" className="tl tl--ticho tl--male" onClick={kopiruj} aria-live="polite">
        {stav}
      </button>
    </p>
  );
}

export default function ScreensList({ initial }: { initial: Screen[] }) {
  const router = useRouter();
  const [screens, setScreens] = useState(initial);
  const [nova, setNova] = useState(false);
  /* Mazanie je dvojkrokové: prvé ťuknutie sa spýta, druhé zmaže. */
  const [pytaSa, setPytaSa] = useState<string | null>(null);
  const [chyba, setChyba] = useState("");

  useEffect(() => {
    if (!pytaSa) return;
    const t = setTimeout(() => setPytaSa(null), 6000);
    return () => clearTimeout(t);
  }, [pytaSa]);

  async function zmaz(s: Screen) {
    if (pytaSa !== s.id) return setPytaSa(s.id);
    setPytaSa(null);
    setChyba("");
    const r = await fetch(`/api/admin/screens/${s.id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) return setChyba(`${s.name} sa nepodarilo zmazať, skús to znova.`);
    setScreens((z) => z.filter((x) => x.id !== s.id));
  }

  async function odhlas() {
    await fetch("/api/admin/login", { method: "DELETE" });
    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <div className="siroky">
      <header className="hlavicka">
        <h1>Televízory</h1>
        <div className="hlavicka__akcie">
          <button className="tl tl--tmave" onClick={odhlas}>Odhlásiť</button>
          <button className="tl tl--hlavne" onClick={() => setNova(true)}>Nová TV</button>
        </div>
      </header>
      {chyba && <p className="chyba" role="alert">{chyba}</p>}

      <div className="televizory">
        {/* Hlavná TV je tu len na pohľad. Zámerne nemá tlačidlo Upraviť. */}
        <article className="tv">
          <Ramik orientacia="landscape" src="/" nazov="Náhľad hlavnej TV" />
          <div className="tv__telo">
            <h2>Hlavná TV</h2>
            <p className="ticho">Pevné rozloženie, menu sa mení v ChoiceQR</p>
            <Adresa cesta="/" />
            <div className="tv__akcie">
              <span className="zamok">Zamknutá, nedá sa omylom zmeniť</span>
            </div>
          </div>
        </article>

        {screens.map((s) => (
          <article className="tv" key={s.id}>
            {s.items.length ? (
              <Ramik
                orientacia={s.orientation}
                src={`/nahlad?id=${s.id}&v=${s.updatedAt}`}
                nazov={`Náhľad ${s.name}`}
              />
            ) : (
              <Link className="ramik ramik--prazdny" href={`/admin/screens/${s.id}`}>
                Pridať obsah
              </Link>
            )}
            <div className="tv__telo">
              <h2>{s.name}</h2>
              <p className="ticho">
                {s.orientation === "portrait" ? "Na výšku" : "Na šírku"}, {pocetPoloziek(s.items.length).toLowerCase()}
              </p>
              <Adresa cesta={`/tv/${s.slug}`} />
              <div className="tv__akcie">
                <Link className="tl tl--hlavne" href={`/admin/screens/${s.id}`}>Upraviť</Link>
                <button
                  className={pytaSa === s.id ? "tl tl--zle-potvrd" : "tl tl--zle"}
                  onClick={() => zmaz(s)}
                >
                  {pytaSa === s.id ? "Naozaj zmazať?" : "Zmazať"}
                </button>
              </div>
            </div>
          </article>
        ))}

        <button className="tv tv--nova" onClick={() => setNova(true)}>
          <span aria-hidden="true">+</span>
          Nová TV
        </button>
      </div>

      {nova && <NovaTv tv={screens} onZavri={() => setNova(false)} />}
    </div>
  );
}
