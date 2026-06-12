-- ============================================================
-- mis-inversiones · Esquema de base de datos para Supabase
-- Pegar este archivo completo en: Supabase → SQL Editor → Run
-- ============================================================

-- Posiciones del portafolio (cada inversión que tienes)
create table public.posiciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo text not null check (tipo in ('cetes','accion','etf','cripto','fondo','pagare')),
  nombre text not null,
  ticker text,
  plataforma text,
  moneda text not null default 'MXN' check (moneda in ('MXN','USD')),
  monto_invertido numeric not null check (monto_invertido >= 0),
  unidades numeric,
  precio_compra numeric,
  tasa_anual numeric,
  plazo_dias integer,
  fecha_compra date not null default current_date,
  fecha_vencimiento date,
  precio_actual numeric,
  fecha_precio timestamptz,
  notas text,
  estado text not null default 'activa' check (estado in ('activa','cerrada')),
  creado timestamptz not null default now()
);

-- Movimientos de dinero (aportes, retiros, intereses, dividendos)
create table public.movimientos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  posicion_id uuid references public.posiciones(id) on delete set null,
  tipo text not null check (tipo in ('aporte','retiro','compra','venta','interes','dividendo')),
  monto numeric not null,
  fecha date not null default current_date,
  notas text,
  creado timestamptz not null default now()
);

-- Órdenes sugeridas por el asistente (pendientes de colocar en tu broker)
create table public.ordenes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  instrumento text not null,
  tipo text not null,
  monto numeric not null,
  detalle text,
  estado text not null default 'pendiente' check (estado in ('pendiente','colocada','cancelada')),
  posicion_id uuid references public.posiciones(id) on delete set null,
  creado timestamptz not null default now()
);

-- Ajustes del usuario (perfil de riesgo y distribución objetivo)
create table public.ajustes (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  perfil_riesgo text default 'media' check (perfil_riesgo in ('baja','media','alta')),
  objetivo jsonb,
  actualizado timestamptz not null default now()
);

-- ============================================================
-- Seguridad: Row Level Security (RLS)
-- Cada usuario solo puede ver y modificar SUS propias filas.
-- ============================================================
alter table public.posiciones enable row level security;
alter table public.movimientos enable row level security;
alter table public.ordenes enable row level security;
alter table public.ajustes enable row level security;

create policy "solo_dueno_posiciones" on public.posiciones
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "solo_dueno_movimientos" on public.movimientos
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "solo_dueno_ordenes" on public.ordenes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "solo_dueno_ajustes" on public.ajustes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
