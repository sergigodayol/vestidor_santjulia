-- =========================================================
-- CF Sant Julià — Integritat de dades (auditoria 17/12/2026)
-- Executa-ho sencer al SQL Editor de Supabase. Es pot repetir sense perdre dades.
--
--  1) La quiniela només es pot enviar si està oberta i és de la jornada activa.
--  2) El vot MVP només es pot enviar si la votació està oberta i és l'activa.
--  3) cerrar_jornada(): tanca la jornada en UNA transacció i no es pot repetir
--     (si falla a mig camí no es desa res; si es prem dues vegades, la segona és rebutjada).
-- =========================================================

-- ---------------------------------------------------------
-- 1) QUINIELA
-- ---------------------------------------------------------
create or replace function public.quiniela_nomes_si_oberta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bloq boolean;
  v_jor  text;
  v_mail text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
begin
  -- El cartell del partit (CARTEL / jornada 99) el gestionen els gestors
  if new.id_jugador = 'CARTEL' or new.jornada::text = '99' then return new; end if;
  -- Els gestors poden corregir quinieles
  if v_mail in ('sergigodayol@gmail.com', 'martiolisan@gmail.com', 'ericsoleponsa@hotmail.es') then return new; end if;

  select bloqueado, jornada_activa::text into v_bloq, v_jor from public.estado_porra where id = 1;
  if coalesce(v_bloq, true) then
    raise exception 'La quiniela està tancada';
  end if;
  if v_jor is not null and new.jornada::text <> v_jor then
    raise exception 'Només pots enviar la quiniela de la jornada activa (%)', v_jor;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_quiniela_nomes_si_oberta on public.quinieles;
create trigger trg_quiniela_nomes_si_oberta
before insert or update on public.quinieles
for each row execute function public.quiniela_nomes_si_oberta();

-- ---------------------------------------------------------
-- 2) VOT MVP
-- ---------------------------------------------------------
create or replace function public.mvp_nomes_si_oberta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bloq boolean;
  v_etiq text;
begin
  select bloquejat, etiqueta into v_bloq, v_etiq from public.estado_mvp where id = 1;
  if coalesce(v_bloq, true) then
    raise exception 'Les votacions MVP estan tancades';
  end if;
  if v_etiq is not null and new.jornada::text <> v_etiq then
    raise exception 'Aquesta votació MVP no és l''activa';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_mvp_nomes_si_oberta on public.vots_mvp;
create trigger trg_mvp_nomes_si_oberta
before insert or update on public.vots_mvp
for each row execute function public.mvp_nomes_si_oberta();

-- ---------------------------------------------------------
-- 3) TANCAR JORNADA (només Sergi)
--    p_jornada   = la jornada que es vol tancar (ha de ser l'activa: evita tancar-ne dues amb un doble clic)
--    p_resultats = {"p1":"1","p2":"X",...,"p9":"A","p10":"2-1"}  ("A" = partit anul·lat)
-- ---------------------------------------------------------
drop function if exists public.cerrar_jornada(jsonb);
create or replace function public.cerrar_jornada(p_jornada int, p_resultats jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c_anulat constant text := 'A';
  c_bonus_p10 constant int := 3;
  v_mail text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_jor int;
  v_p10_anul boolean;
  v_jugats int := 0;
  v_total int;
  q record;
  i int;
  v_base int;
  v_p10ok boolean;
  v_punts int;
  v_ple boolean;
  v_pj text;
  v_pq text;
begin
  if v_mail <> 'sergigodayol@gmail.com' then
    raise exception 'No tens permís per tancar la jornada';
  end if;

  perform pg_advisory_xact_lock(hashtext('cerrar_jornada'));

  select jornada_activa into v_jor from public.estado_porra where id = 1;
  if v_jor is null then raise exception 'No hi ha jornada activa'; end if;
  if p_jornada is distinct from v_jor then
    raise exception 'La jornada activa és la %, no la %. Potser ja s''ha tancat: recarrega la pàgina', v_jor, p_jornada;
  end if;

  if exists (select 1 from public.resultados_reales where jornada = v_jor) then
    raise exception 'La jornada % ja està tancada: no es pot tancar dues vegades', v_jor;
  end if;

  for i in 1..10 loop
    if coalesce(p_resultats ->> ('p' || i), '') = '' then
      raise exception 'Falta el resultat del partit %', i;
    end if;
  end loop;

  insert into public.resultados_reales (jornada, p1, p2, p3, p4, p5, p6, p7, p8, p9, p10)
  values (v_jor, p_resultats ->> 'p1', p_resultats ->> 'p2', p_resultats ->> 'p3', p_resultats ->> 'p4', p_resultats ->> 'p5',
          p_resultats ->> 'p6', p_resultats ->> 'p7', p_resultats ->> 'p8', p_resultats ->> 'p9', p_resultats ->> 'p10');

  v_p10_anul := (p_resultats ->> 'p10') = c_anulat;
  for i in 1..9 loop
    if (p_resultats ->> ('p' || i)) <> c_anulat then v_jugats := v_jugats + 1; end if;
  end loop;
  v_total := v_jugats + (case when v_p10_anul then 0 else 1 end);

  for q in select to_jsonb(x) as j, x.id_jugador from public.quinieles x
           where x.jornada::text = v_jor::text and x.id_jugador <> 'CARTEL'
  loop
    v_base := 0;
    for i in 1..9 loop
      v_pj := p_resultats ->> ('p' || i);
      v_pq := q.j ->> ('p' || i);
      if v_pj <> c_anulat and v_pq is not null and v_pq = v_pj then v_base := v_base + 1; end if;
    end loop;
    v_pq := q.j ->> 'p10';
    v_p10ok := (not v_p10_anul) and coalesce(v_pq, '') <> '' and v_pq = (p_resultats ->> 'p10');
    v_punts := v_base + (case when v_p10ok then c_bonus_p10 else 0 end);
    v_ple := v_total > 0 and v_base = v_jugats and (v_p10_anul or v_p10ok);

    insert into public.classificacio_quiniela (id_jugador, puntos_totales, plens, encerts_p10)
    values (q.id_jugador, v_punts, case when v_ple then 1 else 0 end, case when v_p10ok then 1 else 0 end)
    on conflict (id_jugador) do update set
      puntos_totales = coalesce(public.classificacio_quiniela.puntos_totales, 0) + excluded.puntos_totales,
      plens          = coalesce(public.classificacio_quiniela.plens, 0) + excluded.plens,
      encerts_p10    = coalesce(public.classificacio_quiniela.encerts_p10, 0) + excluded.encerts_p10;

    insert into public.punts_jornada_quiniela (id_jugador, jornada, punts)
    values (q.id_jugador, v_jor, v_punts)
    on conflict (id_jugador, jornada) do update set punts = excluded.punts;
  end loop;

  update public.estado_porra set bloqueado = false, jornada_activa = v_jor + 1 where id = 1;
end;
$$;

revoke all on function public.cerrar_jornada(int, jsonb) from public, anon;
grant execute on function public.cerrar_jornada(int, jsonb) to authenticated;
