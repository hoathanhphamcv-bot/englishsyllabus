-- 016 · Kiểm tra: cài đặt thời gian, số câu, chế độ thi
-- tests.settings = { "minutes": 15, "mode": "luyen"|"thi", "shuffle": bool, "shuffle_options": bool, "review": bool }
-- Số câu học sinh làm mỗi phần nằm trong sections[i].pick (không cần cột riêng).
alter table public.tests add column if not exists settings jsonb not null default '{}';

-- Lưu bài: bài có giới hạn giờ mà đã quá giờ (cộng 2 phút trễ mạng) thì khóa bài, không nhận câu trả lời mới
-- (học sinh không làm tiếp được bằng cách sửa trình duyệt).
create or replace function public.test_save(p_token uuid, p_answers jsonb, p_score int, p_max int, p_done boolean) returns void
language plpgsql security definer set search_path = public as $$
declare lim int; st timestamptz;
begin
  if jsonb_typeof(p_answers) <> 'array' or pg_column_size(p_answers) > 200000 then raise exception 'Dữ liệu không hợp lệ.'; end if;
  select a.started_at, coalesce(case when jsonb_typeof(t.settings->'minutes') = 'number' then (t.settings->>'minutes')::numeric::int end, 0)
    into st, lim from test_attempts a join tests t on t.id = a.test_id where a.token = p_token;
  -- quá giờ (đã cộng 2 phút trễ mạng): chỉ khóa bài, giữ câu trả lời đã lưu trước đó
  if coalesce(lim, 0) > 0 and now() > st + make_interval(mins => lim) + interval '2 minutes' then
    update test_attempts set finished_at = st + make_interval(mins => lim) + interval '2 minutes'
      where token = p_token and finished_at is null;
    return;
  end if;
  update test_attempts set
    answers = p_answers,
    max_score = greatest(0, least(coalesce(p_max, 0), 500)),
    score = greatest(0, least(coalesce(p_score, 0), coalesce(p_max, 0), 500)),
    updated_at = now(),
    finished_at = case when p_done then now() else null end
  where token = p_token and finished_at is null;
end $$;
revoke all on function public.test_save(uuid, jsonb, int, int, boolean) from public;
grant execute on function public.test_save(uuid, jsonb, int, int, boolean) to anon, authenticated;

select count(*) tests, count(*) filter (where settings <> '{}') with_settings from public.tests;
