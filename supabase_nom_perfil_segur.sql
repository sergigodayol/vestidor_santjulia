-- Impedeix noms de perfil amb caràcters perillosos (<, >, ", `, &, \) i longituds absurdes.
-- NOT VALID: no toca els perfils que ja existeixen; només valida les altes i canvis nous.
alter table public.perfils drop constraint if exists perfils_nom_real_segur;
alter table public.perfils
  add constraint perfils_nom_real_segur
  check (char_length(trim(nom_real)) between 2 and 60 and nom_real !~ '[<>"`&\\]')
  not valid;

-- OPCIONAL: veure si algun perfil existent té caràcters estranys
-- select id_jugador, nom_real from public.perfils where nom_real ~ '[<>"`&\\]' or char_length(trim(nom_real)) not between 2 and 60;
