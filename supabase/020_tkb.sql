-- 020 · Thời khóa biểu theo kỳ + loại ca (theo lịch / tăng cường / dạy thay / đổi lịch)
-- Ca dạy thêm ở trung tâm = tăng cường, dạy thay giáo viên khác, đổi lịch.

-- 1. Loại ca
alter table public.ca_day add column if not exists hinh_thuc text not null default 'lich';
alter table public.ca_day drop constraint if exists ca_day_hinh_thuc_check;
alter table public.ca_day add constraint ca_day_hinh_thuc_check check (hinh_thuc in ('lich', 'tang_cuong', 'day_thay', 'doi_lich'));
-- một lớp trong một ngày: tối đa một dòng cho mỗi loại ca
drop index if exists public.ca_day_uq;
create unique index if not exists ca_day_uq2 on public.ca_day (owner_id, lop_id, ngay, hinh_thuc);

-- 2. Kỳ thời khóa biểu (ví dụ "Học kỳ I 2026-2027", từ ngày – đến ngày). Đổi lịch giữa kỳ: tạo kỳ mới từ ngày đổi.
create table if not exists public.tkb_ky (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid(),
  ten text not null check (char_length(btrim(ten)) between 1 and 80),
  tu_ngay date not null,
  den_ngay date not null,
  created_at timestamptz not null default now(),
  check (den_ngay >= tu_ngay)
);
create index if not exists tkb_ky_owner on public.tkb_ky (owner_id, tu_ngay);

-- 3. Lịch trong tuần của từng lớp: thu 1 = Thứ 2 … 7 = Chủ nhật
create table if not exists public.tkb_lich (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid(),
  ky_id bigint not null references public.tkb_ky(id) on delete cascade,
  lop_id bigint not null references public.day_lop(id) on delete cascade,
  thu int not null check (thu between 1 and 7),
  buoi text not null default '' check (buoi in ('', 'sang', 'chieu', 'toi')),
  so_ca int not null default 1 check (so_ca between 1 and 20),
  created_at timestamptz not null default now()
);
create unique index if not exists tkb_lich_uq on public.tkb_lich (ky_id, lop_id, thu);

-- 4. Quyền: như ca dạy — của ai người nấy, admin chỉ xem
alter table public.tkb_ky enable row level security;
alter table public.tkb_lich enable row level security;
drop policy if exists tkb_ky_read on public.tkb_ky;
create policy tkb_ky_read on public.tkb_ky for select to authenticated using (public.is_active() and (owner_id = auth.uid() or public.is_admin()));
drop policy if exists tkb_ky_ins on public.tkb_ky;
create policy tkb_ky_ins on public.tkb_ky for insert to authenticated with check (public.is_active() and owner_id = auth.uid());
drop policy if exists tkb_ky_upd on public.tkb_ky;
create policy tkb_ky_upd on public.tkb_ky for update to authenticated using (public.is_active() and owner_id = auth.uid()) with check (public.is_active() and owner_id = auth.uid());
drop policy if exists tkb_ky_del on public.tkb_ky;
create policy tkb_ky_del on public.tkb_ky for delete to authenticated using (public.is_active() and owner_id = auth.uid());
drop policy if exists tkb_lich_read on public.tkb_lich;
create policy tkb_lich_read on public.tkb_lich for select to authenticated using (public.is_active() and (owner_id = auth.uid() or public.is_admin()));
drop policy if exists tkb_lich_ins on public.tkb_lich;
create policy tkb_lich_ins on public.tkb_lich for insert to authenticated with check (public.is_active() and owner_id = auth.uid());
drop policy if exists tkb_lich_upd on public.tkb_lich;
create policy tkb_lich_upd on public.tkb_lich for update to authenticated using (public.is_active() and owner_id = auth.uid()) with check (public.is_active() and owner_id = auth.uid());
drop policy if exists tkb_lich_del on public.tkb_lich;
create policy tkb_lich_del on public.tkb_lich for delete to authenticated using (public.is_active() and owner_id = auth.uid());
revoke all on public.tkb_ky, public.tkb_lich from anon;
grant select, insert, update, delete on public.tkb_ky, public.tkb_lich to authenticated;

select (select count(*) from public.ca_day) ca, (select count(*) from public.tkb_ky) ky, (select count(*) from public.tkb_lich) lich;
