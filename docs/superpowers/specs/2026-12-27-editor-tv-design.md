# Editor TV — návrh (schválený 27. 12. 2026)

**Prečo:** klient si má TV nastavovať sám, bez volania vývojárovi.

**Nedotknuteľné:** hlavná TV (`/`) — `app/page.tsx`, `app/board.tsx`,
`app/globals.css`, `app/layout.tsx`, `lib/menu.ts`, `app/api/menu/route.ts`.
V adminovi je viditeľná, ale zamknutá. TV2 (`/tv/tv-pri-bare`) vyzerá rovnako,
kým ju niekto neupraví.

## Čo klient dostane

- **Nová TV** z layoutu (na šírku / na výšku × menu, menu s videom, videá
  a obrázky) alebo ako kópia existujúcej. Každá má vlastnú adresu.
- **Editor** so živým náhľadom, sledom a panelom Obsah / Vzhľad / Prechod / TV.
- **Menu:** veľkosti textov, kategórie (výber a poradie), čo sa ukazuje, téma.
- **Video a obrázok:** vyplniť/celé, posun a priblíženie v náhľade, začiatok
  a koniec, nahrávanie priamo do úložiska (do 50 MB).
- **Prechody** s ukážkou a rýchlosťou.
- **Výpadky:** denné prebudenie databázy; bez databázy TV ukáže menu.

## Ako

- Nastavenia žijú v existujúcom jsonb `screens.items` → **žiadna migrácia**.
  Chýbajúce pole = pôvodné správanie.
- Doska na šírku pre TV z adminu je kópia (`app/board-sirka.*`, prefix `bs-`,
  jednotky `cqh`), aby úpravy nemohli zasiahnuť hlavnú TV.
- Náhľad je `<iframe>` v skutočnom rozlíšení TV, len zmenšený — sadzba sa meria
  presne ako na televízore. Beží v ňom ten istý prehrávač.
- Zvážené a zamietnuté: konfigurovateľná spoločná doska (riziko pre hlavnú TV);
  nové stĺpce v databáze (klient by musel spúšťať SQL).

## Doplnok 28. 12.: voľné rozloženie

Menu sa dá poskladať z blokov (kategória, nudle, prídavky, text, médium):
pásy pod sebou → stĺpce → bloky. Žiadne pevné súradnice, aby rozloženie držalo
aj po pridaní jedál v ChoiceQR. `lib/rozlozenie.ts` + `app/board-bloky.*`.

- V náhľade klik otvorí nastavenie toho, na čo klient klikol; bloky, jedlá aj
  šírky stĺpcov sa dajú ťahať (`app/nahlad/uchop.tsx`).
- Nové TV majú voľné rozloženie rovno. Staré (bez `menu.rozlozenie`) ostávajú
  na pôvodnej doske, kým si ho klient nezapne.
