"use client";

import { useEffect, useRef } from "react";
import { OREZ_POVODNY } from "@/lib/storage/polozka";
import type { OrezMedia, PasMedia } from "@/lib/storage/types";

/** Štýl orezu. Bod x/y je aj stredom priblíženia, takže 0 % je vždy ľavý
 *  (horný) okraj a 100 % pravý (dolný) — bez ohľadu na priblíženie. */
export function stylOrezu(o: OrezMedia = OREZ_POVODNY): React.CSSProperties {
  const bod = `${o.x}% ${o.y}%`;
  return {
    objectFit: o.vypln ? "cover" : "contain",
    objectPosition: bod,
    transform: o.zoom > 1 ? `scale(${o.zoom})` : undefined,
    transformOrigin: bod,
  };
}

export const triedaPozadia = (o: OrezMedia = OREZ_POVODNY) => `medium medium--${o.pozadie}`;

/**
 * Médium v páse vedľa menu. Hrá dookola, kým je položka vidieť; keď nie je,
 * stojí, aby televízor zbytočne nedekódoval video, ktoré nikto nevidí.
 */
export function Pas({ pas, hraj }: { pas: PasMedia; hraj: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const { od, do: koniec } = pas.orez;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!hraj) {
      el.pause();
      return;
    }
    const strazca = () => {
      if (el.currentTime < od - 0.3 || (koniec > 0 && el.currentTime >= koniec)) {
        el.currentTime = od;
      }
      if (el.paused || el.ended) el.play().catch(() => {});
    };
    const odZaciatku = () => {
      el.currentTime = od;
      el.play().catch(() => {});
    };
    strazca();
    el.addEventListener("ended", odZaciatku);
    el.addEventListener("timeupdate", strazca);
    const id = setInterval(strazca, 500);
    return () => {
      el.removeEventListener("ended", odZaciatku);
      el.removeEventListener("timeupdate", strazca);
      clearInterval(id);
    };
  }, [hraj, od, koniec, pas.mediaPath]);

  return (
    <div className={`${triedaPozadia(pas.orez)} pas-media`} data-medium="pas">
      {pas.mediaPath &&
        (pas.kind === "video" ? (
          <video
            ref={ref}
            src={pas.mediaPath}
            style={stylOrezu(pas.orez)}
            muted
            playsInline
            preload="auto"
          />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={pas.mediaPath} alt="" style={stylOrezu(pas.orez)} />
        ))}
    </div>
  );
}
