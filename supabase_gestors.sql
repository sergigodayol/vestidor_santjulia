-- =========================================================
-- CF Sant Julià — Llista de gestors en UN sol lloc (auditoria S7)
-- Executa-ho sencer al SQL Editor de Supabase. Es pot repetir sense perdre dades.
--
-- Abans els 3 correus estaven escrits a mà a l'app i a unes 20 polítiques SQL.
-- Ara viuen a la taula public.gestors, i tot ho consulta des d'allà:
--   rol 'admin'  -> Sergi: pot tot
--   rol 'tecnic' -> Martí i Eric: multes, punts d'entreno, MVP, fisio, quinieles
-- Per afegir o treure algú NOMÉS cal tocar aquesta taula (Table Editor o SQL), mai el codi.
-- =========================================================

create table if not exists public.gestors (
  email text primary key,
  rol   text not null check (rol in ('admin', 'tecnic'))
);
insert into public.gestors (email, rol) values
  ('sergigodayol@gmail.com',  'admin'),
  ('martiolisan@gmail.com',   'tecnic'),
  ('ericsoleponsa@hotmail.es', 'tecnic')
on conflict (email) do nothing;

alter table public.gestors enable row level security;
drop policy if exists gestors_llegir on public.gestors;
create policy gestors_llegir on public.gestors for select to authenticated using (true);
-- Ningú pot escriure-hi des de l'app: només des del panell de Supabase
revoke all on public.gestors from anon, authenticated;
grant select on public.gestors to authenticated;

create or replace function public.es_gestor()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.gestors
                 where lower(email) = lower(trim(coalesce(auth.jwt() ->> 'email', ''))));
$$;

create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.gestors
                 where rol = 'admin' and lower(email) = lower(trim(coalesce(auth.jwt() ->> 'email', ''))));
$$;

revoke all on function public.es_gestor() from public, anon;
revoke all on function public.es_admin()  from public, anon;
grant execute on function public.es_gestor() to authenticated;
grant execute on function public.es_admin()  to authenticated;

-- ---------------------------------------------------------
-- Funcions que tenien els correus escrits a mà
-- ---------------------------------------------------------
create or replace function public.fisio_es_gestor()
returns boolean language sql stable set search_path = public as $$
  select public.es_gestor();
$$;

create or replace function public.quiniela_nomes_si_oberta()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_bloq boolean;
  v_jor  text;
begin
  if new.id_jugador = 'CARTEL' or new.jornada::text = '99' then return new; end if;
  if public.es_gestor() then return new; end if;
  select bloqueado, jornada_activa::text into v_bloq, v_jor from public.estado_porra where id = 1;
  if coalesce(v_bloq, true) then raise exception 'La quiniela està tancada'; end if;
  if v_jor is not null and new.jornada::text <> v_jor then
    raise exception 'Només pots enviar la quiniela de la jornada activa (%)', v_jor;
  end if;
  return new;
end;
$$;

-- cerrar_jornada: només rol 'admin' (la resta del cos de la funció no canvia)
do $$
declare v_def text;
begin
  select pg_get_functiondef(p.oid) into v_def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'cerrar_jornada' and p.pronargs = 2;
  if v_def is not null then
    v_def := replace(v_def, 'if v_mail <> ''sergigodayol@gmail.com'' then', 'if not public.es_admin() then');
    execute v_def;
  end if;
end $$;

-- ---------------------------------------------------------
-- Polítiques (RLS) que tenien els correus escrits a mà
-- ---------------------------------------------------------
-- Quinieles: cadascú la seva; els gestors també
drop policy if exists "quiniela_propia_insert" on public.quinieles;
drop policy if exists "quiniela_propia_update" on public.quinieles;
create policy "quiniela_propia_insert" on public.quinieles for insert to authenticated
  with check (id_jugador = auth.jwt() ->> 'email' or public.es_gestor());
create policy "quiniela_propia_update" on public.quinieles for update to authenticated
  using (id_jugador = auth.jwt() ->> 'email' or public.es_gestor())
  with check (id_jugador = auth.jwt() ->> 'email' or public.es_gestor());

-- Gestors (admin + tècnics): multes, punts d'entreno, estat MVP
drop policy if exists "multes_admin_insert" on public.multas;
drop policy if exists "multes_admin_delete" on public.multas;
create policy "multes_admin_insert" on public.multas for insert to authenticated with check (public.es_gestor());
create policy "multes_admin_delete" on public.multas for delete to authenticated using (public.es_gestor());

drop policy if exists "entreno_admin_insert" on public.punts_entreno;
drop policy if exists "entreno_admin_update" on public.punts_entreno;
create policy "entreno_admin_insert" on public.punts_entreno for insert to authenticated with check (public.es_gestor());
create policy "entreno_admin_update" on public.punts_entreno for update to authenticated using (public.es_gestor()) with check (public.es_gestor());

drop policy if exists "mvp_estat_admin_insert" on public.estado_mvp;
drop policy if exists "mvp_estat_admin_update" on public.estado_mvp;
create policy "mvp_estat_admin_insert" on public.estado_mvp for insert to authenticated with check (public.es_gestor());
create policy "mvp_estat_admin_update" on public.estado_mvp for update to authenticated using (public.es_gestor()) with check (public.es_gestor());

-- Només admin: aniversaris, estat de la porra, resultats, classificació, partits, punts per jornada
drop policy if exists "aniversaris_sergi_insert" on public.aniversaris;
create policy "aniversaris_sergi_insert" on public.aniversaris for insert to authenticated with check (public.es_admin());

drop policy if exists "porra_sergi_insert" on public.estado_porra;
drop policy if exists "porra_sergi_update" on public.estado_porra;
create policy "porra_sergi_insert" on public.estado_porra for insert to authenticated with check (public.es_admin());
create policy "porra_sergi_update" on public.estado_porra for update to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists "resultats_sergi_insert" on public.resultados_reales;
create policy "resultats_sergi_insert" on public.resultados_reales for insert to authenticated with check (public.es_admin());

drop policy if exists "classificacio_sergi_insert" on public.classificacio_quiniela;
drop policy if exists "classificacio_sergi_update" on public.classificacio_quiniela;
create policy "classificacio_sergi_insert" on public.classificacio_quiniela for insert to authenticated with check (public.es_admin());
create policy "classificacio_sergi_update" on public.classificacio_quiniela for update to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists "partits_sergi_insert" on public.partits_jornada;
drop policy if exists "partits_sergi_update" on public.partits_jornada;
create policy "partits_sergi_insert" on public.partits_jornada for insert to authenticated with check (public.es_admin());
create policy "partits_sergi_update" on public.partits_jornada for update to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists "punts_jornada_sergi_insert" on public.punts_jornada_quiniela;
drop policy if exists "punts_jornada_sergi_update" on public.punts_jornada_quiniela;
create policy "punts_jornada_sergi_insert" on public.punts_jornada_quiniela for insert to authenticated with check (public.es_admin());
create policy "punts_jornada_sergi_update" on public.punts_jornada_quiniela for update to authenticated using (public.es_admin()) with check (public.es_admin());
