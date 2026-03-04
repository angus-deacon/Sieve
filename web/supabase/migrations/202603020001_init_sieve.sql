create extension if not exists pgcrypto;
create extension if not exists vector;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'capture_source_type') then
    create type public.capture_source_type as enum ('text', 'file');
  end if;

  if not exists (select 1 from pg_type where typname = 'capture_status') then
    create type public.capture_status as enum ('pending', 'processing', 'processed', 'failed');
  end if;

  if not exists (select 1 from pg_type where typname = 'ai_action_type') then
    create type public.ai_action_type as enum ('append', 'create_note', 'create_project', 'create_category');
  end if;
end
$$;

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  summary text,
  created_by_ai boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  title text not null,
  body_markdown text not null default '',
  created_by_ai boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.note_categories (
  note_id uuid not null references public.notes(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (note_id, category_id)
);

create table if not exists public.captures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  source_type public.capture_source_type not null,
  raw_text text,
  file_url text,
  status public.capture_status not null default 'pending',
  error_message text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create table if not exists public.chunks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  capture_id uuid not null references public.captures(id) on delete cascade,
  text text not null,
  token_count integer not null default 0 check (token_count >= 0),
  embedding vector(1536),
  created_at timestamptz not null default now()
);

create table if not exists public.ai_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  capture_id uuid references public.captures(id) on delete set null,
  action_type public.ai_action_type not null,
  target_id uuid,
  confidence numeric(4,3) not null check (confidence >= 0 and confidence <= 1),
  rationale text not null,
  evidence_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists projects_user_id_created_at_idx on public.projects (user_id, created_at desc);
create index if not exists notes_user_id_updated_at_idx on public.notes (user_id, updated_at desc);
create index if not exists notes_project_id_idx on public.notes (project_id);
create unique index if not exists categories_user_id_name_unique_idx on public.categories (user_id, lower(name));
create index if not exists captures_user_id_created_at_idx on public.captures (user_id, created_at desc);
create index if not exists chunks_user_id_capture_id_idx on public.chunks (user_id, capture_id);
create index if not exists ai_actions_user_id_created_at_idx on public.ai_actions (user_id, created_at desc);
create index if not exists chunks_embedding_idx
  on public.chunks
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
before update on public.projects
for each row
execute function public.set_updated_at();

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at
before update on public.notes
for each row
execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email)
  values (new.id, coalesce(new.email, ''))
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

alter table public.users enable row level security;
alter table public.projects enable row level security;
alter table public.notes enable row level security;
alter table public.categories enable row level security;
alter table public.note_categories enable row level security;
alter table public.captures enable row level security;
alter table public.chunks enable row level security;
alter table public.ai_actions enable row level security;

drop policy if exists "users_select_own" on public.users;
create policy "users_select_own"
  on public.users for select
  using (auth.uid() = id);

drop policy if exists "users_insert_own" on public.users;
create policy "users_insert_own"
  on public.users for insert
  with check (auth.uid() = id);

drop policy if exists "users_update_own" on public.users;
create policy "users_update_own"
  on public.users for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "projects_all_own" on public.projects;
create policy "projects_all_own"
  on public.projects
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "notes_all_own" on public.notes;
create policy "notes_all_own"
  on public.notes
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "categories_all_own" on public.categories;
create policy "categories_all_own"
  on public.categories
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "captures_all_own" on public.captures;
create policy "captures_all_own"
  on public.captures
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "chunks_all_own" on public.chunks;
create policy "chunks_all_own"
  on public.chunks
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "ai_actions_all_own" on public.ai_actions;
create policy "ai_actions_all_own"
  on public.ai_actions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "note_categories_read_own" on public.note_categories;
create policy "note_categories_read_own"
  on public.note_categories
  for select
  using (
    exists (
      select 1 from public.notes n
      where n.id = note_categories.note_id
      and n.user_id = auth.uid()
    )
  );

drop policy if exists "note_categories_write_own" on public.note_categories;
create policy "note_categories_write_own"
  on public.note_categories
  for all
  using (
    exists (
      select 1 from public.notes n
      where n.id = note_categories.note_id
      and n.user_id = auth.uid()
    )
    and exists (
      select 1 from public.categories c
      where c.id = note_categories.category_id
      and c.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.notes n
      where n.id = note_categories.note_id
      and n.user_id = auth.uid()
    )
    and exists (
      select 1 from public.categories c
      where c.id = note_categories.category_id
      and c.user_id = auth.uid()
    )
  );

create or replace function public.match_chunks(
  query_embedding vector(1536),
  match_user_id uuid,
  match_count int default 8
)
returns table (
  chunk_id uuid,
  capture_id uuid,
  content text,
  similarity float
)
language sql
stable
as $$
  select
    c.id as chunk_id,
    c.capture_id,
    c.text as content,
    1 - (c.embedding <=> query_embedding) as similarity
  from public.chunks c
  where c.user_id = match_user_id
    and c.embedding is not null
  order by c.embedding <=> query_embedding
  limit greatest(match_count, 1);
$$;