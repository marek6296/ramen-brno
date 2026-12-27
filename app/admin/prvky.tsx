"use client";

/** Malé ovládacie prvky editora — každý vyzerá a správa sa všade rovnako. */

export function Prepinac<T extends string>({
  popis,
  hodnota,
  moznosti,
  onZmena,
}: {
  popis: string;
  hodnota: T;
  moznosti: { hodnota: T; popis: string }[];
  onZmena: (v: T) => void;
}) {
  return (
    <div className="prvok">
      <span className="prvok__popis">{popis}</span>
      <div className="prepinac" role="group" aria-label={popis}>
        {moznosti.map((m) => (
          <button
            type="button"
            key={m.hodnota}
            aria-pressed={m.hodnota === hodnota}
            onClick={() => onZmena(m.hodnota)}
          >
            {m.popis}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Posuvnik({
  popis,
  hodnota,
  min,
  max,
  krok = 1,
  text,
  onZmena,
}: {
  popis: string;
  hodnota: number;
  min: number;
  max: number;
  krok?: number;
  text: string;
  onZmena: (v: number) => void;
}) {
  return (
    <label className="prvok posuvnik">
      <span className="prvok__popis">{popis}</span>
      <span className="posuvnik__hodnota" aria-hidden="true">{text}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={krok}
        value={hodnota}
        aria-label={popis}
        aria-valuetext={text}
        style={
          { "--plne": `${((hodnota - min) / (max - min || 1)) * 100}%` } as React.CSSProperties
        }
        onChange={(e) => onZmena(Number(e.target.value))}
      />
    </label>
  );
}

export function Vypinac({
  popis,
  zapnute,
  onZmena,
}: {
  popis: string;
  zapnute: boolean;
  onZmena: (v: boolean) => void;
}) {
  return (
    <label className="vypinac">
      <span>{popis}</span>
      <input
        type="checkbox"
        role="switch"
        checked={zapnute}
        onChange={(e) => onZmena(e.target.checked)}
      />
    </label>
  );
}

export function Cislo({
  popis,
  hodnota,
  min,
  max,
  jednotka,
  onZmena,
}: {
  popis: string;
  hodnota: number;
  min: number;
  max: number;
  jednotka: string;
  onZmena: (v: number) => void;
}) {
  const uloz = (n: number) => onZmena(Math.min(max, Math.max(min, Math.round(n) || min)));
  return (
    <div className="prvok cislo">
      <span className="prvok__popis">{popis}</span>
      <div className="cislo__pole">
        <button type="button" aria-label={`${popis}: menej`} disabled={hodnota <= min} onClick={() => uloz(hodnota - 1)}>
          −
        </button>
        <input
          /* kľúč: po zmene tlačidlami sa pole prekreslí, pri písaní si drží
             rozpísanú hodnotu až do opustenia */
          key={hodnota}
          type="number"
          inputMode="numeric"
          aria-label={popis}
          min={min}
          max={max}
          defaultValue={hodnota}
          onBlur={(e) => uloz(Number(e.target.value))}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        <span>{jednotka}</span>
        <button type="button" aria-label={`${popis}: viac`} disabled={hodnota >= max} onClick={() => uloz(hodnota + 1)}>
          +
        </button>
      </div>
    </div>
  );
}
