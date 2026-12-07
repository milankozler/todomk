-- =====================================================================
--  todomk · Den ON/OFF (spuštěno 7. 12. 2026)
--  Denní odškrtávání návyků podle knihy Soustředění ON/OFF (den.html)
--  Jeden řádek = jeden den jednoho uživatele; návyky, minuty, spokojenost
--  a poznámka jsou v jsonb data. Každý vidí a mění jen svoje řádky.
-- =====================================================================
create table if not exists public.dn_days (
  owner      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  den        date not null,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (owner, den)
);
alter table public.dn_days enable row level security;
create policy dn_days_select on public.dn_days for select to authenticated using (owner = (select auth.uid()));
create policy dn_days_insert on public.dn_days for insert to authenticated with check (owner = (select auth.uid()));
create policy dn_days_update on public.dn_days for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy dn_days_delete on public.dn_days for delete to authenticated using (owner = (select auth.uid()));
