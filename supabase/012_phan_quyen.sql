-- 012: Đăng ký tài khoản + phân quyền (admin / giáo viên).
-- Chạy một lần trong Supabase → SQL Editor. Chạy lại không sao.
-- • Tài khoản đang có sẵn trở thành ADMIN, đang hoạt động.
-- • Tài khoản đăng ký mới: giáo viên, trạng thái "chờ duyệt" — chưa đọc/sửa được gì của khu soạn bài cho tới khi admin duyệt.
-- • Mọi giáo viên xem và dùng chung kho bài; chỉ sửa/xóa bài, trò chơi, giáo án, đề kiểm tra do mình tạo. Admin sửa được tất cả.
-- • Kết quả học sinh: mọi giáo viên đang hoạt động đều xem được.

-- 1. Hồ sơ người dùng
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '' check (char_length(full_name) <= 80),
  role text not null default 'teacher' check (role in ('admin', 'teacher')),
  status text not null default 'pending' check (status in ('pending', 'active', 'locked')),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid
);

-- tài khoản đã có trước khi bật phân quyền → admin
insert into public.profiles (id, email, full_name, role, status, approved_at)
select u.id, coalesce(u.email, ''), left(coalesce(u.raw_user_meta_data->>'full_name', ''), 80), 'admin', 'active', now()
from auth.users u
on conflict (id) do nothing;

-- tài khoản mới đăng ký → hồ sơ giáo viên chờ duyệt
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), left(btrim(coalesce(new.raw_user_meta_data->>'full_name', '')), 80))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- 2. Người tạo (chủ sở hữu) của bài, trò chơi, giáo án, đề kiểm tra
alter table public.lessons add column if not exists owner_id uuid references auth.users(id) on delete set null default auth.uid();
alter table public.games add column if not exists owner_id uuid references auth.users(id) on delete set null default auth.uid();
alter table public.lesson_plans add column if not exists owner_id uuid references auth.users(id) on delete set null default auth.uid();
alter table public.tests add column if not exists owner_id uuid references auth.users(id) on delete set null default auth.uid();
-- dữ liệu cũ thuộc về admin đầu tiên
update public.lessons set owner_id = (select id from public.profiles where role = 'admin' order by created_at, id limit 1) where owner_id is null;
update public.games set owner_id = (select id from public.profiles where role = 'admin' order by created_at, id limit 1) where owner_id is null;
update public.lesson_plans set owner_id = (select id from public.profiles where role = 'admin' order by created_at, id limit 1) where owner_id is null;
update public.tests set owner_id = (select id from public.profiles where role = 'admin' order by created_at, id limit 1) where owner_id is null;

-- 3. Hàm kiểm tra quyền (dùng trong chính sách bên dưới)
create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status = 'active')
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status = 'active' and role = 'admin')
$$;
create or replace function public.can_edit(p_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (p_owner is not null and p_owner = auth.uid() and public.is_active())
$$;
create or replace function public.can_edit_lesson(p_lesson text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_active() and exists (select 1 from lessons where id = p_lesson and owner_id = auth.uid()))
$$;
grant execute on function public.is_active(), public.is_admin(), public.can_edit(uuid), public.can_edit_lesson(text) to anon, authenticated;

-- 4. Quyền trên bảng hồ sơ: tự xem mình; giáo viên đang hoạt động xem được tên đồng nghiệp; chỉ đổi qua hàm bên dưới
alter table public.profiles enable row level security;
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (id = auth.uid() or public.is_active());
revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles to authenticated;

create or replace function public.admin_set_user(p_id uuid, p_role text, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Chỉ admin được làm việc này.'; end if;
  if p_role not in ('admin', 'teacher') or p_status not in ('pending', 'active', 'locked') then raise exception 'Giá trị không hợp lệ.'; end if;
  if p_id = auth.uid() and (p_role <> 'admin' or p_status <> 'active') then
    raise exception 'Không thể tự hạ quyền hoặc tự khóa tài khoản của chính mình.';
  end if;
  update profiles set role = p_role, status = p_status,
    approved_at = case when p_status = 'active' then coalesce(approved_at, now()) else approved_at end,
    approved_by = case when p_status = 'active' then coalesce(approved_by, auth.uid()) else approved_by end
  where id = p_id;
  if not found then raise exception 'Không tìm thấy tài khoản.'; end if;
end $$;

create or replace function public.update_my_name(p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Chưa đăng nhập.'; end if;
  update profiles set full_name = left(btrim(coalesce(p_name, '')), 80) where id = auth.uid();
end $$;

revoke all on function public.admin_set_user(uuid, text, text) from public;
revoke all on function public.update_my_name(text) from public;
grant execute on function public.admin_set_user(uuid, text, text), public.update_my_name(text) to authenticated;

-- 5. Chính sách mới: "đăng nhập" không còn đủ — phải là tài khoản đang hoạt động
-- Khối lớp, mẫu trò chơi: chỉ admin sửa
drop policy if exists grades_write on public.grades;
create policy grades_write on public.grades for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists templates_write on public.game_templates;
create policy templates_write on public.game_templates for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Bài học
drop policy if exists lessons_read on public.lessons;
create policy lessons_read on public.lessons for select to anon, authenticated using (published or public.is_active());
drop policy if exists lessons_write on public.lessons;
drop policy if exists lessons_insert on public.lessons;
drop policy if exists lessons_update on public.lessons;
drop policy if exists lessons_delete on public.lessons;
create policy lessons_insert on public.lessons for insert to authenticated with check (public.is_active() and (owner_id = auth.uid() or public.is_admin()));
create policy lessons_update on public.lessons for update to authenticated using (public.can_edit(owner_id)) with check (public.can_edit(owner_id));
create policy lessons_delete on public.lessons for delete to authenticated using (public.can_edit(owner_id));

-- Câu hỏi, từ vựng: theo chủ của bài
drop policy if exists questions_read on public.questions;
create policy questions_read on public.questions for select to anon, authenticated
  using ((status = 'ready' and exists (select 1 from public.lessons l where l.id = lesson_id and l.published)) or public.is_active());
drop policy if exists questions_write on public.questions;
create policy questions_write on public.questions for all to authenticated using (public.can_edit_lesson(lesson_id)) with check (public.can_edit_lesson(lesson_id));

drop policy if exists vocab_read on public.vocab_items;
create policy vocab_read on public.vocab_items for select to anon, authenticated
  using (exists (select 1 from public.lessons l where l.id = lesson_id and l.published) or public.is_active());
drop policy if exists vocab_write on public.vocab_items;
create policy vocab_write on public.vocab_items for all to authenticated using (public.can_edit_lesson(lesson_id)) with check (public.can_edit_lesson(lesson_id));

-- Trò chơi: giáo viên tạo được trò chơi cho bài bất kỳ, chỉ sửa trò chơi của mình
drop policy if exists games_read on public.games;
create policy games_read on public.games for select to anon, authenticated
  using ((published and exists (select 1 from public.lessons l where l.id = lesson_id and l.published)) or public.is_active());
drop policy if exists games_write on public.games;
drop policy if exists games_insert on public.games;
drop policy if exists games_update on public.games;
drop policy if exists games_delete on public.games;
create policy games_insert on public.games for insert to authenticated with check (public.is_active() and (owner_id = auth.uid() or public.is_admin()));
create policy games_update on public.games for update to authenticated using (public.can_edit(owner_id)) with check (public.can_edit(owner_id));
create policy games_delete on public.games for delete to authenticated using (public.can_edit(owner_id));

-- Giáo án: như trò chơi
drop policy if exists plans_read on public.lesson_plans;
create policy plans_read on public.lesson_plans for select to anon, authenticated using (published or public.is_active());
drop policy if exists plans_write on public.lesson_plans;
drop policy if exists plans_insert on public.lesson_plans;
drop policy if exists plans_update on public.lesson_plans;
drop policy if exists plans_delete on public.lesson_plans;
create policy plans_insert on public.lesson_plans for insert to authenticated with check (public.is_active() and (owner_id = auth.uid() or public.is_admin()));
create policy plans_update on public.lesson_plans for update to authenticated using (public.can_edit(owner_id)) with check (public.can_edit(owner_id));
create policy plans_delete on public.lesson_plans for delete to authenticated using (public.can_edit(owner_id));

-- Kết quả trận: ai cũng lưu được khi chơi; mọi giáo viên xem; xóa: admin hoặc chủ trò chơi
drop policy if exists sessions_delete on public.game_sessions;
create policy sessions_delete on public.game_sessions for delete to authenticated
  using (public.is_admin() or (public.is_active() and exists (select 1 from public.games g where g.id = game_id and g.owner_id = auth.uid())));
drop policy if exists matches_delete on public.matches;
create policy matches_delete on public.matches for delete to authenticated using (public.is_admin());

-- Đề kiểm tra và lượt làm
drop policy if exists tests_read on public.tests;
create policy tests_read on public.tests for select to anon, authenticated using (is_open or public.is_active());
drop policy if exists tests_write on public.tests;
drop policy if exists tests_insert on public.tests;
drop policy if exists tests_update on public.tests;
drop policy if exists tests_delete on public.tests;
create policy tests_insert on public.tests for insert to authenticated with check (public.is_active() and (owner_id = auth.uid() or public.is_admin()));
create policy tests_update on public.tests for update to authenticated using (public.can_edit(owner_id)) with check (public.can_edit(owner_id));
create policy tests_delete on public.tests for delete to authenticated using (public.can_edit(owner_id));

drop policy if exists attempts_teacher on public.test_attempts;
drop policy if exists attempts_read on public.test_attempts;
drop policy if exists attempts_delete on public.test_attempts;
create policy attempts_read on public.test_attempts for select to authenticated using (public.is_active());
create policy attempts_delete on public.test_attempts for delete to authenticated
  using (public.is_admin() or (public.is_active() and exists (select 1 from public.tests t where t.id = test_id and t.owner_id = auth.uid())));
revoke insert, update on public.test_attempts from authenticated;

-- Kho ảnh/âm thanh: giáo viên đang hoạt động tải lên; sửa/xóa file của mình (admin: tất cả)
drop policy if exists media_insert on storage.objects;
create policy media_insert on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_active());
drop policy if exists media_update on storage.objects;
create policy media_update on storage.objects for update to authenticated using (bucket_id = 'media' and (public.is_admin() or (owner = auth.uid() and public.is_active())));
drop policy if exists media_delete on storage.objects;
create policy media_delete on storage.objects for delete to authenticated using (bucket_id = 'media' and (public.is_admin() or (owner = auth.uid() and public.is_active())));

select (select count(*) from public.profiles) profiles,
       (select count(*) from public.profiles where role = 'admin') admins,
       (select count(*) from public.lessons where owner_id is null) lessons_no_owner;
