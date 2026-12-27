import { NextResponse } from "next/server";
import { getStore } from "@/lib/storage";
import { isLoggedIn } from "@/lib/session";
import { ocistiPolozku } from "@/lib/storage/polozka";
import { DuplicateSlugError, NotFoundError } from "@/lib/storage/types";
import type { ScreenPatch } from "@/lib/storage/types";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "Neprihlásený" }, { status: 401 });
  }

  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as ScreenPatch;
  const patch: ScreenPatch = {};

  // Slug sa pri premenovaní ZÁMERNE nemení. TV je fyzicky nastavená na
  // konkrétnu adresu; keby sa zmenila s názvom, obrazovka by zhasla a nikto
  // by netušil prečo. Adresa vzniká raz, pri založení obrazovky.
  if (typeof body.name === "string" && body.name.trim()) {
    patch.name = body.name.trim();
  }

  if (body.orientation === "portrait" || body.orientation === "landscape") {
    patch.orientation = body.orientation;
  }

  // Otočenie stránky pre TV zavesenú na výšku. Keď pole v tele nie je,
  // ZÁMERNE sa nepatchuje — inak by uloženie samotného sledu potichu zrušilo
  // otočenie. Nezmyselná hodnota z prehliadača padá na „neotáčať".
  if (body.rotation !== undefined) {
    patch.rotation =
      body.rotation === "left" || body.rotation === "right"
        ? body.rotation
        : "none";
  }

  // Fotky v menu — rovnako ako otočenie sa nepatchuje, keď pole nepríde,
  // a berie sa len skutočná pravdivostná hodnota.
  if (typeof body.menuPhotos === "boolean") {
    patch.menuPhotos = body.menuPhotos;
  }

  if (Array.isArray(body.items)) {
    patch.items = body.items.map(ocistiPolozku);
  }

  try {
    return NextResponse.json(await getStore().updateScreen(id, patch));
  } catch (e) {
    // Stav určuje trieda chyby, nie znenie hlášky — text sa môže zmeniť,
    // trieda je záväzná pre každú implementáciu úložiska.
    if (e instanceof NotFoundError) {
      return NextResponse.json({ error: e.message }, { status: 404 });
    }
    if (e instanceof DuplicateSlugError) {
      return NextResponse.json({ error: e.message }, { status: 409 });
    }
    return NextResponse.json({ error: "Obrazovku sa nepodarilo uložiť" }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "Neprihlásený" }, { status: 401 });
  }
  const { id } = await params;
  await getStore().deleteScreen(id);
  return NextResponse.json({ ok: true });
}
