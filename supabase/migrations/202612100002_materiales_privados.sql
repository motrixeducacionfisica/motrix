begin;

insert into storage.buckets (id, name, public)
values ('motrix-materiales', 'motrix-materiales', false)
on conflict (id) do nothing;

do $$ begin
  if not exists (select 1 from storage.buckets where id = 'motrix-materiales' and not public) then
    raise exception 'El depósito de MOTRIX debe ser privado';
  end if;
end $$;

drop policy if exists motrix_materiales_solo_docentes_aprobados on storage.objects;
create policy motrix_materiales_solo_docentes_aprobados
on storage.objects as restrictive for select to authenticated
using (
  bucket_id <> 'motrix-materiales'
  or exists (
    select 1 from public.motrix_docentes
    where user_id = (select auth.uid()) and estado = 'aprobado'
  )
);

drop policy if exists motrix_materiales_bloquea_visitas on storage.objects;
create policy motrix_materiales_bloquea_visitas
on storage.objects as restrictive for select to anon
using (bucket_id <> 'motrix-materiales');

drop policy if exists motrix_materiales_docentes_leen on storage.objects;
create policy motrix_materiales_docentes_leen
on storage.objects for select to authenticated
using (
  bucket_id = 'motrix-materiales'
  and exists (
    select 1 from public.motrix_docentes
    where user_id = (select auth.uid()) and estado = 'aprobado'
  )
);

commit;
