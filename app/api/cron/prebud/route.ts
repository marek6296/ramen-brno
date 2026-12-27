import { NextResponse } from "next/server";
import { getSlideStore } from "@/lib/slides";
import { getStore } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * Denné prebudenie databázy (viď `vercel.json`). Supabase na bezplatnej
 * tarife projekt po týždni bez dopytov uspí a TV z adminu potom nemajú odkiaľ
 * vziať nastavenia — stalo sa to v októbri 2026. Nič nemení ani neprezrádza.
 */
export async function GET(req: Request) {
  const tajne = process.env.CRON_SECRET;
  if (tajne && req.headers.get("authorization") !== `Bearer ${tajne}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    await getStore().listScreens();
    await getSlideStore().listSlides();
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("Prebudenie databázy zlyhalo", e);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
