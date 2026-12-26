-- Al-Maktabah — Supabase schema
-- Run this in your Supabase project → SQL Editor → New query → paste → Run.
--
-- Creates a `duas` table the app reads/writes via the Supabase REST API.
--
-- SECURITY MODEL (read this!):
-- The app is a client-side PWA. Its Supabase "anon" key is visible to anyone
-- who loads the site (it is embedded in the JS). The policies below allow the
-- anon key to read and write the table — fine for a PERSONAL app where you are
-- the only user. Anyone who knows the key could read/edit the duas. For a
-- shared, multi-user deployment, enable Supabase Auth and restrict the policies
-- to authenticated users instead.
--
-- If you prefer, you can also leave Row Level Security OFF entirely
-- (Settings → API → "Enable RLS" → keep it off) — that also works and
-- is effectively the same access model for a single-user app.

create table if not exists public.duas (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text,
  arabic_text text not null,
  transliteration text not null,
  english_translation text not null,
  reference text not null,
  youtube text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists duas_created_at_idx on public.duas (created_at desc);

alter table public.duas enable row level security;

drop policy if exists "anon read" on public.duas;
drop policy if exists "anon insert" on public.duas;
drop policy if exists "anon update" on public.duas;
drop policy if exists "anon delete" on public.duas;

create policy "anon read"   on public.duas for select  using (true);
create policy "anon insert" on public.duas for insert  with check (true);
create policy "anon update" on public.duas for update  using (true) with check (true);
create policy "anon delete" on public.duas for delete  using (true);
