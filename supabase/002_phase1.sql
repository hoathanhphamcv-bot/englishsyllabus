-- Phase 1 (English Game Hub): khối lớp, từ vựng, template, trò chơi, kết quả trận.
-- Chạy một lần trong Supabase → SQL Editor. Không xóa dữ liệu cũ; trang HTML cũ vẫn chạy.

-- 1. Khối lớp
create table if not exists public.grades (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  short text not null default '' check (char_length(short) <= 4),
  curriculum text not null default '',
  color text not null default '#d4202a' check (color ~ '^#[0-9a-fA-F]{6}$'),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

insert into public.grades (name, short, curriculum, color, sort_order)
select v.name, v.short, 'Global Success', v.color, v.sort_order
from (values ('Lớp 6','6','#d9590b',6),('Lớp 7','7','#0b7a62',7),('Lớp 8','8','#d4202a',8),('Lớp 9','9','#2457c5',9)) as v(name, short, color, sort_order)
where not exists (select 1 from public.grades);

-- 2. Bài học: gắn khối, thêm chủ đề; khối cũ (số) không còn bắt buộc
alter table public.lessons add column if not exists grade_id uuid references public.grades(id) on delete cascade;
alter table public.lessons add column if not exists topic_tags text[] not null default '{}';
alter table public.lessons alter column grade drop not null;
alter table public.lessons alter column game drop not null;
update public.lessons l set grade_id = g.id from public.grades g
 where l.grade_id is null and g.curriculum = 'Global Success' and g.short = l.grade::text;
update public.lessons set topic_tags = '{Tet,customs,traditions}' where id = 'lop8-unit05' and topic_tags = '{}';

-- 3. Câu hỏi: thêm loại Đúng/Sai và Điền từ
alter table public.questions add column if not exists answer_text text;
alter table public.questions drop constraint if exists questions_kind_check;
alter table public.questions drop constraint if exists questions_check;
alter table public.questions add constraint questions_kind_check check (kind in ('mcq','tf','fill','speak'));
alter table public.questions add constraint questions_shape_check check (
  (kind = 'speak') or
  (kind = 'fill' and answer_text is not null) or
  (kind in ('mcq','tf') and options is not null and answer is not null and answer < array_length(options,1)));

-- 4. Từ vựng
create table if not exists public.vocab_items (
  id bigint generated always as identity primary key,
  lesson_id text not null references public.lessons(id) on delete cascade on update cascade,
  position int not null default 0,
  word text not null check (char_length(word) between 1 and 80),
  pos text default '',
  ipa text default '',
  meaning_vi text default '',
  example text default '',
  image_url text default '',
  audio_url text default '',
  created_at timestamptz not null default now()
);
create index if not exists vocab_lesson_idx on public.vocab_items(lesson_id, position);

-- 5. Mẫu trò chơi
create table if not exists public.game_templates (
  key text primary key,
  name text not null,
  description text not null default '',
  default_rules text[] not null default '{}',
  content_source text not null default 'questions' check (content_source in ('questions','vocab')),
  content_kinds text[] not null default '{}',
  min_items int not null default 1,
  teams_min int not null default 2,
  teams_max int not null default 2,
  sort_order int not null default 0
);

insert into public.game_templates (key,name,description,default_rules,content_source,content_kinds,min_items,teams_min,teams_max,sort_order) values
('lixi','Săn Lì Xì','Hai đội lần lượt mở phong lì xì, mỗi phong bì là một câu hỏi hoặc một bất ngờ.',
 array['Hai đội lần lượt chọn một phong lì xì. Mỗi phong bì là một câu hỏi 100–300 điểm, có đồng hồ đếm ngược.','Trả lời đúng: nhận đủ điểm. Sai hoặc hết giờ: đội kia được cướp một nửa số điểm.','Phong bì đặc biệt: Lì xì may mắn, Nhân đôi, Cướp lì xì, Mừng tuổi đội bạn, Đổi vận, Pháo xịt, Thêm lượt.','Thử thách nói do giáo viên chấm “Đạt” hoặc “Chưa đạt”.'],
 'questions',array['mcq','tf','fill','speak'],12,2,2,1),
('flashcard','Flashcard','Lật thẻ từ vựng cho cả lớp: mặt trước là từ, mặt sau là nghĩa, phát âm bằng giọng đọc.',
 array['Giáo viên lật thẻ, cả lớp đọc to từ và đoán nghĩa.','Bấm loa để nghe phát âm, bấm Xáo thẻ để đổi thứ tự.'],
 'vocab',array[]::text[],5,0,0,2),
('quiz','Quiz show','Câu hỏi lần lượt, điểm tăng dần; đội giơ tay trước được trả lời.',
 array['Mỗi câu có điểm tăng dần theo thứ tự.','Đội giơ tay trước được trả lời. Sai thì các đội còn lại được trả lời tiếp.','Đội nhiều điểm nhất khi hết câu hỏi thắng.'],
 'questions',array['mcq','tf','fill'],10,2,4,3),
('matching','Ghép cặp','Lật hai ô để tìm cặp từ – nghĩa; ghép đúng được lật tiếp.',
 array['Các đội lần lượt lật hai ô.','Hai ô là một cặp từ – nghĩa: +100 điểm và được lật tiếp. Không khớp: hết lượt.','Lật hết các cặp thì kết thúc.'],
 'vocab',array[]::text[],6,2,4,4),
('hangman','Đoán từ','Đoán từng chữ cái của từ bí ẩn dựa vào gợi ý nghĩa tiếng Việt.',
 array['Các đội lần lượt đoán một chữ cái. Đúng: +10 điểm mỗi chữ và đoán tiếp. Sai: hết lượt.','Đoán đúng cả từ: +100 điểm. Sai quá 6 lần thì lộ đáp án, sang từ mới.'],
 'vocab',array[]::text[],5,2,4,5),
('wheel','Vòng quay','Quay vòng để ra ô điểm hoặc ô đặc biệt, rồi trả lời câu hỏi ngẫu nhiên.',
 array['Đội đến lượt bấm Quay. Ô điểm: trả lời đúng thì nhận số điểm đó.','Ô đặc biệt: Nhân đôi, Mất lượt, Thêm lượt, Cướp 100 điểm.','Hết câu hỏi hoặc bấm Kết thúc: đội nhiều điểm nhất thắng.'],
 'questions',array['mcq','tf','fill','speak'],8,2,4,6)
on conflict (key) do nothing;

-- 6. Trò chơi của từng bài
create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  lesson_id text not null references public.lessons(id) on delete cascade on update cascade,
  template_key text not null references public.game_templates(key),
  title text not null check (char_length(title) between 1 and 80),
  rules text[] not null default '{}',
  settings jsonb not null default '{}',
  item_filter jsonb not null default '{}',
  players text not null default '2 đội',
  duration text not null default '15–30 phút',
  is_favorite boolean not null default false,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists games_lesson_idx on public.games(lesson_id);

insert into public.games (lesson_id, template_key, title, rules, settings, item_filter, players, duration, is_favorite)
select l.id, 'lixi', coalesce(l.game,'Săn Lì Xì'), l.rules, '{"time":20}', '{"kinds":["mcq","speak"]}', coalesce(l.players,'2 đội'), coalesce(l.duration,'15–40 phút'), true
from public.lessons l where l.id = 'lop8-unit05' and not exists (select 1 from public.games g where g.lesson_id = l.id);

-- 7. Kết quả trận (2–4 đội). Bảng matches cũ giữ nguyên cho trang HTML cũ.
create table if not exists public.game_sessions (
  id bigint generated always as identity primary key,
  game_id uuid references public.games(id) on delete set null,
  lesson_id text references public.lessons(id) on delete set null on update cascade,
  class_name text check (char_length(class_name) <= 30),
  teams jsonb not null check (jsonb_typeof(teams) = 'array' and jsonb_array_length(teams) between 0 and 4 and length(teams::text) < 2000),
  tiles_played int check (tiles_played between 0 and 500),
  played_at timestamptz not null default now()
);
create index if not exists sessions_played_idx on public.game_sessions(played_at desc);

insert into public.game_sessions (game_id, lesson_id, class_name, teams, tiles_played, played_at)
select (select g.id from public.games g where g.lesson_id = m.lesson_id order by g.created_at limit 1), m.lesson_id, m.class_name,
       jsonb_build_array(jsonb_build_object('name',m.team_a,'score',m.score_a), jsonb_build_object('name',m.team_b,'score',m.score_b)), m.tiles, m.played_at
from public.matches m where not exists (select 1 from public.game_sessions);

-- 8. Quyền truy cập
alter table public.grades enable row level security;
alter table public.vocab_items enable row level security;
alter table public.game_templates enable row level security;
alter table public.games enable row level security;
alter table public.game_sessions enable row level security;

drop policy if exists grades_read on public.grades;
create policy grades_read on public.grades for select to anon, authenticated using (true);
drop policy if exists grades_write on public.grades;
create policy grades_write on public.grades for all to authenticated using (true) with check (true);

drop policy if exists vocab_read on public.vocab_items;
create policy vocab_read on public.vocab_items for select to anon, authenticated
  using (exists (select 1 from public.lessons l where l.id = lesson_id and (l.published or auth.role() = 'authenticated')));
drop policy if exists vocab_write on public.vocab_items;
create policy vocab_write on public.vocab_items for all to authenticated using (true) with check (true);

drop policy if exists templates_read on public.game_templates;
create policy templates_read on public.game_templates for select to anon, authenticated using (true);
drop policy if exists templates_write on public.game_templates;
create policy templates_write on public.game_templates for all to authenticated using (true) with check (true);

drop policy if exists games_read on public.games;
create policy games_read on public.games for select to anon, authenticated
  using ((published and exists (select 1 from public.lessons l where l.id = lesson_id and l.published)) or auth.role() = 'authenticated');
drop policy if exists games_write on public.games;
create policy games_write on public.games for all to authenticated using (true) with check (true);

drop policy if exists sessions_read on public.game_sessions;
create policy sessions_read on public.game_sessions for select to anon, authenticated using (true);
drop policy if exists sessions_insert on public.game_sessions;
create policy sessions_insert on public.game_sessions for insert to anon, authenticated with check (true);
drop policy if exists sessions_delete on public.game_sessions;
create policy sessions_delete on public.game_sessions for delete to authenticated using (true);

grant select on public.grades, public.vocab_items, public.game_templates, public.games, public.game_sessions to anon, authenticated;
grant insert on public.game_sessions to anon, authenticated;
grant insert, update, delete on public.grades, public.vocab_items, public.game_templates, public.games to authenticated;
grant delete on public.game_sessions to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

select (select count(*) from public.grades) grades, (select count(*) from public.lessons where grade_id is not null) lessons_linked,
       (select count(*) from public.game_templates) templates, (select count(*) from public.games) games, (select count(*) from public.game_sessions) sessions;
