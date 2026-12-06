/* Cấu hình Supabase. Điền Project URL và Publishable key (lấy trong Supabase: Project Settings → API Keys).
   Publishable key được phép công khai; dữ liệu được bảo vệ bằng Row Level Security trong supabase/schema.sql.
   Để trống thì app vẫn chạy bằng dữ liệu có sẵn, nhưng không lưu kết quả trận đấu. */
window.APP_CONFIG={
  supabaseUrl:'https://ulnqkmidonarmhcbgjnf.supabase.co',
  supabaseKey:''
};
