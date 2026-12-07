-- =====================================================================
--  todomk · Gmail → úkoly (spuštěno 7. 12. 2026)
--  Edge funkce mail-to-task ověřuje volání z Apps Scriptu (gmail/mail-to-task.gs)
--  tajným klíčem private.settings.mail_secret.
-- =====================================================================
insert into private.settings(key, value)
  values ('mail_secret', encode(extensions.gen_random_bytes(24), 'hex'))
  on conflict (key) do nothing;
create or replace function public.check_mail_secret(s text) returns boolean
  language sql stable security definer set search_path to 'private'
as $$ select exists (select 1 from private.settings where key = 'mail_secret' and value = s) $$;
revoke all on function public.check_mail_secret(text) from public, anon, authenticated;
grant execute on function public.check_mail_secret(text) to service_role;
