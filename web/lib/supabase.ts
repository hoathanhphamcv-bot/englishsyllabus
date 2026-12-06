import { createClient } from '@supabase/supabase-js';
import { DEFAULT_SUPABASE_KEY, DEFAULT_SUPABASE_URL } from './public-config';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY;

/** true khi có đủ URL và Publishable key */
export const configured = Boolean(url && key);
export const sb = createClient(url || 'http://localhost:54321', key || 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true },
});

/** Chờ một truy vấn Supabase, ném lỗi tiếng Việt dễ đọc nếu thất bại */
export async function must<T>(q: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as T;
}
