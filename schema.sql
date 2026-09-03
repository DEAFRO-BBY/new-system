-- Red Pulse database schema for Supabase
-- Run this once in Supabase SQL Editor.

create extension if not exists pgcrypto;

do $$ begin
  create type public.user_role as enum ('donor', 'hospital', 'doctor');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.blood_type as enum ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.request_urgency as enum ('normal', 'urgent', 'critical');
exception when duplicate_object then null;
end $$;

create table if not exists public.hospitals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null,
  phone text,
  latitude double precision,
  longitude double precision,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role public.user_role not null default 'donor',
  blood_type public.blood_type,
  phone text,
  location text,
  hospital_id uuid references public.hospitals(id) on delete set null,
  last_donation date,
  created_at timestamptz not null default now(),
  constraint donor_blood_type_check check (role <> 'donor' or blood_type is not null)
);

create table if not exists public.blood_stock (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete cascade,
  blood_type public.blood_type not null,
  units integer not null default 0 check (units >= 0),
  last_updated timestamptz not null default now(),
  unique (hospital_id, blood_type)
);

create table if not exists public.blood_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  requester_type public.user_role not null,
  requester_name text not null,
  blood_type public.blood_type not null,
  units_needed integer not null check (units_needed > 0),
  units_fulfilled integer not null default 0 check (units_fulfilled >= 0),
  urgency public.request_urgency not null default 'normal',
  status text not null default 'pending' check (status in ('pending', 'fulfilled', 'cancelled')),
  location text not null,
  created_at timestamptz not null default now(),
  constraint fulfilled_units_check check (units_fulfilled <= units_needed)
);

create table if not exists public.donations (
  id uuid primary key default gen_random_uuid(),
  donor_id uuid not null references public.profiles(id) on delete cascade,
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  blood_type public.blood_type not null,
  units integer not null default 1 check (units > 0),
  donation_date date not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists blood_requests_created_at_idx on public.blood_requests (created_at desc);
create index if not exists blood_stock_blood_type_idx on public.blood_stock (blood_type);
create index if not exists donations_donor_date_idx on public.donations (donor_id, donation_date desc);

create or replace function public.current_user_role()
returns public.user_role
language sql stable security definer set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

-- Create a profile automatically whenever a user registers through Supabase Auth.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, blood_type, phone, location)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, 'user'), '@', 1)),
    coalesce((new.raw_user_meta_data ->> 'role')::public.user_role, 'donor'),
    nullif(new.raw_user_meta_data ->> 'blood_type', '')::public.blood_type,
    new.raw_user_meta_data ->> 'phone',
    new.raw_user_meta_data ->> 'location'
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- RLS: the browser uses the authenticated Supabase session for all live data.
alter table public.profiles enable row level security;
alter table public.hospitals enable row level security;
alter table public.blood_stock enable row level security;
alter table public.blood_requests enable row level security;
alter table public.donations enable row level security;

drop policy if exists profiles_select_authenticated on public.profiles;
create policy profiles_select_authenticated on public.profiles for select to authenticated using (true);
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists hospitals_select_authenticated on public.hospitals;
create policy hospitals_select_authenticated on public.hospitals for select to authenticated using (true);

drop policy if exists stock_select_authenticated on public.blood_stock;
create policy stock_select_authenticated on public.blood_stock for select to authenticated using (true);
drop policy if exists stock_manage_authenticated on public.blood_stock;
create policy stock_manage_authenticated on public.blood_stock for insert to authenticated
  with check (public.current_user_role() = 'doctor' or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'hospital' and p.hospital_id = blood_stock.hospital_id
  ));
drop policy if exists stock_update_authenticated on public.blood_stock;
create policy stock_update_authenticated on public.blood_stock for update to authenticated
  using (public.current_user_role() = 'doctor' or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'hospital' and p.hospital_id = blood_stock.hospital_id
  ))
  with check (public.current_user_role() = 'doctor' or exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'hospital' and p.hospital_id = blood_stock.hospital_id
  ));

drop policy if exists requests_select_authenticated on public.blood_requests;
create policy requests_select_authenticated on public.blood_requests for select to authenticated using (true);
drop policy if exists requests_insert_own on public.blood_requests;
create policy requests_insert_own on public.blood_requests for insert to authenticated with check (requester_id = auth.uid());
drop policy if exists requests_update_authenticated on public.blood_requests;
create policy requests_update_authenticated on public.blood_requests for update to authenticated
  using (public.current_user_role() in ('doctor', 'hospital'))
  with check (public.current_user_role() in ('doctor', 'hospital'));

drop policy if exists donations_select_authenticated on public.donations;
create policy donations_select_authenticated on public.donations for select to authenticated using (true);
drop policy if exists donations_insert_own on public.donations;
create policy donations_insert_own on public.donations for insert to authenticated with check (donor_id = auth.uid());
drop policy if exists donations_update_authenticated on public.donations;
create policy donations_update_authenticated on public.donations for update to authenticated
  using (public.current_user_role() in ('doctor', 'hospital'))
  with check (public.current_user_role() in ('doctor', 'hospital'));

-- Seed the four centers used by the demo UI. Safe to run more than once.
insert into public.hospitals (name, address, phone, latitude, longitude)
select * from (values
  ('St. Mary Memorial Hospital', '742 Crimson Ave, Central City', '+1 (555) 123-4567', 40.7128, -74.0060),
  ('Red Cross Blood Center', '100 Pulse Blvd, Downtown', '+1 (555) 987-6543', 40.7250, -73.9980),
  ('City General Clinic', '321 Health Way, North District', '+1 (555) 456-7890', 40.7484, -73.9857),
  ('Lifesaver Mercy Hospital', '88 Hope Road, Southside', '+1 (555) 321-0987', 40.6900, -74.0200)
) as seed(name, address, phone, latitude, longitude)
where not exists (select 1 from public.hospitals h where h.name = seed.name);
