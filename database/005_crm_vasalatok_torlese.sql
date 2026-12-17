-- 005: A CRM szerelvénytárából korábban átvett vasalatok törlése a TERVEZŐ könyvtárából.
-- Ezek kézzel bevitt, nem valós adatok voltak; a Blum katalógus tételei maradnak.
-- A CRM adatbázisát NEM érinti. Futtasd a tervező adatbázisában (phpMyAdmin → SQL), egyszer.
DELETE FROM library_items
WHERE type = 'hardware'
  AND data LIKE '%"crmFittingId"%';
