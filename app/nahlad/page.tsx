import { notFound } from "next/navigation";
import { getStore } from "@/lib/storage";
import { getSlideStore } from "@/lib/slides";
import { isLoggedIn } from "@/lib/session";
import Nahlad from "./nahlad";

export const dynamic = "force-dynamic";
export const metadata = { title: "Náhľad" };

/**
 * Obsah rámika s náhľadom v adminovi. Mimo `/admin`, lebo tamojší layout
 * pridáva navigáciu a vlastné písma — tu má byť len to, čo na televízore.
 *
 * `?id=` = stojaci obrázok uloženej TV (zoznam); bez neho čaká na stav
 * z editora.
 */
export default async function NahladPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  if (!(await isLoggedIn())) notFound();
  const { id } = await searchParams;
  if (!id) return <Nahlad />;

  const screen = await getStore().getScreen(id);
  if (!screen) notFound();
  const ids = screen.items.filter((i) => i.slideId).map((i) => i.slideId);
  const slidy = await getSlideStore().getSlidesByIds(ids).catch(() => []);
  return (
    <Nahlad
      pociatok={{
        screen,
        slides: Object.fromEntries(slidy.map((s) => [s.id, s])),
        index: 0,
        hraj: false,
        vyber: null,
        mierka: 1,
      }}
    />
  );
}
