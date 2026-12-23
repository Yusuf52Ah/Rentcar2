create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  customer_name text not null check (char_length(customer_name) between 2 and 100),
  phone text not null check (char_length(phone) between 9 and 24),
  car_name text not null,
  car_year integer not null,
  category text not null default '',
  start_date date not null,
  end_date date not null,
  days integer not null check (days between 1 and 180),
  daily_price_usd numeric(10,2) not null check (daily_price_usd > 0),
  discount_percent integer not null default 0 check (discount_percent in (0, 10, 15)),
  addons jsonb not null default '[]'::jsonb,
  total_usd numeric(10,2) not null check (total_usd >= 0),
  status text not null default 'Yangi' check (status in ('Yangi', 'Tasdiqlandi', 'Yakunlandi')),
  constraint booking_dates_ordered check (end_date > start_date)
);

alter table public.bookings enable row level security;

grant select, insert, update, delete on public.bookings to service_role;

create index if not exists bookings_created_at_idx on public.bookings (created_at desc);

create table if not exists public.cars (
  id text primary key,
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 100),
  year integer not null check (year between 2000 and 2035),
  category text not null check (category in ('Ekonom', 'Komfort', 'Biznes', 'SUV / Krossover', 'Premium')),
  transmission text not null default 'Avtomat',
  fuel text not null default 'Benzin',
  seats integer not null default 5 check (seats between 2 and 12),
  daily_price_usd numeric(10,2) not null check (daily_price_usd > 0),
  tag text not null default 'Yangi',
  image_url text not null,
  active boolean not null default true
);

alter table public.cars enable row level security;
grant select, insert, update, delete on public.cars to service_role;
create index if not exists cars_active_order_idx on public.cars (active, created_at);

insert into public.cars (id, name, year, category, transmission, fuel, seats, daily_price_usd, tag, image_url)
values
  ('sample-cobalt', 'Chevrolet Cobalt', 2023, 'Ekonom', 'Avtomat', 'Benzin', 5, 30, 'Namuna', 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=900&q=85'),
  ('sample-elantra', 'Hyundai Elantra', 2023, 'Komfort', 'Avtomat', 'Benzin', 5, 38, 'Namuna', 'https://images.unsplash.com/photo-1583121274602-3e2820c69888?auto=format&fit=crop&w=900&q=85'),
  ('sample-k5', 'Kia K5', 2024, 'Biznes', 'Avtomat', 'Benzin', 5, 55, 'Namuna', 'https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?auto=format&fit=crop&w=900&q=85'),
  ('sample-camry', 'Toyota Camry', 2024, 'Biznes', 'Avtomat', 'Benzin', 5, 75, 'Namuna', 'https://images.unsplash.com/photo-1617469767053-d3b523a0b982?auto=format&fit=crop&w=900&q=85'),
  ('sample-tucson', 'Hyundai Tucson', 2024, 'SUV / Krossover', 'Avtomat', 'Benzin', 5, 70, 'Namuna', 'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=900&q=85'),
  ('sample-song-plus', 'BYD Song Plus', 2024, 'SUV / Krossover', 'Avtomat', 'Gibrid', 5, 85, 'Namuna', 'https://images.unsplash.com/photo-1493238792000-8113da705763?auto=format&fit=crop&w=900&q=85'),
  ('sample-prado', 'Toyota Land Cruiser Prado', 2024, 'SUV / Krossover', 'Avtomat', 'Benzin', 7, 120, 'Namuna', 'https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=900&q=85'),
  ('sample-bmw-5', 'BMW 5 Series', 2023, 'Premium', 'Avtomat', 'Benzin', 5, 150, 'Namuna', 'https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=900&q=85')
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rentcar-cars', 'rentcar-cars', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 4194304, allowed_mime_types = excluded.allowed_mime_types;
