-- =============================================================================
-- Brava e' Bella Nail's Studio — esquema propio dentro del proyecto SCH-CRM
-- Todo vive en el esquema "brava" y en el bucket "brava-portafolio".
-- No toca ninguna tabla, política ni bucket del CRM.
-- =============================================================================

create schema if not exists brava;

-- Las funciones nuevas de este esquema no quedan abiertas a todos por defecto.
alter default privileges in schema brava revoke execute on functions from public;

-- -----------------------------------------------------------------------------
-- 1. Quién administra la app (la dueña y, si hace falta, una asistente)
-- -----------------------------------------------------------------------------
create table brava.miembros (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  rol       text not null default 'duena' check (rol in ('duena', 'asistente')),
  creado_en timestamptz not null default now()
);

create function brava.es_miembro()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from brava.miembros m where m.user_id = (select auth.uid()));
$$;

-- -----------------------------------------------------------------------------
-- 2. Clientas (con su acceso al Club por enlace personal)
-- -----------------------------------------------------------------------------
create table brava.clientas (
  id            uuid primary key default gen_random_uuid(),
  nombre        text not null,
  telefono      text not null default '',
  notas         text not null default '',
  cumpleanos    date,
  acepta_promos boolean not null default false,
  -- Llave secreta del enlace personal del Club: quien la tiene entra a su tarjeta.
  club_token    text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  club_desde    timestamptz,
  creado_en     timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 3. Catálogo de tratamientos
-- -----------------------------------------------------------------------------
create table brava.tratamientos (
  id           uuid primary key default gen_random_uuid(),
  tipo         text not null check (tipo in ('manicura', 'pedicura')),
  nombre       text not null,
  duracion_min integer not null check (duracion_min > 0),
  precio       numeric(10, 2) not null check (precio >= 0),
  activo       boolean not null default true,
  orden        integer not null default 0,
  unique (tipo, nombre)
);

-- -----------------------------------------------------------------------------
-- 4. Citas (la base de datos impide que dos citas activas se encimen)
-- -----------------------------------------------------------------------------
create table brava.citas (
  id           uuid primary key default gen_random_uuid(),
  clienta_id   uuid not null references brava.clientas (id),
  tipo         text not null check (tipo in ('manicura', 'pedicura', 'ambas')),
  inicio       timestamptz not null,
  fin          timestamptz not null,
  estado       text not null default 'agendada'
               check (estado in ('agendada', 'atendida', 'cancelada', 'no_asistio')),
  precio_total numeric(10, 2) not null default 0 check (precio_total >= 0),
  notas        text not null default '',
  creado_en    timestamptz not null default now(),
  check (fin > inicio),
  constraint citas_sin_choques
    exclude using gist (tstzrange(inicio, fin) with &&)
    where (estado in ('agendada', 'atendida'))
);
create index citas_inicio_idx on brava.citas (inicio);
create index citas_clienta_idx on brava.citas (clienta_id);

-- Tratamientos de cada cita, con copia del precio y la duración de ese día
create table brava.cita_tratamientos (
  cita_id        uuid not null references brava.citas (id) on delete cascade,
  tratamiento_id uuid not null references brava.tratamientos (id),
  tipo           text not null check (tipo in ('manicura', 'pedicura')),
  nombre         text not null,
  duracion_min   integer not null check (duracion_min > 0),
  precio         numeric(10, 2) not null check (precio >= 0),
  primary key (cita_id, tratamiento_id)
);

-- -----------------------------------------------------------------------------
-- 5. Recordatorios de 1 hora y 30 minutos
-- -----------------------------------------------------------------------------
create table brava.recordatorios (
  id              uuid primary key default gen_random_uuid(),
  cita_id         uuid not null references brava.citas (id) on delete cascade,
  minutos_antes   integer not null check (minutos_antes in (60, 30)),
  enviar_en       timestamptz not null,
  push_duena_en   timestamptz,  -- notificación a la dueña: "toca mandar el WhatsApp"
  push_clienta_en timestamptz,  -- notificación directa a la clienta del Club
  whatsapp_en     timestamptz,  -- cuando la dueña lo mandó por WhatsApp
  unique (cita_id, minutos_antes)
);
create index recordatorios_pendientes_idx on brava.recordatorios (enviar_en)
  where push_duena_en is null or push_clienta_en is null;

-- -----------------------------------------------------------------------------
-- 6. Portafolio (el archivo vive en el bucket; aquí va la ficha)
-- -----------------------------------------------------------------------------
create table brava.portafolio (
  id        uuid primary key default gen_random_uuid(),
  titulo    text not null default '',
  tipo      text not null check (tipo in ('manicura', 'pedicura')),
  medio     text not null check (medio in ('foto', 'video')),
  ruta      text not null unique,
  visible   boolean not null default true,
  creado_en timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 7. Gastos y costos
-- -----------------------------------------------------------------------------
create table brava.gastos (
  id          uuid primary key default gen_random_uuid(),
  fecha       date not null default current_date,
  clase       text not null check (clase in ('gasto', 'costo')),
  categoria   text not null,
  descripcion text not null default '',
  monto       numeric(10, 2) not null check (monto >= 0),
  creado_en   timestamptz not null default now()
);
create index gastos_fecha_idx on brava.gastos (fecha);

-- -----------------------------------------------------------------------------
-- 8. Fidelización configurable
--    - General: aplica a todas las clientas (puede haber más de una a la vez,
--      por ejemplo la tarjeta de siempre y una campaña de temporada).
--    - Personal: solo para una clienta; puede sumarse a la general o reemplazarla.
-- -----------------------------------------------------------------------------
create table brava.programas_fidelidad (
  id                uuid primary key default gen_random_uuid(),
  nombre            text not null,
  sellos_meta       integer not null check (sellos_meta between 1 and 30),
  premio            text not null,
  alcance           text not null default 'general' check (alcance in ('general', 'personal')),
  clienta_id        uuid references brava.clientas (id) on delete cascade,
  reemplaza_general boolean not null default false,
  sellos_por_cita   integer not null default 1 check (sellos_por_cita between 0 and 5),
  sellos_por_ambas  integer not null default 1 check (sellos_por_ambas between 0 and 5),
  activo            boolean not null default true,
  desde             date,
  hasta             date,
  creado_en         timestamptz not null default now(),
  check ((alcance = 'personal') = (clienta_id is not null)),
  check (hasta is null or desde is null or hasta >= desde)
);

-- Una tarjeta por ciclo: al completarla se abre la siguiente
create table brava.tarjetas (
  id            uuid primary key default gen_random_uuid(),
  clienta_id    uuid not null references brava.clientas (id) on delete cascade,
  programa_id   uuid not null references brava.programas_fidelidad (id) on delete cascade,
  numero        integer not null default 1,
  completada_en timestamptz,
  canjeada_en   timestamptz,
  creado_en     timestamptz not null default now(),
  unique (clienta_id, programa_id, numero)
);

create table brava.sellos (
  id         uuid primary key default gen_random_uuid(),
  tarjeta_id uuid not null references brava.tarjetas (id) on delete cascade,
  cita_id    uuid references brava.citas (id) on delete set null,
  cantidad   integer not null check (cantidad > 0),
  motivo     text not null default 'cita' check (motivo in ('cita', 'manual', 'bono')),
  creado_en  timestamptz not null default now(),
  unique (tarjeta_id, cita_id)
);

-- Programas que aplican a una clienta en una fecha
create function brava.programas_de(p_clienta uuid, p_fecha date)
returns setof brava.programas_fidelidad
language sql stable security definer set search_path = ''
as $$
  with vigentes as (
    select p.* from brava.programas_fidelidad p
    where p.activo
      and (p.desde is null or p.desde <= p_fecha)
      and (p.hasta is null or p.hasta >= p_fecha)
      and (p.alcance = 'general' or p.clienta_id = p_clienta)
  )
  select v.* from vigentes v
  where v.alcance = 'personal'
     or not exists (select 1 from vigentes x where x.alcance = 'personal' and x.reemplaza_general);
$$;

-- Da los sellos de una cita atendida; lo que sobra pasa a la tarjeta siguiente
create function brava.dar_sellos(p_cita uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  c       brava.citas;
  p       brava.programas_fidelidad;
  t       brava.tarjetas;
  dar     integer;
  tiene   integer;
  ahora_n integer;
begin
  select * into c from brava.citas where id = p_cita;
  if not found or c.estado <> 'atendida' then return; end if;

  for p in select * from brava.programas_de(c.clienta_id, (c.inicio at time zone 'America/Managua')::date) loop
    dar := case when c.tipo = 'ambas' then p.sellos_por_ambas else p.sellos_por_cita end;
    while dar > 0 loop
      select * into t from brava.tarjetas
        where clienta_id = c.clienta_id and programa_id = p.id and completada_en is null
        order by numero desc limit 1;
      if not found then
        insert into brava.tarjetas (clienta_id, programa_id, numero)
        values (c.clienta_id, p.id,
                coalesce((select max(numero) from brava.tarjetas
                          where clienta_id = c.clienta_id and programa_id = p.id), 0) + 1)
        returning * into t;
      end if;

      select coalesce(sum(cantidad), 0) into tiene from brava.sellos where tarjeta_id = t.id;
      ahora_n := least(dar, p.sellos_meta - tiene);
      if ahora_n <= 0 then
        update brava.tarjetas set completada_en = now() where id = t.id;
        continue;
      end if;

      insert into brava.sellos (tarjeta_id, cita_id, cantidad, motivo)
      values (t.id, c.id, ahora_n, 'cita')
      on conflict (tarjeta_id, cita_id) do update set cantidad = brava.sellos.cantidad + excluded.cantidad;

      if tiene + ahora_n >= p.sellos_meta then
        update brava.tarjetas set completada_en = now() where id = t.id;
      end if;
      dar := dar - ahora_n;
    end loop;
  end loop;
end;
$$;

-- Si una cita deja de estar atendida, se quitan sus sellos de tarjetas no canjeadas
create function brava.quitar_sellos(p_cita uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select s.id, s.tarjeta_id from brava.sellos s
    join brava.tarjetas t on t.id = s.tarjeta_id
    where s.cita_id = p_cita and t.canjeada_en is null
  loop
    delete from brava.sellos where id = r.id;
    update brava.tarjetas t set completada_en = null
    where t.id = r.tarjeta_id
      and (select coalesce(sum(cantidad), 0) from brava.sellos where tarjeta_id = t.id)
          < (select sellos_meta from brava.programas_fidelidad where id = t.programa_id);
  end loop;
end;
$$;

create function brava.citas_sellos_trigger()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.estado = 'atendida' and (tg_op = 'INSERT' or old.estado is distinct from 'atendida') then
    perform brava.dar_sellos(new.id);
  elsif tg_op = 'UPDATE' and old.estado = 'atendida' and new.estado <> 'atendida' then
    perform brava.quitar_sellos(new.id);
  end if;
  return new;
end;
$$;

create trigger citas_sellos
  after insert or update of estado on brava.citas
  for each row execute function brava.citas_sellos_trigger();

-- -----------------------------------------------------------------------------
-- 9. Mensajes del Club (promociones y avisos) y su buzón por clienta
-- -----------------------------------------------------------------------------
create table brava.mensajes (
  id          uuid primary key default gen_random_uuid(),
  tipo        text not null default 'promo'
              check (tipo in ('promo', 'sello', 'premio', 'recordatorio', 'aviso')),
  titulo      text not null,
  cuerpo      text not null default '',
  audiencia   text not null default 'individual'
              check (audiencia in ('todas', 'cumpleaneras', 'inactivas', 'individual', 'automatico')),
  creado_en   timestamptz not null default now(),
  enviar_en   timestamptz not null default now(),
  enviado_en  timestamptz
);

create table brava.mensaje_clientas (
  mensaje_id uuid not null references brava.mensajes (id) on delete cascade,
  clienta_id uuid not null references brava.clientas (id) on delete cascade,
  push_en    timestamptz,
  leido_en   timestamptz,
  primary key (mensaje_id, clienta_id)
);
create index mensaje_clientas_clienta_idx on brava.mensaje_clientas (clienta_id);

-- Teléfonos que aceptaron notificaciones (de la dueña o de una clienta)
create table brava.push_suscripciones (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users (id) on delete cascade,
  clienta_id uuid references brava.clientas (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  creado_en  timestamptz not null default now(),
  check ((user_id is null) <> (clienta_id is null))
);

-- -----------------------------------------------------------------------------
-- 10. Ajustes del estudio (una sola fila)
-- -----------------------------------------------------------------------------
create table brava.ajustes (
  id              boolean primary key default true check (id),
  nombre_estudio  text not null default 'Brava e'' Bella Nail''s Studio',
  nombre_club     text not null default 'Club Brava e'' Bella',
  moneda          text not null default 'C$',
  codigo_pais     text not null default '505',
  calendario      text not null default 'google' check (calendario in ('google', 'iphone')),
  aviso_60        boolean not null default true,
  aviso_30        boolean not null default true,
  canal           text not null default 'whatsapp' check (canal in ('whatsapp', 'sms')),
  apertura        time not null default '09:00',
  cierre          time not null default '18:00',
  dias_cerrados   integer[] not null default '{0}',
  tema            text not null default 'auto' check (tema in ('auto', 'claro', 'oscuro'))
);
insert into brava.ajustes default values;

-- -----------------------------------------------------------------------------
-- 11. Permisos: la dueña entra con sesión; el resto del mundo no ve nada
-- -----------------------------------------------------------------------------
grant usage on schema brava to authenticated, anon;
grant select, insert, update, delete on all tables in schema brava to authenticated;
revoke insert, update, delete on brava.miembros from authenticated;
grant execute on function brava.es_miembro() to authenticated;
revoke execute on function brava.es_miembro() from anon, public;

do $$
declare t text;
begin
  foreach t in array array['miembros','clientas','tratamientos','citas','cita_tratamientos',
    'recordatorios','portafolio','gastos','programas_fidelidad','tarjetas','sellos',
    'mensajes','mensaje_clientas','push_suscripciones','ajustes']
  loop
    execute format('alter table brava.%I enable row level security', t);
    if t = 'miembros' then
      execute 'create policy "ver mi membresia" on brava.miembros for select to authenticated using (user_id = (select auth.uid()))';
    else
      execute format('create policy "solo miembros" on brava.%I for all to authenticated using (brava.es_miembro()) with check (brava.es_miembro())', t);
    end if;
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 12. Acceso de las clientas al Club: solo por estas funciones y con su enlace.
--     No tienen acceso directo a ninguna tabla.
-- -----------------------------------------------------------------------------
create function brava.clienta_por_token(p_token text)
returns brava.clientas
language sql stable security definer set search_path = ''
as $$
  select * from brava.clientas where club_token = p_token and length(p_token) >= 24;
$$;

-- Todo lo que ve la clienta en su app, en una sola llamada
create function brava.club_entrar(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  c brava.clientas;
  hoy date := (now() at time zone 'America/Managua')::date;
begin
  select * into c from brava.clienta_por_token(p_token);
  if c.id is null then
    raise exception 'enlace_invalido' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'clienta', jsonb_build_object(
      'nombre', c.nombre, 'cumpleanos', c.cumpleanos,
      'acepta_promos', c.acepta_promos, 'club_desde', c.club_desde),
    'estudio', (select jsonb_build_object('nombre', a.nombre_estudio, 'club', a.nombre_club,
                  'telefono_pais', a.codigo_pais) from brava.ajustes a),
    'tarjetas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'programa', p.nombre, 'premio', p.premio, 'meta', p.sellos_meta,
        'personal', p.alcance = 'personal', 'hasta', p.hasta,
        'sellos', coalesce((select sum(s.cantidad) from brava.sellos s
                            join brava.tarjetas t on t.id = s.tarjeta_id
                            where t.clienta_id = c.id and t.programa_id = p.id
                              and t.completada_en is null), 0),
        'premios_listos', (select count(*) from brava.tarjetas t
                           where t.clienta_id = c.id and t.programa_id = p.id
                             and t.completada_en is not null and t.canjeada_en is null),
        'completadas', (select count(*) from brava.tarjetas t
                        where t.clienta_id = c.id and t.programa_id = p.id
                          and t.completada_en is not null)
      ) order by p.alcance desc, p.creado_en)
      from brava.programas_de(c.id, hoy) p), '[]'::jsonb),
    'proximas', coalesce((
      select jsonb_agg(jsonb_build_object('inicio', ci.inicio, 'fin', ci.fin, 'tipo', ci.tipo,
        'tratamientos', (select jsonb_agg(ct.nombre) from brava.cita_tratamientos ct where ct.cita_id = ci.id))
        order by ci.inicio)
      from brava.citas ci
      where ci.clienta_id = c.id and ci.estado = 'agendada' and ci.fin > now()), '[]'::jsonb),
    'historial', coalesce((
      select jsonb_agg(jsonb_build_object('inicio', h.inicio, 'tipo', h.tipo) order by h.inicio desc)
      from (select ci.inicio, ci.tipo from brava.citas ci
            where ci.clienta_id = c.id and ci.estado = 'atendida'
            order by ci.inicio desc limit 12) h), '[]'::jsonb),
    'mensajes', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'tipo', m.tipo, 'titulo', m.titulo,
        'cuerpo', m.cuerpo, 'fecha', m.enviar_en, 'leido', mc.leido_en is not null)
        order by m.enviar_en desc)
      from brava.mensaje_clientas mc join brava.mensajes m on m.id = mc.mensaje_id
      where mc.clienta_id = c.id and m.enviar_en <= now()), '[]'::jsonb)
  );
end;
$$;

-- Primer ingreso: confirma sus datos y si acepta promociones
create function brava.club_registrar(p_token text, p_nombre text, p_cumpleanos date, p_acepta boolean)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  c brava.clientas;
begin
  select * into c from brava.clienta_por_token(p_token);
  if c.id is null then
    raise exception 'enlace_invalido' using errcode = 'P0001';
  end if;
  update brava.clientas
     set nombre = coalesce(nullif(trim(p_nombre), ''), nombre),
         cumpleanos = p_cumpleanos,
         acepta_promos = coalesce(p_acepta, false),
         club_desde = coalesce(club_desde, now())
   where id = c.id;
  return brava.club_entrar(p_token);
end;
$$;

create function brava.club_guardar_push(p_token text, p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  c brava.clientas;
begin
  select * into c from brava.clienta_por_token(p_token);
  if c.id is null then
    raise exception 'enlace_invalido' using errcode = 'P0001';
  end if;
  insert into brava.push_suscripciones (clienta_id, endpoint, p256dh, auth)
  values (c.id, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set clienta_id = excluded.clienta_id, user_id = null,
        p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

create function brava.club_marcar_leido(p_token text, p_mensaje uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  c brava.clientas;
begin
  select * into c from brava.clienta_por_token(p_token);
  if c.id is null then
    raise exception 'enlace_invalido' using errcode = 'P0001';
  end if;
  update brava.mensaje_clientas set leido_en = coalesce(leido_en, now())
   where clienta_id = c.id and mensaje_id = p_mensaje;
end;
$$;

grant execute on function brava.club_entrar(text) to anon, authenticated;
grant execute on function brava.club_registrar(text, text, date, boolean) to anon, authenticated;
grant execute on function brava.club_guardar_push(text, text, text, text) to anon, authenticated;
grant execute on function brava.club_marcar_leido(text, uuid) to anon, authenticated;

-- Funciones internas: nadie las llama directo desde fuera
revoke execute on function brava.clienta_por_token(text) from public, anon, authenticated;
revoke execute on function brava.programas_de(uuid, date) from public, anon, authenticated;
revoke execute on function brava.dar_sellos(uuid) from public, anon, authenticated;
revoke execute on function brava.quitar_sellos(uuid) from public, anon, authenticated;
revoke execute on function brava.citas_sellos_trigger() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 13. Bucket privado para fotos y videos del portafolio
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('brava-portafolio', 'brava-portafolio', false)
on conflict (id) do nothing;

create policy "brava portafolio: ver" on storage.objects
  for select to authenticated using (bucket_id = 'brava-portafolio' and brava.es_miembro());
create policy "brava portafolio: subir" on storage.objects
  for insert to authenticated with check (bucket_id = 'brava-portafolio' and brava.es_miembro());
create policy "brava portafolio: cambiar" on storage.objects
  for update to authenticated
  using (bucket_id = 'brava-portafolio' and brava.es_miembro())
  with check (bucket_id = 'brava-portafolio' and brava.es_miembro());
create policy "brava portafolio: borrar" on storage.objects
  for delete to authenticated using (bucket_id = 'brava-portafolio' and brava.es_miembro());

-- ============================================================
-- Acceso de la dueña y borrado de citas
-- (migraciones brava_acceso_duena_y_borrado_citas y brava_admins_permitidos_cerrada)
-- ============================================================
-- Correos autorizados: al entrar, brava.activar_miembro() agrega a
-- brava.miembros solo si el correo está aquí y ya fue confirmado.
-- Para dar acceso a otra persona:
--   insert into brava.admins_permitidos (email) values ('correo@ejemplo.com');
create table if not exists brava.admins_permitidos (
  email text primary key check (email = lower(email)),
  rol   text not null default 'duena'
);
alter table brava.admins_permitidos enable row level security;
revoke all on brava.admins_permitidos from anon, authenticated;
insert into brava.admins_permitidos (email) values ('fltp.01062001@outlook.com') on conflict do nothing;

create or replace function brava.activar_miembro()
returns text language plpgsql security definer set search_path = '' as $$
declare
  u   auth.users;
  ap  brava.admins_permitidos;
begin
  select * into u from auth.users where id = (select auth.uid());
  if u.id is null then return 'sin_sesion'; end if;
  if exists (select 1 from brava.miembros where user_id = u.id) then return 'miembro'; end if;
  select * into ap from brava.admins_permitidos where email = lower(u.email);
  if ap.email is null then return 'no_autorizado'; end if;
  if u.email_confirmed_at is null then return 'correo_sin_confirmar'; end if;
  insert into brava.miembros (user_id, rol) values (u.id, ap.rol) on conflict do nothing;
  return 'miembro';
end;
$$;
revoke all on function brava.activar_miembro() from public, anon;
grant execute on function brava.activar_miembro() to authenticated;

-- Borrar una cita atendida quita también sus sellos.
create or replace function brava.citas_borrar_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.estado = 'atendida' then
    perform brava.quitar_sellos(old.id);
  end if;
  return old;
end;
$$;
drop trigger if exists citas_borrar_sellos on brava.citas;
create trigger citas_borrar_sellos before delete on brava.citas
  for each row execute function brava.citas_borrar_trigger();

-- ============================================================
-- Calendario del teléfono por suscripción
-- (migraciones brava_calendario_suscripcion y brava_service_role_uso_esquema)
-- La función Edge supabase/functions/brava-calendario sirve el .ics.
-- ============================================================
alter table brava.ajustes
  add column if not exists calendario_token text not null default encode(extensions.gen_random_bytes(18), 'hex');
grant usage on schema brava to service_role;

create or replace function brava.calendario_citas(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  aj brava.ajustes;
begin
  select * into aj from brava.ajustes where calendario_token = p_token;
  if aj.id is null or length(p_token) < 20 then return null; end if;
  return jsonb_build_object(
    'nombre', aj.nombre_estudio, 'moneda', aj.moneda, 'aviso60', aj.aviso_60, 'aviso30', aj.aviso_30,
    'citas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'tipo', c.tipo, 'inicio', c.inicio, 'fin', c.fin, 'estado', c.estado,
        'total', c.precio_total, 'notas', c.notas, 'clienta', cl.nombre, 'telefono', cl.telefono,
        'items', (select coalesce(jsonb_agg(ct.nombre), '[]'::jsonb) from brava.cita_tratamientos ct where ct.cita_id = c.id)
      ) order by c.inicio)
      from brava.citas c join brava.clientas cl on cl.id = c.clienta_id
      where c.estado in ('agendada', 'atendida') and c.inicio > now() - interval '60 days'
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function brava.calendario_citas(text) from public, anon, authenticated;
grant execute on function brava.calendario_citas(text) to service_role;

-- Rol de desarrollador (migración brava_rol_desarrollador): mismo acceso que la dueña.
alter table brava.miembros drop constraint if exists miembros_rol_check;
alter table brava.miembros add constraint miembros_rol_check check (rol in ('duena', 'asistente', 'desarrollador'));
alter table brava.admins_permitidos drop constraint if exists admins_permitidos_rol_check;
alter table brava.admins_permitidos add constraint admins_permitidos_rol_check check (rol in ('duena', 'asistente', 'desarrollador'));

-- ============================================================
-- Club: panel de la dueña, canje, sellos manuales, avisos automáticos y push
-- (migraciones brava_club_panel_y_avisos y brava_recordatorios_push_clientas)
-- Los secretos (push_secreto, vapid_privada, vapid_publica) se cargan aparte en
-- brava.config_interna y NO van en este archivo.
-- ============================================================
-- Club: datos del estudio, panel de la dueña, canje, sellos manuales y avisos automáticos.
alter table brava.ajustes add column if not exists whatsapp_estudio text not null default '';

-- Secretos internos (solo los usa la base): nadie más los lee.
create table if not exists brava.config_interna (clave text primary key, valor text not null);
alter table brava.config_interna enable row level security;
revoke all on brava.config_interna from anon, authenticated;

-- ——— Panel de la dueña ———
create or replace function brava.club_panel()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare hoy date := (now() at time zone 'America/Managua')::date;
begin
  if not brava.es_miembro() then raise exception 'sin_permiso' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'nombre', c.nombre, 'telefono', c.telefono, 'token', c.club_token,
      'club_desde', c.club_desde, 'acepta_promos', c.acepta_promos, 'cumpleanos', c.cumpleanos,
      'con_avisos', exists (select 1 from brava.push_suscripciones s where s.clienta_id = c.id),
      'ultima_cita', (select max(ci.inicio) from brava.citas ci where ci.clienta_id = c.id and ci.estado = 'atendida'),
      'tarjetas', coalesce((
        select jsonb_agg(jsonb_build_object(
          'programa_id', p.id, 'programa', p.nombre, 'premio', p.premio, 'meta', p.sellos_meta,
          'personal', p.alcance = 'personal',
          'sellos', coalesce((select sum(s.cantidad) from brava.sellos s join brava.tarjetas t on t.id = s.tarjeta_id
                              where t.clienta_id = c.id and t.programa_id = p.id and t.completada_en is null), 0),
          'premios_listos', (select count(*) from brava.tarjetas t where t.clienta_id = c.id and t.programa_id = p.id
                              and t.completada_en is not null and t.canjeada_en is null),
          'canjeados', (select count(*) from brava.tarjetas t where t.clienta_id = c.id and t.programa_id = p.id
                              and t.canjeada_en is not null)
        ) order by p.alcance desc, p.creado_en)
        from brava.programas_de(c.id, hoy) p), '[]'::jsonb)
    ) order by c.nombre)
    from brava.clientas c), '[]'::jsonb);
end;
$$;

create or replace function brava.club_canjear(p_clienta uuid, p_programa uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare t_id uuid;
begin
  if not brava.es_miembro() then raise exception 'sin_permiso' using errcode = '42501'; end if;
  select id into t_id from brava.tarjetas
   where clienta_id = p_clienta and programa_id = p_programa and completada_en is not null and canjeada_en is null
   order by numero limit 1;
  if t_id is null then return false; end if;
  update brava.tarjetas set canjeada_en = now() where id = t_id;
  return true;
end;
$$;

-- Sellos a mano (p. ej. tarjetas de papel). Negativo quita los últimos sellos a mano de la tarjeta abierta.
create or replace function brava.club_sello_manual(p_clienta uuid, p_programa uuid, p_cantidad integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  p brava.programas_fidelidad;
  t brava.tarjetas;
  dar integer := p_cantidad;
  tiene integer;
  n integer;
  s record;
begin
  if not brava.es_miembro() then raise exception 'sin_permiso' using errcode = '42501'; end if;
  select * into p from brava.programas_fidelidad where id = p_programa;
  if p.id is null then raise exception 'programa_no_existe'; end if;

  if dar < 0 then
    for s in select se.id, se.cantidad from brava.sellos se join brava.tarjetas ta on ta.id = se.tarjeta_id
             where ta.clienta_id = p_clienta and ta.programa_id = p_programa and ta.completada_en is null and se.motivo = 'manual'
             order by se.creado_en desc loop
      exit when dar >= 0;
      if s.cantidad <= -dar then
        delete from brava.sellos where id = s.id; dar := dar + s.cantidad;
      else
        update brava.sellos set cantidad = cantidad + dar where id = s.id; dar := 0;
      end if;
    end loop;
    return;
  end if;

  while dar > 0 loop
    select * into t from brava.tarjetas where clienta_id = p_clienta and programa_id = p_programa and completada_en is null
      order by numero desc limit 1;
    if not found then
      insert into brava.tarjetas (clienta_id, programa_id, numero)
      values (p_clienta, p_programa, coalesce((select max(numero) from brava.tarjetas where clienta_id = p_clienta and programa_id = p_programa), 0) + 1)
      returning * into t;
    end if;
    select coalesce(sum(cantidad), 0) into tiene from brava.sellos where tarjeta_id = t.id;
    n := least(dar, p.sellos_meta - tiene);
    if n > 0 then
      insert into brava.sellos (tarjeta_id, cita_id, cantidad, motivo) values (t.id, null, n, 'manual');
    end if;
    if tiene + greatest(n, 0) >= p.sellos_meta then
      update brava.tarjetas set completada_en = now() where id = t.id;
    end if;
    dar := dar - greatest(n, 0);
    exit when n <= 0 and tiene < p.sellos_meta;
  end loop;
end;
$$;

revoke all on function brava.club_panel() from public, anon;
revoke all on function brava.club_canjear(uuid, uuid) from public, anon;
revoke all on function brava.club_sello_manual(uuid, uuid, integer) from public, anon;
grant execute on function brava.club_panel(), brava.club_canjear(uuid, uuid), brava.club_sello_manual(uuid, uuid, integer) to authenticated;

-- ——— Mensajes automáticos (sello sumado y premio listo) ———
create or replace function brava.mensaje_automatico(p_clienta uuid, p_tipo text, p_titulo text, p_cuerpo text)
returns void language plpgsql security definer set search_path = '' as $$
declare m_id uuid;
begin
  -- Solo a quien ya entró al Club.
  if not exists (select 1 from brava.clientas where id = p_clienta and club_desde is not null) then return; end if;
  insert into brava.mensajes (tipo, titulo, cuerpo, audiencia, enviar_en, enviado_en)
  values (p_tipo, p_titulo, p_cuerpo, 'automatico', now(), now()) returning id into m_id;
  insert into brava.mensaje_clientas (mensaje_id, clienta_id) values (m_id, p_clienta);
end;
$$;
revoke all on function brava.mensaje_automatico(uuid, text, text, text) from public, anon, authenticated;

create or replace function brava.sellos_aviso_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t brava.tarjetas; p brava.programas_fidelidad; total integer;
begin
  select * into t from brava.tarjetas where id = new.tarjeta_id;
  select * into p from brava.programas_fidelidad where id = t.programa_id;
  select coalesce(sum(cantidad), 0) into total from brava.sellos where tarjeta_id = t.id;
  if total >= p.sellos_meta then return new; end if;  -- el aviso del premio llega aparte
  perform brava.mensaje_automatico(t.clienta_id, 'sello',
    case when new.cantidad = 1 then '💅 ¡Sumaste un sello!' else '💅 ¡Sumaste ' || new.cantidad || ' sellos!' end,
    'Llevas ' || total || ' de ' || p.sellos_meta || '. Te faltan ' || (p.sellos_meta - total) || ' para: ' || p.premio || ' 🎁');
  return new;
end;
$$;
drop trigger if exists sellos_aviso on brava.sellos;
create trigger sellos_aviso after insert on brava.sellos for each row execute function brava.sellos_aviso_trigger();

create or replace function brava.tarjeta_completa_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
declare p brava.programas_fidelidad;
begin
  if new.completada_en is not null and old.completada_en is null and new.canjeada_en is null then
    select * into p from brava.programas_fidelidad where id = new.programa_id;
    perform brava.mensaje_automatico(new.clienta_id, 'premio', '🎁 ¡Tu premio está listo!',
      'Completaste tu tarjeta. Tu premio: ' || p.premio || '. Agenda tu cita y lo usamos ✨');
  end if;
  return new;
end;
$$;
drop trigger if exists tarjeta_completa on brava.tarjetas;
create trigger tarjeta_completa after update of completada_en on brava.tarjetas for each row execute function brava.tarjeta_completa_trigger();

-- Cada aviso automático pide a la función brava-push que lo envíe (se ejecuta al confirmar).
create or replace function brava.push_automatico_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from brava.mensajes where id = new.mensaje_id and audiencia = 'automatico') then
    perform net.http_post(
      url := 'https://fwzlkiowigpnkhjffzpr.supabase.co/functions/v1/brava-push',
      body := jsonb_build_object('mensaje_id', new.mensaje_id),
      headers := jsonb_build_object('Content-Type', 'application/json',
                   'x-brava-secreto', (select valor from brava.config_interna where clave = 'push_secreto')));
  end if;
  return new;
end;
$$;
drop trigger if exists push_automatico on brava.mensaje_clientas;
create trigger push_automatico after insert on brava.mensaje_clientas for each row execute function brava.push_automatico_trigger();

-- La clienta ve el WhatsApp del estudio (para «Agendar mi cita»).
create or replace function brava.club_entrar(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  c brava.clientas;
  hoy date := (now() at time zone 'America/Managua')::date;
begin
  select * into c from brava.clienta_por_token(p_token);
  if c.id is null then
    raise exception 'enlace_invalido' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'clienta', jsonb_build_object(
      'nombre', c.nombre, 'cumpleanos', c.cumpleanos,
      'acepta_promos', c.acepta_promos, 'club_desde', c.club_desde),
    'estudio', (select jsonb_build_object('nombre', a.nombre_estudio, 'club', a.nombre_club,
                  'telefono_pais', a.codigo_pais, 'whatsapp', a.whatsapp_estudio) from brava.ajustes a),
    'tarjetas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'programa', p.nombre, 'premio', p.premio, 'meta', p.sellos_meta,
        'personal', p.alcance = 'personal', 'hasta', p.hasta,
        'sellos', coalesce((select sum(s.cantidad) from brava.sellos s
                            join brava.tarjetas t on t.id = s.tarjeta_id
                            where t.clienta_id = c.id and t.programa_id = p.id
                              and t.completada_en is null), 0),
        'premios_listos', (select count(*) from brava.tarjetas t
                           where t.clienta_id = c.id and t.programa_id = p.id
                             and t.completada_en is not null and t.canjeada_en is null),
        'completadas', (select count(*) from brava.tarjetas t
                        where t.clienta_id = c.id and t.programa_id = p.id
                          and t.completada_en is not null)
      ) order by p.alcance desc, p.creado_en)
      from brava.programas_de(c.id, hoy) p), '[]'::jsonb),
    'proximas', coalesce((
      select jsonb_agg(jsonb_build_object('inicio', ci.inicio, 'fin', ci.fin, 'tipo', ci.tipo,
        'tratamientos', (select jsonb_agg(ct.nombre) from brava.cita_tratamientos ct where ct.cita_id = ci.id))
        order by ci.inicio)
      from brava.citas ci
      where ci.clienta_id = c.id and ci.estado = 'agendada' and ci.fin > now()), '[]'::jsonb),
    'historial', coalesce((
      select jsonb_agg(jsonb_build_object('inicio', h.inicio, 'tipo', h.tipo) order by h.inicio desc)
      from (select ci.inicio, ci.tipo from brava.citas ci
            where ci.clienta_id = c.id and ci.estado = 'atendida'
            order by ci.inicio desc limit 12) h), '[]'::jsonb),
    'mensajes', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'tipo', m.tipo, 'titulo', m.titulo,
        'cuerpo', m.cuerpo, 'fecha', m.enviar_en, 'leido', mc.leido_en is not null)
        order by m.enviar_en desc)
      from brava.mensaje_clientas mc join brava.mensajes m on m.id = mc.mensaje_id
      where mc.clienta_id = c.id and m.enviar_en <= now()), '[]'::jsonb)
  );
end;
$$;
grant select on brava.config_interna to service_role;
grant select, update, delete on brava.push_suscripciones, brava.mensaje_clientas, brava.mensajes, brava.clientas to service_role;

-- Recordatorio de cita como aviso del Club (cada 5 minutos con pg_cron).
create or replace function brava.recordatorios_clientas()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n integer := 0;
  aj brava.ajustes;
begin
  select * into aj from brava.ajustes limit 1;
  for r in
    select re.id, re.minutos_antes, c.clienta_id, c.inicio, c.tipo
    from brava.recordatorios re
    join brava.citas c on c.id = re.cita_id
    join brava.clientas cl on cl.id = c.clienta_id
    where re.push_clienta_en is null
      and re.enviar_en <= now() and re.enviar_en > now() - interval '20 minutes'
      and c.estado = 'agendada' and c.inicio > now()
      and cl.club_desde is not null
      and ((re.minutos_antes = 60 and aj.aviso_60) or (re.minutos_antes = 30 and aj.aviso_30))
  loop
    perform brava.mensaje_automatico(r.clienta_id, 'recordatorio',
      case when r.minutos_antes = 60 then '⏰ Tu cita es en 1 hora' else '⏰ Tu cita es en 30 minutos' end,
      'Te esperamos a las ' || to_char(r.inicio at time zone 'America/Managua', 'FMHH12:MI am') || ' para tu '
        || case r.tipo when 'manicura' then 'manicura' when 'pedicura' then 'pedicura' else 'manicura y pedicura' end
        || case when r.minutos_antes = 30 then '. Ya todo está listo para ti 💅' else ' 💅' end);
    update brava.recordatorios set push_clienta_en = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function brava.recordatorios_clientas() from public, anon, authenticated;
select cron.schedule('brava-recordatorios', '*/5 * * * *', 'select brava.recordatorios_clientas()');

-- ============================================================
-- Sellos por servicio (migración brava_sellos_por_servicio):
-- cada tarjeta suma solo con 'todos', 'manicura' o 'pedicura'.
-- dar_sellos y club_panel se redefinieron con esta regla (ver historial de migraciones).
-- ============================================================
alter table brava.programas_fidelidad add column if not exists servicio text not null default 'todos'
  check (servicio in ('todos', 'manicura', 'pedicura'));

-- Portafolio público (función Edge brava-portafolio): solo lectura de lo visible.
grant select on brava.portafolio, brava.ajustes to service_role;

-- Marca de agua (migraciones brava_portafolio_marca_agua y brava_portafolio_una_version_marcada):
-- una sola versión por foto, guardada ya con la marca; «marcada» indica si ya la tiene.
alter table brava.portafolio add column if not exists marcada boolean not null default false;
