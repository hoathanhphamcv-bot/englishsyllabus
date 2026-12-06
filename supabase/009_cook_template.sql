-- 009: Mẫu trò chơi "Thi nấu ăn" (cook) làm lại y hệt file Cooking Verbs Kitchen, chạy bằng dữ liệu của bài
alter table public.vocab_items add column if not exists video_url text;
alter table public.vocab_items add column if not exists emoji text;

insert into public.game_templates (key,name,description,default_rules,content_source,content_kinds,min_items,teams_min,teams_max,sort_order)
values ('cook','Thi nấu ăn','Các đội trả lời câu hỏi từ vựng để giành nguyên liệu; đủ 4 nguyên liệu là nấu xong một món phục vụ khách. Có thêm tab Flashcard để ôn từ.',
  array['Chọn 2–4 đội, số câu mỗi đội và thời gian trả lời, rồi bấm “Bắt đầu nấu!”.',
        'Các đội lần lượt trả lời câu trắc nghiệm A–D: xem ảnh/video đoán hành động, điền từ vào câu, chọn nghĩa hoặc chọn từ tiếng Anh.',
        'Trả lời đúng: lấy 1 nguyên liệu vào đĩa. Đủ 4 nguyên liệu: hoàn thành một món và phục vụ khách.',
        'Hết lượt, đội nấu được nhiều món nhất thắng (bằng món thì so số nguyên liệu).'],
  'vocab', array['mcq'], 4, 2, 4, 7)
on conflict (key) do update set name = excluded.name, description = excluded.description, default_rules = excluded.default_rules,
  content_kinds = excluded.content_kinds, min_items = excluded.min_items, teams_min = excluded.teams_min, teams_max = excluded.teams_max, sort_order = excluded.sort_order;

-- Video và emoji của Lớp 7 · Unit 5 (lấy từ file gốc)
update public.vocab_items v set video_url = x.video, emoji = x.emoji
from (values
  (1, '/media/lop7-unit05/peel.mp4', '🥔'),
  (2, '/media/lop7-unit05/chop.mp4', '🔪'),
  (3, '/media/lop7-unit05/dice.mp4', '🧊'),
  (4, '/media/lop7-unit05/slice.mp4', '🍅'),
  (5, '/media/lop7-unit05/grate.mp4', '🧀'),
  (6, '/media/lop7-unit05/grind.mp4', '☕'),
  (7, '/media/lop7-unit05/squeeze.mp4', '🍋'),
  (8, '/media/lop7-unit05/break.mp4', '🥚'),
  (9, '/media/lop7-unit05/beat.mp4', '🥣'),
  (10, null, '🧂'),
  (11, '/media/lop7-unit05/sprinkle.mp4', '🌿'),
  (12, '/media/lop7-unit05/pour.mp4', '🥛'),
  (13, '/media/lop7-unit05/mix.mp4', '🥣'),
  (14, '/media/lop7-unit05/stir.mp4', '🥄'),
  (15, null, '🌯'),
  (16, '/media/lop7-unit05/spread.mp4', '🍞'),
  (17, null, '🥢'),
  (18, '/media/lop7-unit05/roll.mp4', '🌀'),
  (19, null, '🔥'),
  (20, '/media/lop7-unit05/melt.mp4', '🧈'),
  (21, '/media/lop7-unit05/boil.mp4', '♨️'),
  (22, '/media/lop7-unit05/simmer.mp4', '🍜'),
  (23, null, '🍲'),
  (24, '/media/lop7-unit05/steam.mp4', '💨'),
  (25, '/media/lop7-unit05/fry.mp4', '🍳'),
  (26, '/media/lop7-unit05/grill.mp4', '🍗'),
  (27, '/media/lop7-unit05/roast.mp4', '🍖'),
  (28, '/media/lop7-unit05/bake.mp4', '🧁'),
  (29, null, '👩‍🍳'),
  (30, null, '📖'),
  (31, '/media/lop7-unit05/taste.mp4', '👅'),
  (32, null, '🍽️'),
  (33, null, '🧼')
) as x(position, video, emoji)
where v.lesson_id = 'lop7-unit05' and v.position = x.position;

-- Trò mới trong bài; ẩn bản HTML nhúng
insert into public.games (lesson_id, template_key, title, rules, settings, item_filter, players, duration, is_favorite)
select 'lop7-unit05', 'cook', 'Cooking Verbs Kitchen', '{}', '{}'::jsonb, '{}'::jsonb, '2–4 đội', '15–20 phút', true
where not exists (select 1 from public.games where lesson_id = 'lop7-unit05' and template_key = 'cook');
update public.games set published = false, is_favorite = false where lesson_id = 'lop7-unit05' and template_key = 'html';

select (select string_agg(template_key || ':' || published::text, ' | ' order by template_key) from public.games where lesson_id = 'lop7-unit05')
  || ' || video=' || (select count(*) from public.vocab_items where lesson_id = 'lop7-unit05' and video_url is not null)
  || ' emoji=' || (select count(*) from public.vocab_items where lesson_id = 'lop7-unit05' and emoji is not null) as result;
