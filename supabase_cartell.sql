-- =========================================================
-- CF Sant Julià — Taula pròpia per al cartell del partit (auditoria E4)
-- Executa-ho sencer al SQL Editor de Supabase (DESPRÉS de supabase_gestors.sql).
-- Es pot repetir sense perdre dades.
--
--  * Fins ara el cartell (rival i horari/lloc) es guardava com una "quiniela falsa"
--    (id_jugador = 'CARTEL', jornada = 99) dins la taula quinieles.
--  * Ara té la seva taula: cartell_partit (una sola fila). Només l'admin pot escriure-hi;
--    tothom que ha iniciat sessió la pot llegir.
--  * La fila antiga NO s'esborra: l'app nova usa la taula nova i, si no existís,
--    torna a la fila antiga. Així no es trenca res mentre es desplega.
-- =========================================================

create table if not exists public.cartell_partit (
  id         smallint primary key default 1 check (id = 1),   -- sempre una sola fila
  rival      text check (rival is null or char_length(rival) <= 80),
  detalls    text check (detalls is null or char_length(detalls) <= 300),
  actualitzat timestamptz not null default now(),
  per        text
);

alter table public.cartell_partit enable row level security;

drop policy if exists cartell_llegir     on public.cartell_partit;
drop policy if exists cartell_inserir    on public.cartell_partit;
drop policy if exists cartell_actualitzar on public.cartell_partit;
create policy cartell_llegir      on public.cartell_partit for select to authenticated using (true);
create policy cartell_inserir     on public.cartell_partit for insert to authenticated with check (public.es_admin());
create policy cartell_actualitzar on public.cartell_partit for update to authenticated using (public.es_admin()) with check (public.es_admin());

revoke all on public.cartell_partit from anon, authenticated;
grant select, insert, update on public.cartell_partit to authenticated;

-- Qui i quan l'ha editat (no es pot falsificar des del navegador)
create or replace function public.cartell_segell()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.actualitzat := now();
  new.per := auth.jwt() ->> 'email';
  return new;
end $$;
drop trigger if exists trg_cartell_segell on public.cartell_partit;
create trigger trg_cartell_segell before insert or update on public.cartell_partit
for each row execute function public.cartell_segell();

-- Còpia del cartell actual (si n'hi havia un a la fila antiga)
insert into public.cartell_partit (id, rival, detalls)
select 1, q.p1, q.p2
from public.quinieles q
where q.id_jugador = 'CARTEL' and q.jornada::text = '99'
limit 1
on conflict (id) do nothing;

-- ---------------------------------------------------------
-- OPCIONAL, més endavant (quan hagis comprovat que l'app nova funciona):
-- esborrar la fila antiga per deixar quinieles neta.
--   delete from public.quinieles where id_jugador = 'CARTEL' and jornada::text = '99';
-- ---------------------------------------------------------
