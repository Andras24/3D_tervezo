-- 006: A CRM-ből átvett és a tesztként felvett vasalatok törlése a TERVEZŐ könyvtárából (2026-12-17).
-- Megmarad: minden Blum katalógustétel (azonosító „blum:…”) és az általános szerkezeti tételek,
-- amikre a geometria / furatkép / vasalatlista épít (polctartó, konfirmát, excenter, tipli,
-- fogantyú, láb). Törlődik a becsült „Pánt 110°” (hw-pant-110) és „Fiókcsúszó 500” (hw-csuszo-500),
-- a CRM-ből átvett tételek és minden más, kézzel / tesztként felvett vasalat.
-- A CRM adatbázisát NEM érinti. Futtasd a tervező adatbázisában (phpMyAdmin → SQL), egyszer.
-- Ha a 005 még nem futott, ez azt is elvégzi (a CRM-tételek is ide tartoznak).

DELETE FROM library_items
WHERE type = 'hardware'
  AND (
    data LIKE '%"crmFittingId"%'
    OR (
      id NOT LIKE 'blum:%'
      AND id NOT IN ('hw-polctarto-5', 'hw-konfirmat', 'hw-excenter', 'hw-tipli-8', 'hw-fogantyu-128', 'hw-lab-100')
    )
  );
