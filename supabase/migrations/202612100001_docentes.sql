begin;

create table public.motrix_docentes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobado', 'suspendido')),
  solicitado_en timestamptz not null default now()
);

create table public.motrix_avance (
  user_id uuid not null references public.motrix_docentes(user_id) on delete cascade,
  seccion text not null check (seccion in ('reto', 'principal', 'circuito')),
  datos jsonb not null check (jsonb_typeof(datos) = 'object' and octet_length(datos::text) <= 262144),
  actualizado_en timestamptz not null default now(),
  primary key (user_id, seccion)
);

alter table public.motrix_docentes enable row level security;
alter table public.motrix_avance enable row level security;
revoke all on public.motrix_docentes, public.motrix_avance from public, anon, authenticated;
grant select on public.motrix_docentes to authenticated;
grant select on public.motrix_avance to authenticated;
grant insert (user_id, seccion, datos), update (datos) on public.motrix_avance to authenticated;

create policy docentes_leen_su_estado
on public.motrix_docentes for select to authenticated
using (user_id = (select auth.uid()));

create policy docentes_aprobados_gestionan_su_avance
on public.motrix_avance for all to authenticated
using (
  user_id = (select auth.uid())
  and exists (select 1 from public.motrix_docentes d where d.user_id = motrix_avance.user_id and d.estado = 'aprobado')
)
with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.motrix_docentes d where d.user_id = motrix_avance.user_id and d.estado = 'aprobado')
);

-- Only a verified account can request approval, and the caller cannot choose its status.
create function public.motrix_solicitar_acceso() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  docente_id uuid := auth.uid();
  docente_email text;
  estado_actual text;
begin
  select u.email into docente_email from auth.users u
  where u.id = docente_id and u.email_confirmed_at is not null;
  if docente_email is null then
    raise exception 'Confirma tu correo antes de solicitar acceso.' using errcode = '42501';
  end if;
  insert into public.motrix_docentes (user_id, email)
  values (docente_id, docente_email)
  on conflict (user_id) do nothing;
  select d.estado into estado_actual from public.motrix_docentes d
  where d.user_id = docente_id;
  return estado_actual;
end;
$$;

revoke all on function public.motrix_solicitar_acceso() from public, anon, authenticated;
grant execute on function public.motrix_solicitar_acceso() to authenticated;

create function public.motrix_fecha_avance() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.actualizado_en := clock_timestamp();
  return new;
end;
$$;

revoke all on function public.motrix_fecha_avance() from public, anon, authenticated;
create trigger motrix_actualizar_fecha before update on public.motrix_avance
for each row execute function public.motrix_fecha_avance();

commit;
