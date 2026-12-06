-- 018 · Bài kiểm tra thuộc khối lớp (và Unit, không bắt buộc) để chia theo khối như bài học, trò chơi
alter table public.tests add column if not exists grade_id uuid references public.grades(id) on delete set null;
alter table public.tests add column if not exists unit int check (unit between 1 and 20);
create index if not exists tests_grade_idx on public.tests(grade_id);
select count(*) tests, count(grade_id) co_khoi from public.tests;
