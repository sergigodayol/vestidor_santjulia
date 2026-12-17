-- =========================================================
-- CF Sant Julià — Plantilla de jugadors amb àlies i foto (auditoria E3 + E7)
-- Executa-ho sencer al SQL Editor de Supabase (DESPRÉS de supabase_gestors.sql).
-- Es pot repetir sense perdre dades ni duplicar jugadors.
--
--  * Taula jugadors: un nom oficial per jugador + els altres noms amb què apareix
--    (àlies, p. ex. "Francisco Lendinez" = "Kiko Lendinez") + el fitxer de la foto.
--  * L'app l'usa per trobar la foto correcta i per ajuntar multes i punts d'un mateix
--    jugador encara que el nom estigui escrit diferent.
--  * No es toca cap altra taula. Si no existís, l'app funciona com abans.
--  * No hi ha correus a la taula: tothom la pot llegir, només l'admin la pot canviar.
-- =========================================================

create table if not exists public.jugadors (
  id     uuid primary key default gen_random_uuid(),
  nom    text not null,
  alias  text[] not null default '{}',
  foto   text,
  actiu  boolean not null default true,
  constraint jugadors_nom_segur   check (char_length(nom) between 2 and 60 and nom !~ '[<>"`&\\]'),
  constraint jugadors_alias_segur check (array_to_string(alias, '|') !~ '[<>"`&\\]'),
  constraint jugadors_foto_segura check (foto is null or foto ~ '^[A-Za-z0-9_.-]{1,80}\.(jpg|jpeg|png|webp)$')
);
create unique index if not exists jugadors_nom_unic on public.jugadors (lower(nom));

alter table public.jugadors enable row level security;
drop policy if exists jugadors_llegir     on public.jugadors;
drop policy if exists jugadors_inserir    on public.jugadors;
drop policy if exists jugadors_actualitzar on public.jugadors;
drop policy if exists jugadors_esborrar   on public.jugadors;
create policy jugadors_llegir      on public.jugadors for select to authenticated using (true);
create policy jugadors_inserir     on public.jugadors for insert to authenticated with check (public.es_admin());
create policy jugadors_actualitzar on public.jugadors for update to authenticated using (public.es_admin()) with check (public.es_admin());
create policy jugadors_esborrar    on public.jugadors for delete to authenticated using (public.es_admin());
revoke all on public.jugadors from anon, authenticated;
grant select, insert, update, delete on public.jugadors to authenticated;

-- Ajuda interna: paraules d'un nom sense accents ni majúscules
create or replace function public._paraules_nom(t text)
returns text[] language sql immutable as $$
  select coalesce(array_agg(x order by x), '{}')
  from unnest(string_to_array(
    regexp_replace(lower(translate(coalesce(t, ''),
      'ÀÁÂÄàáâäÈÉÊËèéêëÌÍÎÏìíîïÒÓÔÖòóôöÙÚÛÜùúûüÇçÑñ',
      'AAAAaaaaEEEEeeeeIIIIiiiiOOOOooooUUUUuuuuCcNn')), '[^a-z0-9 ]', ' ', 'g'), ' ')) x
  where x <> ''
$$;

-- "Martí Oller" coincideix amb "Martí Oller Brunet" (les paraules del més curt són al més llarg)
create or replace function public._nom_coincideix(a text, b text)
returns boolean language sql immutable as $$
  select public._paraules_nom(a) <> '{}' and public._paraules_nom(b) <> '{}'
     and (public._paraules_nom(a) <@ public._paraules_nom(b) or public._paraules_nom(b) <@ public._paraules_nom(a))
$$;

-- Omple la plantilla amb els noms que ja existeixen (sense duplicar els que s'assemblen)
do $$
declare r record;
begin
  -- 1) Els noms de l'equip: ranking d'entrenos (el més llarg primer)
  for r in select nom from (select distinct trim(nom_jugador) as nom from public.punts_entreno
                            where nom_jugador is not null and trim(nom_jugador) <> '') s
           order by char_length(nom) desc, nom loop
    if not exists (select 1 from public.jugadors j
                   where public._nom_coincideix(j.nom, r.nom)
                      or exists (select 1 from unnest(j.alias) a where public._nom_coincideix(a, r.nom))) then
      insert into public.jugadors (nom) values (r.nom) on conflict do nothing;
    end if;
  end loop;

  -- 2) Cas conegut: la Kiko està registrada com a "Francisco Lendinez" i té la foto kiko_lendinez.jpg
  update public.jugadors
     set alias = case when 'Francisco Lendinez' = any(alias) then alias else array_append(alias, 'Francisco Lendinez') end,
         foto  = coalesce(foto, 'kiko_lendinez.jpg')
   where lower(nom) = 'kiko lendinez';

  -- 3) Els perfils registrats que encara no hi són
  for r in select nom from (select distinct trim(nom_real) as nom from public.perfils
                            where nom_real is not null and trim(nom_real) <> '') s
           order by char_length(nom) desc, nom loop
    if not exists (select 1 from public.jugadors j
                   where public._nom_coincideix(j.nom, r.nom)
                      or exists (select 1 from unnest(j.alias) a where public._nom_coincideix(a, r.nom))) then
      insert into public.jugadors (nom) values (r.nom) on conflict do nothing;
    end if;
  end loop;
end $$;

-- Resultat: la plantilla tal com ha quedat (revisa-la; els noms i fotos es poden editar a Table Editor)
select nom, alias, foto from public.jugadors order by nom;
