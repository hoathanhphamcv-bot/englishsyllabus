-- 023 · Lớp học: danh sách học sinh theo lớp (lớp lấy từ Ca dạy) + điểm các bài kiểm tra, để báo cáo theo khoảng thời gian.
-- Mỗi giáo viên chỉ thấy và sửa dữ liệu của mình; admin xem được của mọi người. Chạy sau 019_ca_day.sql. Chạy lại không sao.

-- 1. Học sinh của lớp (lop_id = lớp ở Ca dạy)
create table if not exists public.hoc_sinh (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid(),
  lop_id bigint not null references public.day_lop(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  ma text not null default '' check (char_length(ma) <= 30),       -- mã học sinh (không bắt buộc)
  note text not null default '' check (char_length(note) <= 200),
  sort_order int not null default 0,
  active boolean not null default true,                            -- false = đã nghỉ / chuyển lớp (ẩn, giữ điểm cũ)
  created_at timestamptz not null default now()
);
create index if not exists hoc_sinh_lop on public.hoc_sinh (lop_id, sort_order);

-- 2. Bài kiểm tra (một đầu điểm) của lớp trong một ngày
create table if not exists public.bai_diem (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid(),
  lop_id bigint not null references public.day_lop(id) on delete cascade,
  ngay date not null,
  ten text not null check (char_length(btrim(ten)) between 1 and 80),
  thang_diem numeric(6,2) not null default 10 check (thang_diem > 0 and thang_diem <= 1000),
  note text not null default '' check (char_length(note) <= 200),
  test_id text references public.tests(id) on delete set null,     -- lấy điểm từ bài kiểm tra online (không bắt buộc)
  created_at timestamptz not null default now()
);
create index if not exists bai_diem_owner_ngay on public.bai_diem (owner_id, ngay);
create index if not exists bai_diem_lop_ngay on public.bai_diem (lop_id, ngay);

-- 3. Điểm của từng học sinh trong một bài (diem trống = vắng / chưa có điểm, ghi chú ở note)
create table if not exists public.diem (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid(),
  bai_id bigint not null references public.bai_diem(id) on delete cascade,
  hs_id bigint not null references public.hoc_sinh(id) on delete cascade,
  diem numeric(7,2) check (diem >= 0 and diem <= 1000),
  note text not null default '' check (char_length(note) <= 200),
  updated_at timestamptz not null default now()
);
create unique index if not exists diem_uq on public.diem (bai_id, hs_id);
create index if not exists diem_hs on public.diem (hs_id);

-- 4. Quyền: của ai người nấy (giáo viên đang hoạt động); admin chỉ XEM được của mọi người
do $$
declare t text;
begin
  foreach t in array array['hoc_sinh', 'bai_diem', 'diem'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_active() and (owner_id = auth.uid() or public.is_admin()))', t || '_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_ins', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_active() and owner_id = auth.uid())', t || '_ins', t);
    execute format('drop policy if exists %I on public.%I', t || '_upd', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_active() and owner_id = auth.uid()) with check (public.is_active() and owner_id = auth.uid())', t || '_upd', t);
    execute format('drop policy if exists %I on public.%I', t || '_del', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_active() and owner_id = auth.uid())', t || '_del', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

select (select count(*) from public.hoc_sinh) hoc_sinh, (select count(*) from public.bai_diem) bai, (select count(*) from public.diem) diem;
