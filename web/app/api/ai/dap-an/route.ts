import { DEFAULT_SUPABASE_KEY, DEFAULT_SUPABASE_URL } from '@/lib/public-config';
import { createClient } from '@supabase/supabase-js';

/** AI chọn đáp án cho các câu A–D nhập từ file Word (file giáo viên thường không ghi đáp án). */
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

type In = { id: number; prompt: string; passage?: string | null; options: string[] };

export async function POST(req: Request) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return Response.json({ error: 'Chưa bật AI: thêm ANTHROPIC_API_KEY trong Vercel → Settings → Environment Variables.' }, { status: 503 });

  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY;
  if (!token || !url || !anon) return Response.json({ error: 'Cần đăng nhập giáo viên.' }, { status: 401 });
  const { data: who, error: authErr } = await createClient(url, anon).auth.getUser(token);
  if (authErr || !who?.user) return Response.json({ error: 'Phiên đăng nhập đã hết, hãy đăng nhập lại.' }, { status: 401 });
  // chỉ tài khoản giáo viên đã được duyệt mới dùng AI (bỏ qua nếu CSDL chưa có phân quyền)
  const active = await createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } }).rpc('is_active');
  if (!active.error && active.data === false) return Response.json({ error: 'Tài khoản chưa được admin duyệt.' }, { status: 403 });

  let body: { questions?: In[] };
  try { body = await req.json(); } catch { return Response.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, { status: 400 }); }
  const qs = (body.questions || []).slice(0, 80).filter(q => Array.isArray(q.options) && q.options.length === 4);
  if (!qs.length) return Response.json({ answers: [] });

  const list = qs.map(q => `#${q.id}\n${q.passage ? `Đoạn văn: ${String(q.passage).slice(0, 1200)}\n` : ''}${q.prompt ? `Câu: ${String(q.prompt).slice(0, 400)}\n` : ''}A. ${q.options[0]}\nB. ${q.options[1]}\nC. ${q.options[2]}\nD. ${q.options[3]}`).join('\n\n');
  const system = `Bạn là giáo viên tiếng Anh THCS Việt Nam. Giải các câu trắc nghiệm A–D: mỗi câu đúng 1 đáp án.
Với câu đọc hiểu, chỗ trống cần điền được đánh số (n) ______ trùng với số câu trong đoạn văn.
explanation bằng tiếng Việt, 1 câu ngắn.
Chỉ trả về JSON: {"answers":[{"id":1,"answer":"B","explanation":"..."}]}`;

  const base = process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com';
  const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5';
  let text = '';
  try {
    const r = await fetch(`${base}/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 6000, system, messages: [{ role: 'user', content: list }] }),
    });
    const j = await r.json();
    if (!r.ok) return Response.json({ error: 'AI báo lỗi: ' + (j?.error?.message || r.status) }, { status: 502 });
    text = (j.content || []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join('');
  } catch (e) {
    return Response.json({ error: 'Không gọi được AI: ' + String((e as Error).message || e) }, { status: 502 });
  }
  const m = text.match(/\{[\s\S]*\}/);
  let raw: { id: number; answer: string; explanation?: string }[] = [];
  try { raw = m ? JSON.parse(m[0]).answers || [] : []; } catch { raw = []; }
  const ids = new Set(qs.map(q => q.id));
  const answers = raw.map(a => ({ id: Number(a.id), answer: 'ABCD'.indexOf(String(a.answer || '').trim().toUpperCase().charAt(0)), explanation: String(a.explanation || '').slice(0, 300) }))
    .filter(a => ids.has(a.id) && a.answer >= 0);
  return Response.json({ answers });
}
