-- 013 · Admin tạo tài khoản giáo viên trực tiếp (không cần giáo viên tự đăng ký, không dùng khóa bí mật)
-- Chạy SAU 012_phan_quyen.sql. Chạy lại nhiều lần vẫn an toàn.
create extension if not exists pgcrypto with schema extensions;

create or replace function public.admin_create_user(p_email text, p_password text, p_full_name text default '', p_role text default 'teacher')
returns uuid
language plpgsql security definer
set search_path = public, auth, extensions
as $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := left(btrim(coalesce(p_full_name, '')), 80);
begin
  if not public.is_admin() then
    raise exception 'Chỉ admin mới tạo được tài khoản' using errcode = '42501';
  end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Email không hợp lệ';
  end if;
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'Mật khẩu cần ít nhất 8 ký tự';
  end if;
  if p_role not in ('teacher', 'admin') then
    raise exception 'Vai trò không hợp lệ';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'Email này đã có tài khoản';
  end if;
  if v_name = '' then v_name := split_part(v_email, '@', 1); end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
          extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('full_name', v_name), now(), now(),
          '', '', '', '');

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
          jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
          'email', now(), now(), now());

  -- trigger on_auth_user_created (012) đã tạo hồ sơ "chờ duyệt"; admin tạo thì kích hoạt luôn
  insert into public.profiles (id, email, full_name) values (v_id, v_email, v_name) on conflict (id) do nothing;
  update public.profiles
     set full_name = v_name, role = p_role, status = 'active', approved_at = now(), approved_by = auth.uid()
   where id = v_id;
  return v_id;
end $$;

revoke all on function public.admin_create_user(text, text, text, text) from public, anon;
grant execute on function public.admin_create_user(text, text, text, text) to authenticated;
