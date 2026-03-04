alter table public.captures
  add column if not exists note_id uuid references public.notes(id) on delete set null,
  add column if not exists project_id uuid references public.projects(id) on delete set null;

create index if not exists captures_note_id_idx on public.captures (note_id);
create index if not exists captures_project_id_idx on public.captures (project_id);