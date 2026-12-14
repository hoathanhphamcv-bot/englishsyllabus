-- 022 · Kiểm tra: lớp làm bài lấy từ lớp ở Ca dạy.
-- tests.settings.classes = ["8A1", "8A2", …] (giáo viên chọn ở Soạn đề → Thông tin & cài đặt).
-- Đề có danh sách lớp thì học sinh chỉ được chọn một lớp trong danh sách (không tự gõ), để thống kê theo lớp không bị lệch.
-- Đề chưa chọn lớp: học sinh tự gõ lớp như trước. Chạy lại không sao.

create or replace function public.test_start(p_test text, p_name text, p_class text) returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid; cls jsonb; hit text;
begin
  select settings->'classes' into cls from tests where id = p_test and is_open;
  if not found then raise exception 'Bài kiểm tra đang đóng.'; end if;
  p_name := btrim(coalesce(p_name, '')); p_class := btrim(coalesce(p_class, ''));
  if p_name = '' or p_class = '' or char_length(p_name) > 60 or char_length(p_class) > 40 then raise exception 'Em điền tên và lớp nhé.'; end if;
  if jsonb_typeof(cls) = 'array' and jsonb_array_length(cls) > 0 then
    -- lấy đúng tên lớp như giáo viên đã đặt (không phân biệt hoa/thường)
    select x into hit from jsonb_array_elements_text(cls) x where lower(btrim(x)) = lower(p_class) limit 1;
    if hit is null then raise exception 'Em chọn lớp trong danh sách nhé.'; end if;
    p_class := btrim(hit);
  end if;
  insert into test_attempts(test_id, name, classroom) values (p_test, p_name, p_class) returning token into t;
  return t;
end $$;
revoke all on function public.test_start(text, text, text) from public;
grant execute on function public.test_start(text, text, text) to anon, authenticated;

select id, title, settings->'classes' as lop_lam_bai from public.tests order by created_at desc limit 20;
