// Địa chỉ Supabase và Publishable key dùng khi Vercel chưa đặt biến môi trường.
// Publishable key là khóa CÔNG KHAI (trình duyệt nào mở trang cũng thấy); dữ liệu được bảo vệ bằng RLS trên Supabase.
// Nếu Vercel có NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY thì các biến đó được ưu tiên.
export const DEFAULT_SUPABASE_URL = 'https://ulnqkmidonarmhcbgjnf.supabase.co';
export const DEFAULT_SUPABASE_KEY = 'sb_publishable_QhGGZHwMmKoAS7vcsEkaKw_iDnJ2KVD';
