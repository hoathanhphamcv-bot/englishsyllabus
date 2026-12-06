-- 014 · Tạo (hoặc đặt lại mật khẩu) tài khoản quản trị đăng nhập bằng tên "admin"
-- Trên trang đăng nhập gõ: admin  (hệ thống tự hiểu là admin@syllabus.local)
-- TRƯỚC KHI CHẠY: thay MAT_KHAU_ADMIN ở dòng dưới bằng mật khẩu thầy muốn. Chạy lại để đổi mật khẩu.
do $$
declare
  v_pass  text := 'MAT_KHAU_ADMIN';
  v_email text := 'admin@syllabus.local';
  v_id    uuid;
begin
  if v_pass = 'MAT_KHAU_ADMIN' or length(v_pass) < 4 then
    raise exception 'Hãy thay MAT_KHAU_ADMIN bằng mật khẩu thật trước khi chạy';
  end if;
  select id into v_id from auth.users where email = v_email;
  if v_id is null then
    v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
            extensions.crypt(v_pass, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Admin"}'::jsonb, now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
            'email', now(), now(), now());
  else
    update auth.users set encrypted_password = extensions.crypt(v_pass, extensions.gen_salt('bf')), updated_at = now() where id = v_id;
  end if;
  insert into public.profiles (id, email, full_name, role, status, approved_at)
  values (v_id, v_email, 'Admin', 'admin', 'active', now())
  on conflict (id) do update set role = 'admin', status = 'active';
end $$;
