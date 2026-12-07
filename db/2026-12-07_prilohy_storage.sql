-- =====================================================================
--  todomk · přílohy úkolů v Supabase Storage (7. 12. 2026)
--  Dřív se přílohy ukládaly jako base64 přímo do tasks.meta a do
--  localStorage prohlížeče, který se zaplnil (limit ~5 MB).
--  Cesta: <uid nahrávajícího>/<id úkolu>/<soubor>. Číst smí, kdo vidí úkol.
--  Záloha původních meta před převodem: private.tasks_att_backup_20261207
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit)
  values ('prilohy', 'prilohy', false, 26214400)
  on conflict (id) do nothing;
create policy prilohy_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'prilohy' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy prilohy_read on storage.objects for select to authenticated
  using (bucket_id = 'prilohy' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.tasks t where t.id = (storage.foldername(name))[2])
  ));
create policy prilohy_delete on storage.objects for delete to authenticated
  using (bucket_id = 'prilohy' and (storage.foldername(name))[1] = (select auth.uid())::text);
