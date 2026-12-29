-- =========================================================
-- CF Sant Julià — Reinici de punts després de l'aturada de Nadal 2026
-- Executa-ho sencer al SQL Editor de Supabase (una sola vegada n'hi ha prou).
--
--  * Desa una còpia de la classificació de la quiniela i dels punts d'entreno
--    a arxiu_classificacions, i després posa els totals a zero.
--  * Es pot repetir: si la còpia ja existeix, no torna a tocar res.
--  * No esborra quinieles, resultats ni punts per jornada.
--  * ABANS: tanca les jornades jugades que encara no tinguin resultats,
--    si no, els seus punts comptarien per a la classificació nova.
-- =========================================================

create table if not exists public.arxiu_classificacions (
  periode     text not null,
  tipus       text not null check (tipus in ('quiniela', 'entreno', 'meta')),
  clau        text not null,                 -- correu (quiniela) o nom (entrenos)
  punts       int  not null default 0,
  plens       int  not null default 0,
  encerts_p10 int  not null default 0,
  arxivat     timestamptz not null default now(),
  primary key (periode, tipus, clau)
);

alter table public.arxiu_classificacions enable row level security;
drop policy if exists arxiu_llegir on public.arxiu_classificacions;
create policy arxiu_llegir on public.arxiu_classificacions for select to authenticated using (true);
revoke all on public.arxiu_classificacions from anon, authenticated;
grant select on public.arxiu_classificacions to authenticated;

do $$
declare
  c_periode constant text := '2026-nadal';
begin
  lock table public.classificacio_quiniela, public.punts_entreno in exclusive mode;

  if exists (select 1 from public.arxiu_classificacions where periode = c_periode) then
    raise notice 'El reinici % ja estava fet: no es toca res', c_periode;
    return;
  end if;

  -- L'última jornada tancada abans del reinici (l'evolució compta des de la següent)
  insert into public.arxiu_classificacions (periode, tipus, clau, punts)
  select c_periode, 'meta', 'ultima_jornada', coalesce(max(jornada), 0)::int from public.resultados_reales;

  insert into public.arxiu_classificacions (periode, tipus, clau, punts, plens, encerts_p10)
  select c_periode, 'quiniela', id_jugador, coalesce(puntos_totales, 0), coalesce(plens, 0), coalesce(encerts_p10, 0)
  from public.classificacio_quiniela;

  insert into public.arxiu_classificacions (periode, tipus, clau, punts)
  select c_periode, 'entreno', nom_jugador, coalesce(puntos_totales, 0) from public.punts_entreno;

  update public.classificacio_quiniela set puntos_totales = 0, plens = 0, encerts_p10 = 0 where true;
  update public.punts_entreno set puntos_totales = 0 where true;
  -- Els punts d'entreno antics ja no es poden "desfer" sobre els totals nous
  update public.punts_entreno_log set desfet = true where not desfet;
end $$;

-- Comprovació
select tipus, count(*) as files, sum(punts) as punts from public.arxiu_classificacions
where periode = '2026-nadal' group by tipus order by tipus;
