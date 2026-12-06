import { DEFAULT_SUPABASE_KEY, DEFAULT_SUPABASE_URL } from '@/lib/public-config';
import { createClient } from '@supabase/supabase-js';

/** Gợi ý câu trắc nghiệm A–D bằng Claude. Khóa ANTHROPIC_API_KEY chỉ nằm trên máy chủ Vercel. */
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const CATS = ['vocab', 'ctx', 'form', 'gram', 'para', 'read', 'pron'];
type Q = { category: string; points: number; prompt: string; options: string[]; answer: number; explanation: string; passage?: string | null };

export async function GET() {
  return Response.json({ enabled: Boolean(process.env.ANTHROPIC_API_KEY) });
}

const words = (s: string) => (s || '').trim().split(/\s+/).filter(Boolean).length;

function clean(raw: unknown): Q | null {
  const q = raw as Partial<Q>;
  if (!q || typeof q.prompt !== 'string' || !Array.isArray(q.options) || q.options.length !== 4) return null;
  const options = q.options.map(o => String(o ?? '').trim());
  if (options.some(o => !o) || new Set(options.map(o => o.toLowerCase())).size !== 4) return null;
  const answer = Number(q.answer);
  if (!Number.isInteger(answer) || answer < 0 || answer > 3) return null;
  const passage = typeof q.passage === 'string' && q.passage.trim() ? q.passage.trim() : null;
  if (passage && words(passage) > 30) return null; // giáo viên muốn đoạn văn ngắn
  const points = [100, 200, 300].includes(Number(q.points)) ? Number(q.points) : 200;
  return {
    category: CATS.includes(String(q.category)) ? String(q.category) : 'vocab', points, prompt: q.prompt.trim().slice(0, 400),
    options: options.map(o => o.slice(0, 200)), answer, explanation: String(q.explanation || '').trim().slice(0, 400), passage,
  };
}

export async function POST(req: Request) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return Response.json({ error: 'Chưa bật AI: thêm ANTHROPIC_API_KEY trong Vercel → Settings → Environment Variables.' }, { status: 503 });

  // Chỉ giáo viên đã đăng nhập mới được dùng
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY;
  if (!token || !url || !anon) return Response.json({ error: 'Cần đăng nhập giáo viên.' }, { status: 401 });
  const { data: who, error: authErr } = await createClient(url, anon).auth.getUser(token);
  if (authErr || !who?.user) return Response.json({ error: 'Phiên đăng nhập đã hết, hãy đăng nhập lại.' }, { status: 401 });
  // chỉ tài khoản giáo viên đã được duyệt mới dùng AI (bỏ qua nếu CSDL chưa có phân quyền)
  const active = await createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } }).rpc('is_active');
  if (!active.error && active.data === false) return Response.json({ error: 'Tài khoản chưa được admin duyệt.' }, { status: 403 });

  let body: { lesson?: { title?: string; unit?: number; grade?: string }; vocab?: { word: string; meaning: string }[]; count?: number; levels?: number[]; cats?: string[]; note?: string; avoid?: string[] };
  try { body = await req.json(); } catch { return Response.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, { status: 400 }); }
  const count = Math.min(15, Math.max(1, Number(body.count) || 10));
  const levels = (body.levels || [1, 2, 3]).filter(l => [1, 2, 3].includes(l));
  const cats = (body.cats || []).filter(c => CATS.includes(c));
  const vocab = (body.vocab || []).slice(0, 60).map(v => `${v.word} = ${v.meaning}`).join('; ');
  const avoid = (body.avoid || []).slice(0, 40).map(s => `- ${String(s).slice(0, 120)}`).join('\n');

  const system = `Bạn là giáo viên tiếng Anh THCS Việt Nam (chương trình Global Success). Bạn soạn câu hỏi trắc nghiệm cho trò chơi trên lớp.
Quy tắc bắt buộc:
- CHỈ câu trắc nghiệm A–D: đúng 4 phương án, đúng 1 đáp án; không tự luận, không đúng/sai, không điền từ tự do.
- Bám sát nội dung bài và danh sách từ vựng được cho; câu ngắn, rõ, hợp lứa tuổi.
- Đoạn văn (nếu có) tối đa 25 từ, chứa đúng một chỗ trống "______".
- 3 mức: 100 = Nhận biết, 200 = Thông hiểu, 300 = Vận dụng.
- category là một trong: vocab (nghĩa từ), ctx (từ trong câu), form (từ loại), gram (ngữ pháp/giới từ), para (câu đồng nghĩa), read (đọc hiểu ngắn), pron (trọng âm/phát âm).
- explanation bằng tiếng Việt, 1 câu ngắn giải thích vì sao đúng.
- Phương án sai phải hợp lý (cùng loại từ/cùng dạng), không trùng nhau.
Chỉ trả về JSON đúng dạng: {"questions":[{"category":"gram","points":200,"prompt":"... ______ ...","options":["","","",""],"answer":0,"explanation":"...","passage":null}]}`;
  const user = `Bài: ${body.lesson?.grade || ''} Unit ${body.lesson?.unit || ''}: ${body.lesson?.title || ''}
Từ vựng: ${vocab || '(không có)'}
Số câu: ${count}. Mức: ${levels.map(l => l * 100).join(', ')} (chia đều).
${cats.length ? `Dạng câu: ${cats.join(', ')}.` : ''}
${body.note ? `Yêu cầu thêm của giáo viên: ${String(body.note).slice(0, 500)}` : ''}
${avoid ? `Không lặp lại các câu đã có:\n${avoid}` : ''}`;

  const base = process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com';
  const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5';
  let text = '';
  try {
    const r = await fetch(`${base}/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 4000, system, messages: [{ role: 'user', content: user }] }),
    });
    const j = await r.json();
    if (!r.ok) return Response.json({ error: 'AI báo lỗi: ' + (j?.error?.message || r.status) }, { status: 502 });
    text = (j.content || []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join('');
  } catch (e) {
    return Response.json({ error: 'Không gọi được AI: ' + String((e as Error).message || e) }, { status: 502 });
  }
  const m = text.match(/\{[\s\S]*\}/);
  let list: unknown[] = [];
  try { list = m ? (JSON.parse(m[0]).questions || []) : []; } catch { list = []; }
  const questions = list.map(clean).filter((q): q is Q => !!q).slice(0, count);
  if (!questions.length) return Response.json({ error: 'AI chưa tạo được câu hợp lệ, hãy thử lại.' }, { status: 502 });
  return Response.json({ questions });
}
