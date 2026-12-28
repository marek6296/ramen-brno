import { ocistiNastavenia } from "./menu-nastavenia";
import { OREZ_NOVY } from "./storage/polozka";
import type { Orientation, PlaylistItem } from "./storage/types";

/** Hotové layouty, z ktorých klient zakladá novú TV. */
export type Sablona = "menu" | "menu-video" | "media";

export const SABLONY_TV: { hodnota: Sablona; popis: string; rada: string }[] = [
  { hodnota: "menu", popis: "Menu", rada: "Živé menu cez celú obrazovku" },
  { hodnota: "menu-video", popis: "Menu s videom", rada: "Menu a vedľa neho video alebo obrázok" },
  { hodnota: "media", popis: "Videá a obrázky", rada: "Vlastné médiá, ktoré sa striedajú" },
];

export const jeSablona = (v: unknown): v is Sablona =>
  SABLONY_TV.some((s) => s.hodnota === v);

export const novyId = () => `${Date.now()}-${Math.round(Math.random() * 1e6)}`;

export function polozkaMenu(): PlaylistItem {
  return {
    id: novyId(),
    kind: "menu",
    mediaPath: "",
    durationS: 30,
    transition: "fade",
    repeats: 1,
    slideId: "",
    menu: ocistiNastavenia({ rozlozenie: { pasy: [] } }),
  };
}

export function polozkySablony(s: Sablona, orientacia: Orientation): PlaylistItem[] {
  if (s === "media") return [];
  const menu = polozkaMenu();
  if (s === "menu-video") {
    menu.pas = {
      poloha: orientacia === "portrait" ? "hore" : "vpravo",
      podiel: orientacia === "portrait" ? 30 : 35,
      kind: "video",
      mediaPath: "",
      orez: OREZ_NOVY,
    };
  }
  return [menu];
}
