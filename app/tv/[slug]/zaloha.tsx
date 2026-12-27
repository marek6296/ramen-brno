"use client";

import { useEffect, useState } from "react";
import { polozkaMenu } from "@/lib/sablony";
import type { Slide } from "@/lib/slides/types";
import type { Screen } from "@/lib/storage/types";
import Player, { klucZalohy } from "./player";

type Stav = { screen: Screen; slides: Record<string, Slide> };

/**
 * TV, keď databáza neodpovedá. Použije nastavenie, ktoré si tento televízor
 * odložil naposledy; ak žiadne nemá, ukáže živé menu (to databázu
 * nepotrebuje). Prehrávač sa ďalej pýta servera a hneď ako databáza nabehne,
 * prejde na skutočné nastavenie sám.
 */
export default function Zaloha({ slug }: { slug: string }) {
  const [stav, setStav] = useState<Stav | null>(null);

  useEffect(() => {
    try {
      const ulozene = JSON.parse(localStorage.getItem(klucZalohy(slug)) ?? "") as Stav;
      if (Array.isArray(ulozene?.screen?.items)) {
        setStav({ screen: { ...ulozene.screen, updatedAt: 0 }, slides: ulozene.slides ?? {} });
        return;
      }
    } catch {
      /* žiadna alebo poškodená záloha */
    }
    setStav({
      screen: {
        id: "zaloha",
        slug,
        name: slug,
        orientation: window.innerHeight > window.innerWidth ? "portrait" : "landscape",
        rotation: "none",
        menuPhotos: false,
        items: [polozkaMenu()],
        updatedAt: 0,
      },
      slides: {},
    });
  }, [slug]);

  return stav ? <Player initial={stav.screen} initialSlides={stav.slides} /> : null;
}
