-- 008: Loại trò chơi "HTML nguyên bản" + trò Thi nấu ăn (Cooking Verbs Kitchen) cho lop7-unit05
insert into public.game_templates (key,name,description,default_rules,content_source,content_kinds,min_items,teams_min,teams_max,sort_order)
values ('html','Trò chơi HTML','Một trò chơi làm sẵn dạng file HTML, mở nguyên bản toàn màn hình.',
  array['Bấm “Toàn màn hình” để trình chiếu.','Luật chơi nằm ngay trong trò chơi.'],
  'vocab', array[]::text[], 0, 0, 0, 99)
on conflict (key) do nothing;

-- Ẩn 6 trò đã tạo trước đó, chỉ giữ Thi nấu ăn
update public.games set published = false, is_favorite = false
where lesson_id = 'lop7-unit05' and template_key <> 'html';

insert into public.games (lesson_id, template_key, title, rules, settings, item_filter, players, duration, is_favorite)
select 'lop7-unit05', 'html', 'Thi nấu ăn: Cooking Verbs Kitchen',
  array['Mở tab “Thi nấu ăn”, chọn số đội và bắt đầu.','Mỗi câu trả lời đúng nhận một nguyên liệu; đủ 4 nguyên liệu thì nấu xong một món cho khách.','Tab “Flashcard” để ôn 33 động từ nấu ăn trước khi thi.'],
  '{"url":"/games/cooking-verbs-kitchen.html"}'::jsonb, '{}'::jsonb, '2–4 đội', '15–20 phút', true
where not exists (select 1 from public.games where lesson_id = 'lop7-unit05' and template_key = 'html');

select string_agg(template_key || ':' || published::text || ':' || title, ' | ' order by template_key) as result
from public.games where lesson_id = 'lop7-unit05';
