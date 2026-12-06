-- 011: Mục KIỂM TRA — đề kiểm tra (giáo viên soạn) và lượt làm của học sinh (nhập tên, lớp).
-- Chạy một lần trong Supabase → SQL Editor. Không đụng tới dữ liệu cũ; chạy lại không sao.

-- 1. Đề kiểm tra
create table if not exists public.tests (
  id text primary key default ('kt-' || substr(md5(random()::text || clock_timestamp()::text), 1, 7)),
  title text not null check (char_length(title) between 1 and 120),
  subtitle text not null default '' check (char_length(subtitle) <= 80),
  intro text not null default '' check (char_length(intro) <= 400),
  cover_url text,
  -- sections: [{ "kind": "write|choose|order", "name", "title", "guide", "example",
  --              "items": [{ "cue", "image", "answers": [..], "options": [..], "words": [..] }] }]
  sections jsonb not null default '[]',
  is_open boolean not null default true,
  show_board boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Lượt làm bài
create table if not exists public.test_attempts (
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique default gen_random_uuid(),
  test_id text not null references public.tests(id) on delete cascade on update cascade,
  name text not null check (char_length(name) between 1 and 60),
  classroom text not null check (char_length(classroom) between 1 and 40),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz,
  score int,
  max_score int,
  answers jsonb not null default '[]'
);
create index if not exists test_attempts_test_idx on public.test_attempts(test_id, started_at desc);

-- 3. Quyền: học sinh chỉ đọc đề đang mở; lượt làm chỉ đi qua các hàm bên dưới; giáo viên (đăng nhập) toàn quyền
alter table public.tests enable row level security;
alter table public.test_attempts enable row level security;
drop policy if exists tests_read on public.tests;
create policy tests_read on public.tests for select to anon, authenticated using (is_open or auth.role() = 'authenticated');
drop policy if exists tests_write on public.tests;
create policy tests_write on public.tests for all to authenticated using (true) with check (true);
drop policy if exists attempts_teacher on public.test_attempts;
create policy attempts_teacher on public.test_attempts for all to authenticated using (true) with check (true);
grant select on public.tests to anon, authenticated;
grant insert, update, delete on public.tests to authenticated;
revoke all on public.test_attempts from anon;
grant select, insert, update, delete on public.test_attempts to authenticated;

-- 4. Hàm cho học sinh
create or replace function public.test_start(p_test text, p_name text, p_class text) returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if not exists (select 1 from tests where id = p_test and is_open) then raise exception 'Bài kiểm tra đang đóng.'; end if;
  p_name := btrim(coalesce(p_name, '')); p_class := btrim(coalesce(p_class, ''));
  if p_name = '' or p_class = '' or char_length(p_name) > 60 or char_length(p_class) > 40 then raise exception 'Em điền tên và lớp nhé.'; end if;
  insert into test_attempts(test_id, name, classroom) values (p_test, p_name, p_class) returning token into t;
  return t;
end $$;

create or replace function public.test_save(p_token uuid, p_answers jsonb, p_score int, p_max int, p_done boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if jsonb_typeof(p_answers) <> 'array' or pg_column_size(p_answers) > 200000 then raise exception 'Dữ liệu không hợp lệ.'; end if;
  update test_attempts set
    answers = p_answers,
    max_score = greatest(0, least(coalesce(p_max, 0), 500)),
    score = greatest(0, least(coalesce(p_score, 0), coalesce(p_max, 0), 500)),
    updated_at = now(),
    finished_at = case when p_done then now() else null end
  where token = p_token and finished_at is null;
end $$;

create or replace function public.test_board(p_test text, p_token uuid)
returns table(name text, classroom text, score int, max_score int, seconds int, finished_at timestamptz, mine boolean)
language sql stable security definer set search_path = public as $$
  select b.name, b.classroom, b.score, b.max_score, b.seconds, b.finished_at, b.mine from (
    select distinct on (lower(btrim(a.name)), lower(btrim(a.classroom)))
      a.name, a.classroom, a.score, a.max_score,
      extract(epoch from a.finished_at - a.started_at)::int as seconds, a.finished_at,
      coalesce(bool_or(a.token = p_token) over (partition by lower(btrim(a.name)), lower(btrim(a.classroom))), false) as mine
    from test_attempts a join tests t on t.id = a.test_id
    where a.test_id = p_test and a.finished_at is not null and t.show_board
    order by lower(btrim(a.name)), lower(btrim(a.classroom)), a.score desc nulls last, a.finished_at - a.started_at
  ) b order by b.score desc nulls last, b.seconds, b.finished_at limit 200
$$;

revoke all on function public.test_start(text, text, text) from public;
revoke all on function public.test_save(uuid, jsonb, int, int, boolean) from public;
revoke all on function public.test_board(text, uuid) from public;
grant execute on function public.test_start(text, text, text) to anon, authenticated;
grant execute on function public.test_save(uuid, jsonb, int, int, boolean) to anon, authenticated;
grant execute on function public.test_board(text, uuid) to anon, authenticated;

-- 5. Đề mẫu: Unit 4 · Writing 1 (từ bài "Your homework")
insert into public.tests (id, title, subtitle, intro, cover_url, sections)
values ('u4-writing1', 'Your homework', 'UNIT 4 · WRITING 1', 'Luyện viết cùng Jimbo và các bạn', '/kiem-tra/u4w1/5.webp',
$seed$[{"kind": "write", "name": "Look and write", "title": "Look and write.", "guide": "Nhìn tranh và viết câu với chủ ngữ đã cho. Dùng is cho dấu ✓ và isn’t cho dấu ✗.", "example": "Jimbo / happy ✓ → Jimbo is happy.", "items": [{"cue": "Grandma / young ✗", "answers": ["Grandma isn’t young."], "image": "/kiem-tra/u4w1/6.webp"}, {"cue": "Lily / sad ✗", "answers": ["Lily isn’t sad."], "image": "/kiem-tra/u4w1/7.webp"}, {"cue": "Dan / sad ✓", "answers": ["Dan is sad."], "image": "/kiem-tra/u4w1/8.webp"}, {"cue": "Dan / slow ✗", "answers": ["Dan isn’t slow."], "image": "/kiem-tra/u4w1/9.webp"}, {"cue": "Grandpa / old ✓", "answers": ["Grandpa is old."], "image": "/kiem-tra/u4w1/10.webp"}, {"cue": "Lily / funny ✓", "answers": ["Lily is funny."], "image": "/kiem-tra/u4w1/11.webp"}]}, {"kind": "choose", "name": "He, she or it", "title": "Choose he, she or it.", "guide": "Chọn đại từ (he, she hoặc it) thay cho chủ ngữ.", "example": "Dan → he", "items": [{"cue": "Lily", "answers": ["she"], "options": ["he", "she", "it"], "image": "/kiem-tra/u4w1/13.webp"}, {"cue": "the bus", "answers": ["it"], "options": ["he", "she", "it"], "image": "/kiem-tra/u4w1/15.webp"}, {"cue": "Mr Jolly", "answers": ["he"], "options": ["he", "she", "it"], "image": "/kiem-tra/u4w1/14.webp"}, {"cue": "Grandpa", "answers": ["he"], "options": ["he", "she", "it"], "image": "/kiem-tra/u4w1/17.webp"}, {"cue": "the taxi", "answers": ["it"], "options": ["he", "she", "it"], "image": "/kiem-tra/u4w1/18.webp"}, {"cue": "Mother", "answers": ["she"], "options": ["he", "she", "it"]}, {"cue": "the balloon", "answers": ["it"], "options": ["he", "she", "it"]}, {"cue": "Grandma", "answers": ["she"], "options": ["he", "she", "it"], "image": "/kiem-tra/u4w1/16.webp"}, {"cue": "Biffo", "answers": ["he"], "options": ["he", "she", "it"]}]}, {"kind": "order", "name": "Word order", "title": "Put the words in order.", "guide": "Chạm lần lượt vào các thẻ để ghép câu, rồi bấm Kiểm tra.", "example": "", "items": [{"cue": "Question", "answers": ["Is Lily short?"], "words": ["Lily", "Is", "short", "?"]}, {"cue": "Answer · Is Lily short?", "answers": ["No, she isn’t."], "words": ["isn’t", "No,", "she", "."]}, {"cue": "Question", "answers": ["Is the snake long?"], "words": ["the snake", "long", "Is", "?"]}, {"cue": "Answer · Is the snake long?", "answers": ["Yes, it is."], "words": ["Yes,", "is", "it", "."]}, {"cue": "Question", "answers": ["Is Dan happy?"], "words": ["happy", "Dan", "Is", "?"]}, {"cue": "Answer · Is Dan happy?", "answers": ["Yes, he is."], "words": ["he", "Yes,", "is", "."]}, {"cue": "Question", "answers": ["Is the bike new?"], "words": ["new", "Is", "the bike", "?"]}, {"cue": "Answer · Is the bike new?", "answers": ["No, it isn’t."], "words": ["it", "isn’t", "No,", "."]}, {"cue": "Question", "answers": ["Is Grandma old?"], "words": ["Grandma", "old", "Is", "?"]}, {"cue": "Answer · Is Grandma old?", "answers": ["Yes, she is."], "words": ["is", "she", "Yes,", "."]}]}, {"kind": "write", "name": "Write sentences", "title": "Write the sentences.", "guide": "Viết lại cụm từ thành câu bắt đầu bằng The.", "example": "an old clown → The clown is old.", "items": [{"cue": "a red balloon", "answers": ["The balloon is red."]}, {"cue": "a long snake", "answers": ["The snake is long."]}, {"cue": "a new bike", "answers": ["The bike is new."]}, {"cue": "a happy princess", "answers": ["The princess is happy."]}, {"cue": "a big ship", "answers": ["The ship is big."]}, {"cue": "a slow turtle", "answers": ["The turtle is slow."]}, {"cue": "a small boat", "answers": ["The boat is small."]}, {"cue": "a fast motorbike", "answers": ["The motorbike is fast."]}, {"cue": "a tall giraffe", "answers": ["The giraffe is tall."]}, {"cue": "an old car", "answers": ["The car is old."]}]}]$seed$::jsonb)
on conflict (id) do nothing;

select (select count(*) from public.tests) tests,
       (select jsonb_array_length(sections) from public.tests where id = 'u4-writing1') sections,
       (select count(*) from public.test_attempts) attempts;
