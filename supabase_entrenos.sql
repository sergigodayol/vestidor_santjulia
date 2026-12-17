-- =========================================================
-- CF Sant Julià — Punts d'entreno amb historial i "desfer" (auditoria E2)
-- Executa-ho sencer al SQL Editor de Supabase (DESPRÉS de supabase_gestors.sql).
-- Es pot repetir sense perdre dades.
--
--  * Sumar un punt és ara atòmic: si dos gestors sumen alhora, no es perd cap punt.
--  * Cada punt queda registrat (qui, a qui, quan) i es pot desfer.
--  * La taula punts_entreno (els totals) no canvia: el rànquing continua igual.
-- =========================================================

create table if not exists public.punts_entreno_log (
  id         bigint generated always as identity primary key,
  nom_jugador text not null,
  delta      int  not null default 1,
  creat      timestamptz not null default now(),
  per        text,
  desfet     boolean not null default false
);

alter table public.punts_entreno_log enable row level security;
drop policy if exists punts_entreno_log_llegir on public.punts_entreno_log;
create policy punts_entreno_log_llegir on public.punts_entreno_log for select to authenticated using (public.es_gestor());
revoke all on public.punts_entreno_log from anon, authenticated;
grant select on public.punts_entreno_log to authenticated;

create or replace function public.sumar_punt_entreno(p_nom text)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  v_nom text := trim(coalesce(p_nom, ''));
begin
  if not public.es_gestor() then raise exception 'No tens permís per sumar punts'; end if;
  if v_nom = '' then raise exception 'Cal indicar el jugador'; end if;

  insert into public.punts_entreno (nom_jugador, puntos_totales) values (v_nom, 1)
  on conflict (nom_jugador) do update set puntos_totales = coalesce(public.punts_entreno.puntos_totales, 0) + 1;

  insert into public.punts_entreno_log (nom_jugador, delta, per)
  values (v_nom, 1, lower(trim(coalesce(auth.jwt() ->> 'email', ''))))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.desfer_punt_entreno(p_id bigint)
returns void
language plpgsql security definer set search_path = public as $$
declare
  r public.punts_entreno_log%rowtype;
begin
  if not public.es_gestor() then raise exception 'No tens permís per desfer punts'; end if;
  select * into r from public.punts_entreno_log where id = p_id for update;
  if not found then raise exception 'Aquest registre no existeix'; end if;
  if r.desfet then raise exception 'Aquest punt ja estava desfet'; end if;

  update public.punts_entreno
     set puntos_totales = greatest(coalesce(puntos_totales, 0) - r.delta, 0)
   where nom_jugador = r.nom_jugador;
  update public.punts_entreno_log set desfet = true where id = p_id;
end $$;

revoke all on function public.sumar_punt_entreno(text) from public, anon;
revoke all on function public.desfer_punt_entreno(bigint) from public, anon;
grant execute on function public.sumar_punt_entreno(text) to authenticated;
grant execute on function public.desfer_punt_entreno(bigint) to authenticated;
