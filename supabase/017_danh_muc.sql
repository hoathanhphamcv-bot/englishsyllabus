-- 017 · Danh mục: lớp học, năm học, chủ đề… và các loại danh mục do giáo viên tự thêm
-- Chạy một lần trong Supabase → SQL Editor. Không đụng tới dữ liệu cũ.

-- 1. Loại danh mục (lop, nam_hoc, chu_de có sẵn; giáo viên thêm được loại khác)
create table if not exists public.danh_muc_loai (
  kind text primary key check (kind ~ '^[a-z0-9_]{2,30}$'),
  label text not null check (char_length(btrim(label)) between 1 and 40),
  icon text not null default '',
  builtin boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
insert into public.danh_muc_loai (kind, label, icon, builtin, sort_order) values
  ('lop', 'Lớp học', 'users', true, 1),
  ('nam_hoc', 'Năm học', 'clock', true, 2),
  ('chu_de', 'Chủ đề bài học', 'book', true, 3)
on conflict (kind) do nothing;

-- 2. Mục trong danh mục
create table if not exists public.danh_muc (
  id bigint generated always as identity primary key,
  kind text not null references public.danh_muc_loai(kind) on delete cascade on update cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  code text not null default '' check (char_length(code) <= 30),
  grade_id uuid references public.grades(id) on delete set null,     -- lớp học: thuộc khối nào
  parent_id bigint references public.danh_muc(id) on delete set null, -- lớp học: thuộc năm học nào
  size int check (size between 0 and 200),                            -- lớp học: sĩ số
  note text not null default '' check (char_length(note) <= 300),
  sort_order int not null default 0,
  active boolean not null default true,
  owner_id uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists danh_muc_name_uq on public.danh_muc (kind, lower(btrim(name)));
create index if not exists danh_muc_kind_idx on public.danh_muc (kind, sort_order);

-- 3. Quyền: khách xem mục đang dùng (để chọn lớp khi làm bài); giáo viên thêm/sửa; xóa: người tạo hoặc admin
alter table public.danh_muc_loai enable row level security;
alter table public.danh_muc enable row level security;
drop policy if exists dml_read on public.danh_muc_loai;
create policy dml_read on public.danh_muc_loai for select to anon, authenticated using (true);
drop policy if exists dml_insert on public.danh_muc_loai;
create policy dml_insert on public.danh_muc_loai for insert to authenticated with check (public.is_active() and not builtin);
drop policy if exists dml_update on public.danh_muc_loai;
create policy dml_update on public.danh_muc_loai for update to authenticated using (public.is_active()) with check (public.is_active());
drop policy if exists dml_delete on public.danh_muc_loai;
create policy dml_delete on public.danh_muc_loai for delete to authenticated using (public.is_admin() and not builtin);

drop policy if exists dm_read on public.danh_muc;
create policy dm_read on public.danh_muc for select to anon, authenticated using (active or public.is_active());
drop policy if exists dm_insert on public.danh_muc;
create policy dm_insert on public.danh_muc for insert to authenticated with check (public.is_active());
drop policy if exists dm_update on public.danh_muc;
create policy dm_update on public.danh_muc for update to authenticated using (public.is_active()) with check (public.is_active());
drop policy if exists dm_delete on public.danh_muc;
create policy dm_delete on public.danh_muc for delete to authenticated using (public.can_edit(owner_id));

grant select on public.danh_muc_loai, public.danh_muc to anon;
grant select, insert, update, delete on public.danh_muc_loai, public.danh_muc to authenticated;

-- 4. Gợi ý ban đầu: năm học hiện tại + các lớp đã từng nhập (trận đấu, giáo án, bài kiểm tra)
insert into public.danh_muc (kind, name, sort_order, owner_id)
values ('nam_hoc', '2026-2027', 1, null)
on conflict do nothing;
insert into public.danh_muc (kind, name, parent_id, owner_id, grade_id)
select 'lop', c.name, (select id from public.danh_muc where kind = 'nam_hoc' and name = '2026-2027'), null,
       (select g.id from public.grades g where g.short <> '' and c.name ~ ('^' || g.short || '\D') order by g.sort_order limit 1)
from (
  select distinct on (lower(n)) n as name from (
    select btrim(class_name) n from public.game_sessions where coalesce(btrim(class_name), '') <> ''
    union all select btrim(class_name) from public.lesson_plans where coalesce(btrim(class_name), '') <> ''
    union all select btrim(classroom) from public.test_attempts where coalesce(btrim(classroom), '') <> ''
  ) x where char_length(n) between 1 and 80
) c
on conflict do nothing;
update public.danh_muc d set sort_order = s.rn
from (select id, row_number() over (order by name) rn from public.danh_muc where kind = 'lop') s
where d.id = s.id and d.sort_order = 0;

select kind, count(*) from public.danh_muc group by kind order by kind;
