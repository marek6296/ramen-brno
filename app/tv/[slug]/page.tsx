import { notFound } from "next/navigation";
import { getStore } from "@/lib/storage";
import { getSlideStore } from "@/lib/slides";
import Player from "./player";
import Zaloha from "./zaloha";

export const dynamic = "force-dynamic";

export default async function TvPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let screen;
  try {
    screen = await getStore().getScreenBySlug(slug);
  } catch (e) {
    // Databáza neodpovedá (uspatá, výpadok). Televízor nesmie ukázať chybu —
    // nabehne z vlastnej zálohy alebo aspoň s menu a ďalej to skúša.
    console.error(`TV ${slug}: nastavenia sa nepodarilo načítať`, e);
    return <Zaloha slug={slug} />;
  }
  if (!screen) notFound();

  const ids = screen.items
    .filter((i) => i.kind === "slide" && i.slideId)
    .map((i) => i.slideId);
  const zoznam = await getSlideStore().getSlidesByIds(ids).catch(() => []);

  return (
    <Player
      initial={screen}
      initialSlides={Object.fromEntries(zoznam.map((s) => [s.id, s]))}
    />
  );
}
