"use client";

import { useEffect, useRef, useState } from "react";
import type { Orientation } from "@/lib/storage/types";

/**
 * Zmenšený televízor. Vnútri je stránka v SKUTOČNOM rozlíšení TV a zmenšuje
 * sa až celá naraz — písmo sa tak zalomí presne ako na stene. Keby sa
 * kreslila rovno malá, sadzba by vyšla inak a náhľad by klamal.
 */
export default function Ramik({
  orientacia,
  src,
  nazov,
  ramRef,
  zivy = false,
  onMierka,
}: {
  orientacia: Orientation;
  src: string;
  nazov: string;
  ramRef?: React.Ref<HTMLIFrameElement>;
  /** true = dá sa doň siahať (editor); inak je to len obrázok */
  zivy?: boolean;
  onMierka?: (m: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [mierka, setMierka] = useState(0);
  const [w, h] = orientacia === "portrait" ? [1080, 1920] : [1920, 1080];

  useEffect(() => onMierka?.(mierka), [mierka, onMierka]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const zmeraj = () => {
      const s = getComputedStyle(el);
      const okraj = parseFloat(s.paddingLeft) * 2;
      setMierka(Math.max(0, Math.min((el.clientWidth - okraj) / w, (el.clientHeight - okraj) / h)));
    };
    zmeraj();
    const o = new ResizeObserver(zmeraj);
    o.observe(el);
    return () => o.disconnect();
  }, [w, h]);

  return (
    <div className="ramik" ref={box}>
      <div className="ramik__tv" style={{ width: w * mierka, height: h * mierka }}>
        <iframe
          ref={ramRef}
          src={src}
          title={nazov}
          loading={zivy ? "eager" : "lazy"}
          tabIndex={zivy ? undefined : -1}
          style={{
            width: w,
            height: h,
            transform: `scale(${mierka})`,
            pointerEvents: zivy ? undefined : "none",
          }}
        />
      </div>
    </div>
  );
}
