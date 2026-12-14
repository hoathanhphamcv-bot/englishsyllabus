-- 021 · Thêm sheet "Dạy bổ trợ" vào Ca dạy (loai = 'bo_tro'), cạnh Ca dạy chính và Ca dạy thêm.
-- Chỉ nới điều kiện cột loai; dữ liệu cũ giữ nguyên. Chạy sau 019_ca_day.sql và 020_tkb.sql.

alter table public.day_lop drop constraint if exists day_lop_loai_check;
alter table public.day_lop add constraint day_lop_loai_check check (loai in ('chinh', 'them', 'bo_tro'));

alter table public.ca_day drop constraint if exists ca_day_loai_check;
alter table public.ca_day add constraint ca_day_loai_check check (loai in ('chinh', 'them', 'bo_tro'));

select loai, count(*) from public.day_lop group by loai order by loai;
