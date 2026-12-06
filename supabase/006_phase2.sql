-- Phase 2 (English Game Hub): giáo án, chia sẻ/tự luyện, ảnh/âm thanh, câu hỏi AI chờ duyệt.
-- Chạy một lần trong Supabase → SQL Editor. Không xóa dữ liệu cũ.

-- 1. Giáo án: mỗi bài có thể có nhiều giáo án (nhiều lớp, nhiều phiên bản)
create table if not exists public.lesson_plans (
  id uuid primary key default gen_random_uuid(),
  lesson_id text not null references public.lessons(id) on delete cascade on update cascade,
  title text not null default 'Giáo án' check (char_length(title) between 1 and 120),
  class_name text not null default '' check (char_length(class_name) <= 30),
  minutes int not null default 45 check (minutes between 10 and 180),
  objectives text[] not null default '{}',
  -- steps: [{ "stage": "warmup|presentation|practice|production|wrapup", "minutes": 5, "activity": "...", "game_id": "uuid|null", "note": "..." }]
  steps jsonb not null default '[]',
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lesson_plans_lesson_idx on public.lesson_plans(lesson_id, created_at);

-- 2. Câu hỏi: nguồn (giáo viên / AI) và trạng thái (dùng được / nháp chờ duyệt)
alter table public.questions add column if not exists source text not null default 'manual';
alter table public.questions add column if not exists status text not null default 'ready';
alter table public.questions drop constraint if exists questions_source_check;
alter table public.questions add constraint questions_source_check check (source in ('manual','ai'));
alter table public.questions drop constraint if exists questions_status_check;
alter table public.questions add constraint questions_status_check check (status in ('ready','draft'));

-- 3. Trò chơi: bật link tự luyện cho học sinh
alter table public.games add column if not exists practice boolean not null default false;

-- 4. Quyền
alter table public.lesson_plans enable row level security;
drop policy if exists plans_read on public.lesson_plans;
create policy plans_read on public.lesson_plans for select to anon, authenticated
  using (published or auth.role() = 'authenticated');
drop policy if exists plans_write on public.lesson_plans;
create policy plans_write on public.lesson_plans for all to authenticated using (true) with check (true);
grant select on public.lesson_plans to anon, authenticated;
grant insert, update, delete on public.lesson_plans to authenticated;

-- Câu nháp (AI) chỉ giáo viên thấy
drop policy if exists questions_read on public.questions;
create policy questions_read on public.questions for select to anon, authenticated
  using ((status = 'ready' and exists (select 1 from public.lessons l where l.id = lesson_id and l.published)) or auth.role() = 'authenticated');

-- 5. Kho file ảnh / âm thanh (đọc công khai, chỉ giáo viên tải lên)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 2097152, array['image/jpeg','image/png','image/webp','image/gif','audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','audio/webm','audio/ogg'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects for select to anon, authenticated using (bucket_id = 'media');
drop policy if exists media_insert on storage.objects;
create policy media_insert on storage.objects for insert to authenticated with check (bucket_id = 'media');
drop policy if exists media_update on storage.objects;
create policy media_update on storage.objects for update to authenticated using (bucket_id = 'media');
drop policy if exists media_delete on storage.objects;
create policy media_delete on storage.objects for delete to authenticated using (bucket_id = 'media');

-- 6. Giáo án mẫu cho Unit 5 (5 bước, 45 phút), gắn trò chơi Săn Lì Xì nếu có
insert into public.lesson_plans (lesson_id, title, minutes, objectives, steps)
select 'lop8-unit05', 'Unit 5 · Ôn tập Our customs and traditions', 45,
  array['Nhớ và dùng đúng 20 từ vựng về phong tục ngày Tết', 'Làm đúng câu trắc nghiệm ngữ pháp, từ loại và đọc hiểu của Unit 5'],
  jsonb_build_array(
    jsonb_build_object('stage','warmup','minutes',5,'activity','Chiếu ảnh ngày Tết, hỏi nhanh: gia đình em làm gì đêm giao thừa?','game_id',null,'note',''),
    jsonb_build_object('stage','presentation','minutes',10,'activity','Ôn 20 từ vựng: đọc mẫu, cả lớp đọc theo, chọn nghĩa đúng.','game_id',(select id from public.games where lesson_id = 'lop8-unit05' and template_key = 'flashcard' limit 1),'note',''),
    jsonb_build_object('stage','practice','minutes',15,'activity','Chia 2 đội chơi Săn Lì Xì với câu trắc nghiệm của phiếu.','game_id',(select id from public.games where lesson_id = 'lop8-unit05' and template_key = 'lixi' limit 1),'note',''),
    jsonb_build_object('stage','production','minutes',10,'activity','Làm phiếu trắc nghiệm 10 câu (đề A/B), đổi chéo chấm.','game_id',null,'note',''),
    jsonb_build_object('stage','wrapup','minutes',5,'activity','Tổng kết điểm, nhắc từ khó; giao link tự luyện ở nhà.','game_id',null,'note','')
  )
where exists (select 1 from public.lessons where id = 'lop8-unit05')
  and not exists (select 1 from public.lesson_plans where lesson_id = 'lop8-unit05');

select (select count(*) from public.lesson_plans) plans,
       (select count(*) from public.questions where status = 'ready') ready_questions,
       (select count(*) from storage.buckets where id = 'media') media_bucket;
