"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_MEDIA_B, POVOLENE_MEDIA, type MediaFile } from "@/lib/media-typy";
import type { Slide } from "@/lib/slides/types";

/** časová pečiatka pred názvom je naša, klient ju vidieť nemá */
export const citatelnyNazov = (n = "") =>
  decodeURIComponent(n.split("/").pop() ?? "").replace(/^\d{10,}-/, "");

/** Obrázok alebo prvý záber videa. `#t=` a `metadata` = video sa nesťahuje celé. */
export function Miniatura({ kind, src }: { kind: "image" | "video"; src: string }) {
  if (!src) return null;
  return kind === "video" ? (
    <video src={`${src}#t=0.5`} preload="metadata" muted playsInline tabIndex={-1} />
  ) : (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img src={src} alt="" loading="lazy" />
  );
}

/** Nahrá súbor priamo do úložiska a priebežne hlási, koľko percent je hotových. */
async function nahraj(f: File, onPercent: (p: number) => void): Promise<MediaFile> {
  const r = await fetch("/api/admin/media/podpis", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: f.name, type: f.type, size: f.size }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "Súbor sa nepodarilo nahrať");
  await new Promise<void>((ok, zle) => {
    const x = new XMLHttpRequest();
    x.open("PUT", d.adresa);
    x.setRequestHeader("content-type", f.type);
    x.upload.onprogress = (e) => e.lengthComputable && onPercent(Math.round((e.loaded / e.total) * 100));
    x.onload = () =>
      x.status < 300 ? ok() : zle(new Error(`Úložisko súbor odmietlo (chyba ${x.status})`));
    x.onerror = () => zle(new Error("Spojenie vypadlo, skús to znova"));
    x.send(f);
  });
  return d.subor as MediaFile;
}

export default function Kniznica({
  nadpis,
  media,
  slidy,
  dostupne,
  lenMedia,
  onMedia,
  onMenu,
  onSlide,
  onZoznam,
  onZavri,
}: {
  nadpis: string;
  media: MediaFile[];
  slidy: Slide[];
  dostupne: boolean;
  /** výber súboru do už existujúcej položky — menu ani slidy tam nepatria */
  lenMedia: boolean;
  onMedia: (m: MediaFile) => void;
  onMenu: () => void;
  onSlide: (s: Slide) => void;
  onZoznam: (z: MediaFile[]) => void;
  onZavri: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const vyber = useRef<HTMLInputElement>(null);
  const [priebeh, setPriebeh] = useState<{ nazov: string; p: number } | null>(null);
  const [chyba, setChyba] = useState("");
  const [nadOknom, setNadOknom] = useState(false);
  const [pytaSa, setPytaSa] = useState("");

  useEffect(() => dialog.current?.showModal(), []);

  async function prijmi(subory: File[]) {
    setChyba("");
    let zoznam = media;
    for (const f of subory) {
      if (!POVOLENE_MEDIA.includes(f.type)) {
        setChyba(
          /quicktime/.test(f.type) || /\.mov$/i.test(f.name)
            ? `${f.name}: video z iPhonu (MOV) TV neprehrá. Ulož ho ako MP4.`
            : `${f.name}: tento formát sa nahrať nedá. Použi MP4, JPEG, PNG, WebP alebo SVG.`,
        );
        continue;
      }
      if (f.size > MAX_MEDIA_B) {
        setChyba(`${f.name} má ${Math.round(f.size / 1024 / 1024)} MB, najviac môže mať 50 MB. Zmenši ho alebo skráť.`);
        continue;
      }
      try {
        setPriebeh({ nazov: f.name, p: 0 });
        const m = await nahraj(f, (p) => setPriebeh({ nazov: f.name, p }));
        zoznam = [m, ...zoznam];
        onZoznam(zoznam);
      } catch (e) {
        setChyba((e as Error).message);
      }
    }
    setPriebeh(null);
    if (vyber.current) vyber.current.value = "";
  }

  async function zmaz(m: MediaFile) {
    if (pytaSa !== m.path) return setPytaSa(m.path);
    setPytaSa("");
    const r = await fetch(`/api/admin/media?path=${encodeURIComponent(m.path)}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) return setChyba("Súbor sa nepodarilo zmazať, skús to znova.");
    onZoznam(media.filter((x) => x.path !== m.path));
  }

  return (
    <dialog
      className={`okno okno--siroke${nadOknom ? " okno--pusti" : ""}`}
      ref={dialog}
      onClose={onZavri}
      aria-labelledby="kniznica"
      onDragOver={(e) => { e.preventDefault(); if (dostupne) setNadOknom(true); }}
      onDragLeave={(e) => { if (e.target === e.currentTarget) setNadOknom(false); }}
      onDrop={(e) => {
        e.preventDefault();
        setNadOknom(false);
        if (dostupne && !priebeh) prijmi([...e.dataTransfer.files]);
      }}
    >
      <header className="okno__hlava">
        <h2 id="kniznica">{nadpis}</h2>
        <button type="button" className="ikona" aria-label="Zavrieť" onClick={() => dialog.current?.close()}>×</button>
      </header>

      {!lenMedia && (
        <>
          <h3>Menu a slidy</h3>
          <div className="kniznica">
            <button type="button" className="polozka-kn polozka-kn--menu" onClick={onMenu}>
              <span className="polozka-kn__obraz">Menu</span>
              <span className="polozka-kn__nazov">Živé z ChoiceQR</span>
            </button>
            {slidy.map((s) => (
              <button type="button" className="polozka-kn" key={s.id} onClick={() => onSlide(s)}>
                <span className="polozka-kn__obraz polozka-kn__obraz--slide">Slide</span>
                <span className="polozka-kn__nazov">{s.name}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <h3>Videá a obrázky</h3>
      {dostupne ? (
        <button type="button" className="nahrat" disabled={!!priebeh} onClick={() => vyber.current?.click()}>
          {priebeh ? (
            <>
              <strong>Nahrávam {priebeh.nazov}</strong>
              <progress max={100} value={priebeh.p}>{priebeh.p} %</progress>
            </>
          ) : (
            <>
              <strong>Nahrať súbory</strong>
              <small>Ťukni alebo ich sem pretiahni. MP4, JPEG, PNG, WebP, SVG do 50 MB. Videá hrajú bez zvuku.</small>
            </>
          )}
        </button>
      ) : (
        <p className="ticho">Nahrávanie potrebuje pripojenú databázu.</p>
      )}
      <input
        ref={vyber}
        className="skryte-pole"
        type="file"
        multiple
        accept={POVOLENE_MEDIA.join(",")}
        aria-label="Súbory na nahratie"
        onChange={(e) => prijmi([...(e.target.files ?? [])])}
      />
      {chyba && <p className="chyba" role="alert">{chyba}</p>}

      <div className="kniznica">
        {media.map((m) => (
          <div className="polozka-kn" key={m.path}>
            <button type="button" className="polozka-kn__plocha" onClick={() => onMedia(m)}>
              <span className="polozka-kn__obraz">
                <Miniatura kind={m.kind} src={m.url} />
                {m.kind === "video" && <i aria-hidden="true">▶</i>}
              </span>
              <span className="polozka-kn__nazov">{citatelnyNazov(m.name)}</span>
            </button>
            <button
              type="button"
              className={`polozka-kn__zmaz${pytaSa === m.path ? " polozka-kn__zmaz--pyta" : ""}`}
              aria-label={`Zmazať súbor ${citatelnyNazov(m.name)}`}
              onClick={() => zmaz(m)}
            >
              {pytaSa === m.path ? "Zmazať?" : "×"}
            </button>
          </div>
        ))}
      </div>
    </dialog>
  );
}
