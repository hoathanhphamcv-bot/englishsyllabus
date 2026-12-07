-- 019 · Ca dạy: giáo viên tích lớp đã dạy mỗi ngày (ca chính ở trung tâm, ca dạy thêm bên ngoài), cuối tháng ra báo cáo
-- Mỗi giáo viên chỉ thấy và sửa ca của mình; admin xem được của mọi người.

-- 1. Lớp tôi dạy (riêng từng giáo viên). loai: 'chinh' = ca chính ở trung tâm, 'them' = dạy thêm ngoài trung tâm
create table if not exists public.day_lop (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid(),
  loai text not null check (loai in ('chinh', 'them')),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  danh_muc_id bigint references public.danh_muc(id) on delete set null,  -- lớp lấy từ Danh mục (không bắt buộc)
  don_gia int not null default 0 check (don_gia between 0 and 100000000), -- đơn giá một ca (đồng)
  buoi text not null default '' check (buoi in ('', 'sang', 'chieu', 'toi')), -- buổi hay dạy
  note text not null default '' check (char_length(note) <= 200),
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists day_lop_name_uq on public.day_lop (owner_id, loai, lower(btrim(name)));

-- 2. Ca đã dạy (mỗi lớp tối đa một dòng mỗi ngày; giữ lại tên lớp, loại, đơn giá lúc tích để báo cáo cũ không đổi)
create table if not exists public.ca_day (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid(),
  lop_id bigint references public.day_lop(id) on delete set null,
  ngay date not null,
  loai text not null check (loai in ('chinh', 'them')),
  ten_lop text not null check (char_length(btrim(ten_lop)) between 1 and 80),
  so_ca int not null default 1 check (so_ca between 1 and 20),
  buoi text not null default '' check (buoi in ('', 'sang', 'chieu', 'toi')),
  don_gia int not null default 0 check (don_gia between 0 and 100000000),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists ca_day_uq on public.ca_day (owner_id, lop_id, ngay);
create index if not exists ca_day_owner_ngay on public.ca_day (owner_id, ngay);

-- 3. Quyền: của ai người nấy (giáo viên đang hoạt động); admin chỉ XEM được của mọi người, không sửa/xóa
alter table public.day_lop enable row level security;
alter table public.ca_day enable row level security;
drop policy if exists day_lop_rw on public.day_lop;
drop policy if exists day_lop_read on public.day_lop;
create policy day_lop_read on public.day_lop for select to authenticated using (public.is_active() and (owner_id = auth.uid() or public.is_admin()));
drop policy if exists day_lop_ins on public.day_lop;
create policy day_lop_ins on public.day_lop for insert to authenticated with check (public.is_active() and owner_id = auth.uid());
drop policy if exists day_lop_upd on public.day_lop;
create policy day_lop_upd on public.day_lop for update to authenticated using (public.is_active() and owner_id = auth.uid()) with check (public.is_active() and owner_id = auth.uid());
drop policy if exists day_lop_del on public.day_lop;
create policy day_lop_del on public.day_lop for delete to authenticated using (public.is_active() and owner_id = auth.uid());
drop policy if exists ca_day_rw on public.ca_day;
drop policy if exists ca_day_read on public.ca_day;
create policy ca_day_read on public.ca_day for select to authenticated using (public.is_active() and (owner_id = auth.uid() or public.is_admin()));
drop policy if exists ca_day_ins on public.ca_day;
create policy ca_day_ins on public.ca_day for insert to authenticated with check (public.is_active() and owner_id = auth.uid());
drop policy if exists ca_day_upd on public.ca_day;
create policy ca_day_upd on public.ca_day for update to authenticated using (public.is_active() and owner_id = auth.uid()) with check (public.is_active() and owner_id = auth.uid());
drop policy if exists ca_day_del on public.ca_day;
create policy ca_day_del on public.ca_day for delete to authenticated using (public.is_active() and owner_id = auth.uid());
revoke all on public.day_lop, public.ca_day from anon;
grant select, insert, update, delete on public.day_lop, public.ca_day to authenticated;

select (select count(*) from public.day_lop) lop, (select count(*) from public.ca_day) ca;
