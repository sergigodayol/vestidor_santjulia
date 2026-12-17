-- Ajustos de la plantilla (executar DESPRÉS de supabase_jugadors.sql). Es pot repetir sense problema.

-- 1) "Biel Godayol Verdaguer" és el mateix jugador que "Biel Godayol petit" (l'altre és el Biel Godayol Bres)
update public.jugadors
   set alias = case when 'Biel Godayol Verdaguer' = any(alias) then alias else array_append(alias, 'Biel Godayol Verdaguer') end
 where lower(nom) = 'biel godayol petit';

-- 2) Santi Jutglà: el delegat (sense compte a l'app), perquè els seus noms no surtin com a "sense associar"
insert into public.jugadors (nom)
select 'Santi Jutglà'
where not exists (select 1 from public.jugadors where lower(nom) = 'santi jutglà');

-- Resultat per revisar
select nom, alias, foto from public.jugadors where lower(nom) like 'biel godayol%' or lower(nom) like 'santi%' order by nom;
