-- Fondos Hoy: esquema del foro para Supabase
-- Ejecuta este archivo completo en Supabase > SQL Editor > New query > Run.

create extension if not exists pgcrypto with schema extensions;

-- Avisos del foro
create table if not exists public.avisos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 40),
  cat text not null check (cat in ('Busco equipo','Ofrezco servicios','Equipos y arriendo','Convocatorias y talleres','Dudas de postulación','Experiencias')),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 1500),
  contact text not null default '' check (char_length(contact) <= 80),
  pinned boolean not null default false,
  delete_hash text not null default ''
);

-- Comentarios de cada aviso (se borran junto con el aviso)
create table if not exists public.comentarios (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  aviso_id uuid not null references public.avisos(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  body text not null check (char_length(body) between 1 and 600),
  delete_hash text not null default ''
);
create index if not exists comentarios_aviso_idx on public.comentarios(aviso_id);

-- Seguridad: cualquiera puede leer y publicar; nadie puede editar ni borrar directamente.
alter table public.avisos enable row level security;
alter table public.comentarios enable row level security;

drop policy if exists "leer avisos" on public.avisos;
create policy "leer avisos" on public.avisos for select to anon, authenticated using (true);
drop policy if exists "publicar avisos" on public.avisos;
create policy "publicar avisos" on public.avisos for insert to anon, authenticated with check (pinned = false);

drop policy if exists "leer comentarios" on public.comentarios;
create policy "leer comentarios" on public.comentarios for select to anon, authenticated using (true);
drop policy if exists "publicar comentarios" on public.comentarios;
create policy "publicar comentarios" on public.comentarios for insert to anon, authenticated with check (true);

-- delete_hash guarda solo el hash SHA-256 de un código aleatorio que queda en el navegador
-- de quien publicó. Conocer el hash no permite borrar: la función pide el código original.

-- Borrar un aviso propio: solo si el código coincide con el que se guardó al publicar
create or replace function public.borrar_aviso(p_id uuid, p_token text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  delete from public.avisos
  where id = p_id and delete_hash <> '' and delete_hash = encode(digest(p_token, 'sha256'), 'hex');
  get diagnostics n = row_count;
  return n > 0;
end $$;

create or replace function public.borrar_comentario(p_id uuid, p_token text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  delete from public.comentarios
  where id = p_id and delete_hash <> '' and delete_hash = encode(digest(p_token, 'sha256'), 'hex');
  get diagnostics n = row_count;
  return n > 0;
end $$;

revoke all on function public.borrar_aviso(uuid, text) from public;
revoke all on function public.borrar_comentario(uuid, text) from public;
grant execute on function public.borrar_aviso(uuid, text) to anon, authenticated;
grant execute on function public.borrar_comentario(uuid, text) to anon, authenticated;

-- Actualización en vivo
do $$ begin
  alter publication supabase_realtime add table public.avisos;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.comentarios;
exception when duplicate_object then null; end $$;

-- Aviso de bienvenida fijado
insert into public.avisos (name, cat, title, body, pinned)
select 'Equipo Fondos Hoy', 'Experiencias', 'Bienvenida al foro de Fondos Hoy',
 E'Este es el espacio para que creadoras y creadores audiovisuales se ayuden entre sí.\n\nPuedes publicar avisos para buscar equipo, ofrecer tus servicios, arrendar equipos o compartir convocatorias y talleres. También puedes preguntar sobre una postulación o contar tu experiencia con un fondo.\n\nComenta en cualquier aviso para responder.', true
where not exists (select 1 from public.avisos where pinned);
