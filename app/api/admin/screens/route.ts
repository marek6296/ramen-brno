import { NextResponse } from "next/server";
import { getStore } from "@/lib/storage";
import { normalizeSlug } from "@/lib/storage/slug";
import { isLoggedIn } from "@/lib/session";
import { jeSablona, polozkySablony } from "@/lib/sablony";
import { DuplicateSlugError, NotFoundError } from "@/lib/storage/types";
import type { Orientation, Rotation } from "@/lib/storage/types";

export async function GET() {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "Neprihlásený" }, { status: 401 });
  }
  return NextResponse.json(await getStore().listScreens());
}

export async function POST(req: Request) {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "Neprihlásený" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    orientation?: Orientation;
    rotation?: Rotation;
    /** hotový layout, z ktorého TV vznikne */
    sablona?: string;
    /** id TV, ktorej nastavenia sa majú skopírovať */
    kopiaZ?: string;
  };

  const name = (body.name ?? "").trim();
  if (!name) {
    return NextResponse.json({ error: "Názov nesmie byť prázdny" }, { status: 400 });
  }

  const slug = normalizeSlug(name);
  if (!slug) {
    return NextResponse.json(
      { error: "Z názvu sa nedá urobiť adresa — použi písmená alebo číslice" },
      { status: 400 },
    );
  }

  const vzor = body.kopiaZ ? await getStore().getScreen(body.kopiaZ).catch(() => null) : null;
  if (body.kopiaZ && !vzor) {
    return NextResponse.json({ error: "TV, ktorú chceš skopírovať, už neexistuje" }, { status: 404 });
  }

  const orientation: Orientation =
    vzor?.orientation ?? (body.orientation === "portrait" ? "portrait" : "landscape");

  // Otáča sa len doska na výšku — doska na šírku sa na TV nikdy neotáča,
  // takže pri nej je otočenie vždy „neotáčať". Nezmysel z prehliadača padá
  // rovnako na „neotáčať".
  const rotation: Rotation = vzor
    ? vzor.rotation
    : orientation === "portrait" &&
    (body.rotation === "left" || body.rotation === "right")
      ? body.rotation
      : "none";
  const items =
    vzor?.items ?? (jeSablona(body.sablona) ? polozkySablony(body.sablona, orientation) : []);

  try {
    let screen = await getStore().createScreen({ name, slug, orientation, rotation });
    if (items.length || vzor?.menuPhotos) {
      screen = await getStore().updateScreen(screen.id, {
        items,
        ...(vzor?.menuPhotos ? { menuPhotos: true } : {}),
      });
    }
    return NextResponse.json(screen, { status: 201 });
  } catch (e) {
    // Stav určuje trieda chyby, nie znenie hlášky — text sa môže zmeniť,
    // trieda je záväzná pre každú implementáciu úložiska.
    if (e instanceof NotFoundError) {
      return NextResponse.json({ error: e.message }, { status: 404 });
    }
    if (e instanceof DuplicateSlugError) {
      return NextResponse.json({ error: e.message }, { status: 409 });
    }
    return NextResponse.json(
      { error: "Obrazovku sa nepodarilo založiť" },
      { status: 500 },
    );
  }
}
