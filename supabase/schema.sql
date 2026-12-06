-- Database cho app Bài giảng Tiếng Anh. Chạy một lần trong Supabase → SQL Editor.

create table if not exists public.lessons (
  id text primary key check (id ~ '^[a-z0-9-]{3,40}$'),
  grade int not null check (grade between 1 and 12),
  unit int not null check (unit between 1 and 20),
  title text not null,
  game text not null default 'Săn Lì Xì',
  game_type text not null default 'lixi',
  players text default '2 đội',
  duration text default '15–40 phút',
  summary text default '',
  skills text[] default '{}',
  keywords text default '',
  rules text[] default '{}',
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.questions (
  id bigint generated always as identity primary key,
  lesson_id text not null references public.lessons(id) on delete cascade on update cascade,
  position int not null default 0,
  kind text not null default 'mcq' check (kind in ('mcq','speak')),
  category text not null default 'vocab',
  points int not null default 100 check (points between 50 and 500),
  prompt text not null default '',
  options text[],
  answer int check (answer between 0 and 3),
  explanation text default '',
  worksheet_no int,
  passage_label text,
  passage text,
  created_at timestamptz not null default now(),
  check (kind = 'speak' or (array_length(options,1) = 4 and answer is not null))
);
create index if not exists questions_lesson_idx on public.questions(lesson_id, position);

create table if not exists public.matches (
  id bigint generated always as identity primary key,
  lesson_id text references public.lessons(id) on delete set null on update cascade,
  class_name text check (char_length(class_name) <= 30),
  team_a text not null check (char_length(team_a) between 1 and 30),
  team_b text not null check (char_length(team_b) between 1 and 30),
  score_a int not null check (score_a between 0 and 100000),
  score_b int not null check (score_b between 0 and 100000),
  tiles int check (tiles between 1 and 200),
  played_at timestamptz not null default now()
);
create index if not exists matches_played_idx on public.matches(played_at desc);

-- Quyền: ai cũng đọc được bài đã xuất bản và lưu kết quả trận; chỉ giáo viên đăng nhập mới sửa được.
alter table public.lessons enable row level security;
alter table public.questions enable row level security;
alter table public.matches enable row level security;

drop policy if exists lessons_read on public.lessons;
create policy lessons_read on public.lessons for select to anon, authenticated
  using (published or auth.role() = 'authenticated');
drop policy if exists lessons_write on public.lessons;
create policy lessons_write on public.lessons for all to authenticated using (true) with check (true);

drop policy if exists questions_read on public.questions;
create policy questions_read on public.questions for select to anon, authenticated
  using (exists (select 1 from public.lessons l where l.id = lesson_id and (l.published or auth.role() = 'authenticated')));
drop policy if exists questions_write on public.questions;
create policy questions_write on public.questions for all to authenticated using (true) with check (true);

drop policy if exists matches_read on public.matches;
create policy matches_read on public.matches for select to anon, authenticated using (true);
drop policy if exists matches_insert on public.matches;
create policy matches_insert on public.matches for insert to anon, authenticated with check (true);
drop policy if exists matches_delete on public.matches;
create policy matches_delete on public.matches for delete to authenticated using (true);

grant usage on schema public to anon, authenticated;
grant select on public.lessons, public.questions, public.matches to anon, authenticated;
grant insert on public.matches to anon, authenticated;
grant insert, update, delete on public.lessons, public.questions to authenticated;
grant delete on public.matches to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
