-- LA FORMACIÓN: los vídeos que explican el programa, ordenados por secciones.
--
-- Ejecuta en Supabase: SQL Editor → New query → Run.
-- Se puede ejecutar de nuevo sin riesgo: no duplica ni borra nada.
--
-- Esto NO guarda vídeos: guarda el enlace de cada uno. El vídeo vive en Vimeo,
-- que es quien lo sirve y quien aguanta a cuarenta clientas viéndolo a la vez.
--
-- ───────────────────────────────────────────────────────────────────────────
-- ANTES DE SUBIR EL PRIMERO, LEE ESTO
--
-- Un vídeo «oculto en Vimeo» no es un vídeo privado. El enlace que se pega
-- aquí acaba en el HTML de la página, y cualquiera que entre a su cuenta puede
-- leerlo, copiarlo y mandarlo por WhatsApp. Funcionará desde cualquier sitio.
--
-- Para que SOLO se pueda ver dentro de fitconaurena.com hay que decírselo a
-- Vimeo, vídeo por vídeo o en los ajustes de la carpeta:
--   Privacy → Where can this be embedded? → Specific domains → fitconaurena.com
--   Privacy → Who can watch? → Hide from Vimeo
-- Eso lo controla Vimeo en su servidor y es lo único que de verdad cierra el
-- vídeo. Hace falta un plan de pago de Vimeo (Starter o superior).
--
-- Sin ese ajuste la formación funciona igual, pero es material que se puede
-- reenviar. Es una decisión de negocio, no un fallo: queda dicho aquí y en la
-- pantalla donde se suben.
-- ───────────────────────────────────────────────────────────────────────────

-- 1) LAS SECCIONES -----------------------------------------------------------
create table if not exists public.training_sections (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  -- Una línea de qué se explica aquí. Sale debajo del título.
  description text,
  -- El orden en que se enseñan. Se mueve desde el panel.
  position    int  not null default 0,
  -- Semana del programa en la que se abre. Null = abierta desde el primer día.
  -- Sirve para no soltarle las doce semanas de golpe el primer día.
  unlock_week int,
  created_by  text,
  created_at  timestamptz not null default now()
);

create index if not exists training_sections_position_idx
  on public.training_sections (position asc, created_at asc);

-- 2) LOS VÍDEOS --------------------------------------------------------------
create table if not exists public.training_videos (
  id          uuid primary key default gen_random_uuid(),
  section_id  uuid not null references public.training_sections(id) on delete cascade,
  title       text not null,
  description text,
  -- El enlace de Vimeo, tal cual se copia del navegador. Un vídeo privado de
  -- Vimeo lleva un segundo trozo detrás (vimeo.com/123456789/ab12cd34) que es
  -- su llave: hay que pegar el enlace ENTERO o el vídeo no se abrirá.
  url         text not null,
  -- Duración en minutos, para que ella sepa si le da tiempo ahora. Opcional.
  minutes     int,
  position    int  not null default 0,
  created_by  text,
  created_at  timestamptz not null default now()
);

create index if not exists training_videos_section_idx
  on public.training_videos (section_id, position asc, created_at asc);

-- 3) QUIÉN HA VISTO QUÉ ------------------------------------------------------
-- La clave es la pareja (clienta, vídeo): verlo dos veces no cuenta dos veces,
-- y así «7 de 24» es siempre un número de verdad.
create table if not exists public.training_views (
  member_email text not null,
  video_id     uuid not null references public.training_videos(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (member_email, video_id)
);

create index if not exists training_views_member_idx
  on public.training_views (member_email);

-- Cerradas al público, como el resto: solo entra el servidor con su clave.
alter table public.training_sections enable row level security;
alter table public.training_videos   enable row level security;
alter table public.training_views    enable row level security;
