/**
 * Tvar média oddelene od `lib/media.ts` zámerne.
 *
 * `lib/media.ts` siaha na service role kľúč, takže je výhradne serverový a
 * nesmie sa objaviť v importoch klientskeho komponentu. Editor v adminovi ale
 * ten tvar potrebuje poznať — a typy sú tu samé, bez jediného riadku kódu,
 * takže z tohto súboru sa do prehliadača nemá čo dostať.
 */
export type MediaFile = {
  /** názov súboru v buckete — to, čím sa adresuje pri mazaní */
  path: string;
  /** verejná adresa, ktorú dostane televízor */
  url: string;
  /** názov na zobrazenie obsluhe (zhodný s `path`) */
  name: string;
  sizeB: number;
  kind: "image" | "video";
};

/** čo bucket pustí — musí sedieť s nastavením bucketu `tv-media` */
export const POVOLENE_MEDIA: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/svg+xml",
  "video/mp4",
];

/** 50 MB, rovnako ako limit bucketu */
export const MAX_MEDIA_B = 50 * 1024 * 1024;
