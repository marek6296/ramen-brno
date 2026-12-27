"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SABLONY_TV, type Sablona } from "@/lib/sablony";
import type { Orientation, Screen } from "@/lib/storage/types";
import { Prepinac } from "./prvky";

/** kresbička layoutu — klient vyberá očami, nie čítaním */
function Kresba({ s, o }: { s: Sablona; o: Orientation }) {
  return (
    <span className={`kresba kresba--${o} kresba--${s}`} aria-hidden="true">
      {s !== "menu" && <i className="kresba__video">▶</i>}
      {s !== "media" && (
        <i className="kresba__menu">
          <b /><b /><b /><b /><b /><b />
        </i>
      )}
    </span>
  );
}

export default function NovaTv({ tv, onZavri }: { tv: Screen[]; onZavri: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [sablona, setSablona] = useState<Sablona>("menu");
  const [kopiaZ, setKopiaZ] = useState("");
  const [stav, setStav] = useState<"" | "zaklada">("");
  const [chyba, setChyba] = useState("");

  useEffect(() => dialog.current?.showModal(), []);

  async function zaloz(e: React.FormEvent) {
    e.preventDefault();
    setStav("zaklada");
    setChyba("");
    try {
      const r = await fetch("/api/admin/screens", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          kopiaZ
            ? { name, kopiaZ }
            : {
                name,
                orientation,
                sablona,
                // Prehrávač otáča len vtedy, keď TV posiela obraz na šírku.
                rotation: orientation === "portrait" ? "right" : "none",
              },
        ),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      router.push(`/admin/screens/${(data as Screen).id}`);
    } catch (err) {
      setChyba((err as Error).message || "TV sa nepodarilo vytvoriť, skús to znova");
      setStav("");
    }
  }

  return (
    <dialog className="okno" ref={dialog} onClose={onZavri} aria-labelledby="nova-tv">
      <form onSubmit={zaloz}>
        <header className="okno__hlava">
          <h2 id="nova-tv">Nová TV</h2>
          <button type="button" className="ikona" aria-label="Zavrieť" onClick={() => dialog.current?.close()}>
            ×
          </button>
        </header>

        <label className="prvok">
          <span className="prvok__popis">Názov</span>
          <input
            type="text"
            value={name}
            maxLength={60}
            autoFocus
            placeholder="napríklad TV pri okne"
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        {!kopiaZ && (
          <>
            <Prepinac
              popis="Ako TV visí"
              hodnota={orientation}
              moznosti={[
                { hodnota: "portrait", popis: "Na výšku" },
                { hodnota: "landscape", popis: "Na šírku" },
              ]}
              onZmena={setOrientation}
            />
            <div className="sablony" role="group" aria-label="Layout">
              {SABLONY_TV.map((s) => (
                <button
                  type="button"
                  key={s.hodnota}
                  aria-pressed={s.hodnota === sablona}
                  onClick={() => setSablona(s.hodnota)}
                >
                  <Kresba s={s.hodnota} o={orientation} />
                  <strong>{s.popis}</strong>
                  <small>{s.rada}</small>
                </button>
              ))}
            </div>
          </>
        )}

        {tv.length > 0 && (
          <label className="prvok">
            <span className="prvok__popis">Alebo skopírovať nastavenia z inej TV</span>
            <select value={kopiaZ} onChange={(e) => setKopiaZ(e.target.value)}>
              <option value="">Nekopírovať</option>
              {tv.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {chyba && <p className="chyba" role="alert">{chyba}</p>}
        <footer className="okno__pata">
          <button type="submit" className="tl tl--hlavne" disabled={!name.trim() || stav !== ""}>
            {stav ? "Vytváram…" : "Vytvoriť TV"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
