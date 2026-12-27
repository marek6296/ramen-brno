import { NextResponse } from "next/server";
import { isLoggedIn } from "@/lib/session";
import { mediaJeDostupne, podpisNahratia } from "@/lib/media";
import { MAX_MEDIA_B, POVOLENE_MEDIA } from "@/lib/media-typy";

/**
 * Jednorazová adresa, na ktorú prehliadač nahrá súbor PRIAMO do Supabase.
 * Cez náš server to nejde: Vercel odmietne telo väčšie než 4,5 MB, takže by
 * neprešlo skoro žiadne video. Service role kľúč pritom ostáva na serveri —
 * adresa platí len pre tento jeden súbor.
 */
export async function POST(req: Request) {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "Neprihlásený" }, { status: 401 });
  }
  if (!mediaJeDostupne()) {
    return NextResponse.json(
      { error: "Nahrávanie médií vyžaduje pripojenú databázu" },
      { status: 503 },
    );
  }
  const b = (await req.json().catch(() => ({}))) as {
    name?: string; type?: string; size?: number;
  };
  if (!b.name || !POVOLENE_MEDIA.includes(String(b.type))) {
    return NextResponse.json(
      { error: "Tento formát sa nahrať nedá. Povolené sú JPEG, PNG, WebP, SVG a MP4." },
      { status: 415 },
    );
  }
  if (Number(b.size) > MAX_MEDIA_B) {
    return NextResponse.json(
      { error: `Súbor má ${(Number(b.size) / 1024 / 1024).toFixed(0)} MB, maximum je 50 MB.` },
      { status: 413 },
    );
  }
  try {
    return NextResponse.json(await podpisNahratia(b.name, Number(b.size) || 0));
  } catch (e) {
    console.error("Podpis nahratia zlyhal", e);
    return NextResponse.json({ error: "Súbor sa nepodarilo nahrať" }, { status: 500 });
  }
}
