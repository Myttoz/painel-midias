-- ============================================================
-- Painel de Mangás e Mídias — cria SOMENTE a tabela painel_midias
-- no projeto Supabase do Controle Pessoal.
-- Nenhuma tabela, policy ou bucket do finanças é tocado aqui.
-- Rode no SQL Editor do Supabase, uma única vez.
-- ============================================================

create extension if not exists pgcrypto;

create table if not exists public.painel_midias (
  id uuid primary key default gen_random_uuid(),
  -- Dono do registro: preenchido automaticamente com o usuário logado.
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category text not null check (category in ('manga','filme','serie','anime')),
  title text not null check (char_length(title) between 1 and 300),
  original_title text check (char_length(original_title) <= 300),
  translated_title text check (char_length(translated_title) <= 300),
  status text not null default 'quero'
    check (status in ('em_andamento','quero','concluido','pausado','abandonado')),
  progress_current integer not null default 0 check (progress_current >= 0),
  progress_total integer check (progress_total is null or progress_total >= 0),
  season integer check (season is null or season >= 0),
  rating integer check (rating is null or rating between 1 and 5),
  note text check (char_length(note) <= 2000),
  cover_url text check (cover_url is null or cover_url like 'https://%'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Impede duplicar o mesmo título para o mesmo dono/categoria (importação idempotente).
  unique (user_id, category, title)
);

create index if not exists painel_midias_user_category_idx
  on public.painel_midias (user_id, category, status);

-- Segurança real: RLS ligado e forçado.
alter table public.painel_midias enable row level security;
alter table public.painel_midias force row level security;

-- Anônimo (sem login) não tem nenhum acesso, nem leitura.
revoke all on public.painel_midias from anon;
revoke all on public.painel_midias from public;
grant select, insert, update, delete on public.painel_midias to authenticated;

-- Cada usuário só enxerga e altera as próprias linhas.
-- O with check impede gravar linha em nome de outro usuário (mass assignment).
drop policy if exists painel_midias_select on public.painel_midias;
create policy painel_midias_select on public.painel_midias
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists painel_midias_insert on public.painel_midias;
create policy painel_midias_insert on public.painel_midias
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists painel_midias_update on public.painel_midias;
create policy painel_midias_update on public.painel_midias
  for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists painel_midias_delete on public.painel_midias;
create policy painel_midias_delete on public.painel_midias
  for delete to authenticated using (auth.uid() = user_id);

-- updated_at automático.
create or replace function public.painel_midias_touch()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists painel_midias_touch_trg on public.painel_midias;
create trigger painel_midias_touch_trg
  before update on public.painel_midias
  for each row execute function public.painel_midias_touch();

-- ============================================================
-- Conferências (somente leitura) — rode depois e confira:
-- 1) RLS ligado: relrowsecurity e relforcerowsecurity = true
-- 2) Policies: 4 linhas, todas com auth.uid() = user_id
-- 3) Grants: nenhum grant para anon
-- ============================================================
select relname, relrowsecurity, relforcerowsecurity
from pg_class where relname = 'painel_midias';

select policyname, cmd, roles, qual, with_check
from pg_policies where tablename = 'painel_midias';

select grantee, privilege_type
from information_schema.role_table_grants
where table_name = 'painel_midias' and grantee in ('anon','authenticated','public');
