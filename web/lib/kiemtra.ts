// Bài kiểm tra: kiểu dữ liệu, chấm câu và gọi Supabase
import { sb, must } from './supabase';

export type TestKind = 'write' | 'choose' | 'order';
export type TestItem = {
  cue: string;          // đề của câu (ví dụ "Grandma / young ✗")
  image?: string;       // link ảnh minh họa (không bắt buộc)
  answers: string[];    // write: các đáp án chấp nhận; choose: [đáp án đúng]; order: [câu đúng]
  options?: string[];   // choose: 2–4 lựa chọn
  words?: string[];     // order: các thẻ từ (thứ tự xáo trộn)
};
/** pick: số câu học sinh phải làm trong phần (lấy ngẫu nhiên); bỏ trống hoặc 0 = làm hết */
export type TestSection = { kind: TestKind; name: string; title: string; guide: string; example: string; items: TestItem[]; pick?: number };
/** Chế độ: luyện = sai làm lại đến khi đúng, có đáp án ngay; thi = mỗi câu trả lời một lần, chấm khi nộp */
export type TestMode = 'luyen' | 'thi';
/** classes: các lớp được làm bài (lấy từ lớp ở Ca dạy); có danh sách thì học sinh chọn lớp, không tự gõ */
export type TestSettings = { minutes?: number; mode?: TestMode; shuffle?: boolean; shuffle_options?: boolean; review?: boolean; classes?: string[] };
export type Test = {
  id: string; title: string; subtitle: string; intro: string; cover_url: string | null;
  sections: TestSection[]; is_open: boolean; show_board: boolean; settings?: TestSettings | null; grade_id?: string | null; unit?: number | null; created_at: string; updated_at: string; owner_id?: string | null;
};
/** Một dòng trong bảng trả lời được lưu cùng lượt làm (chụp lại đề lúc làm, để sửa đề sau không lệch kết quả) */
export type AnswerRow = { k: string; cue: string; expect: string; value: string; first: boolean | null; ok: boolean; miss?: string };
export type Attempt = {
  id: string; test_id: string; name: string; classroom: string; started_at: string; finished_at: string | null;
  updated_at: string; score: number | null; max_score: number | null; answers: AnswerRow[];
};
export type BoardRow = { name: string; classroom: string; score: number | null; max_score: number | null; seconds: number; finished_at: string; mine: boolean };

export const KIND_LABEL: Record<TestKind, string> = { write: 'Viết câu', choose: 'Chọn đáp án', order: 'Sắp xếp từ' };

/** Chuẩn hóa câu viết để so đáp án: không phân biệt hoa/thường, dấu câu, isn't = is not, he's = he is */
export function norm(s: string) {
  return (s || '').normalize('NFC').toLowerCase().replace(/[’‘`]/g, "'")
    .replace(/\b(is|are|was|were|do|does|did|has|have|can|could|should|would|must)n't\b/g, '$1 not')
    .replace(/\bcan't\b/g, 'can not').replace(/\bcannot\b/g, 'can not').replace(/\bwon't\b/g, 'will not')
    .replace(/\b(he|she|it|that|what|who|where|there)'s\b/g, '$1 is').replace(/\b(i)'m\b/g, '$1 am')
    .replace(/\b(you|we|they)'re\b/g, '$1 are')
    .replace(/[.,?!;:"]/g, '').replace(/\s+/g, ' ').trim();
}
/** Ghép các thẻ từ thành câu: bỏ khoảng trắng trước dấu câu */
export const joinWords = (w: string[]) => w.join(' ').replace(/\s+([?.!,])/g, '$1').trim();
const tidy = (s: string) => (s || '').normalize('NFC').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').replace(/\s+([?.!,])/g, '$1').trim();

export function isRight(kind: TestKind, item: TestItem, value: string) {
  if (!value.trim()) return false;
  if (kind === 'order') return item.answers.some(a => tidy(a) === tidy(value));
  return item.answers.some(a => norm(a) === norm(value));
}
export const keyOf = (s: number, i: number) => `${s}-${i}`;
export const countItems = (t: Pick<Test, 'sections'>) => t.sections.reduce((n, s) => n + s.items.length, 0);

export const MAX_MINUTES = 180;
/** Cài đặt làm bài, đã chuẩn hóa (đề cũ chưa có cài đặt = luyện tập, không giới hạn giờ) */
export function settingsOf(t: Pick<Test, 'settings'>) {
  const s = t.settings || {};
  const m = Math.round(Number(s.minutes) || 0);
  return {
    minutes: Math.max(0, Math.min(MAX_MINUTES, m)), mode: (s.mode === 'thi' ? 'thi' : 'luyen') as TestMode,
    shuffle: !!s.shuffle, shuffle_options: !!s.shuffle_options, review: !!s.review, classes: classesOf(s.classes),
  };
}
/** Danh sách lớp làm bài đã làm sạch: bỏ trống, bỏ trùng (không phân biệt hoa/thường), tối đa 40 ký tự, tối đa 200 lớp */
export function classesOf(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>(), out: string[] = [];
  for (const x of v) {
    const n = typeof x === 'string' ? x.trim().slice(0, 40) : '';
    if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); out.push(n); }
  }
  return out.slice(0, 200);
}
/** Số câu học sinh làm trong một phần */
export const pickOf = (s: Pick<TestSection, 'pick' | 'items'>) => (s.pick && s.pick > 0 && s.pick < s.items.length ? Math.floor(s.pick) : s.items.length);
/** Tổng số câu mỗi học sinh làm (sau khi rút ngẫu nhiên) */
export const countAsked = (t: Pick<Test, 'sections'>) => t.sections.reduce((n, s) => n + pickOf(s), 0);
export function shuffled<T>(a: T[]) {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}
/** Đề riêng của một lượt làm: order[phần] = vị trí các câu được rút (theo đề gốc); opts[khóa câu] = thứ tự phương án */
export type Plan = { order: number[][]; opts: Record<string, number[]> };
export function makePlan(t: Pick<Test, 'sections' | 'settings'>): Plan {
  const st = settingsOf(t);
  const opts: Plan['opts'] = {};
  const order = t.sections.map((s, si) => {
    const all = s.items.map((_, i) => i), n = pickOf(s);
    let idx = n < all.length ? shuffled(all).slice(0, n) : all;
    idx = st.shuffle ? shuffled(idx) : [...idx].sort((a, b) => a - b);
    if (st.shuffle_options && s.kind === 'choose') idx.forEach(i => {
      const n = (s.items[i].options || []).filter(Boolean).length;
      opts[keyOf(si, i)] = shuffled(Array.from({ length: n }, (_, j) => j));
    });
    return idx;
  });
  return { order, opts };
}
/** Đề đầy đủ theo thứ tự gốc (lượt làm cũ chưa có đề riêng) */
export const fullPlan = (t: Pick<Test, 'sections'>): Plan => ({ order: t.sections.map(s => s.items.map((_, i) => i)), opts: {} });
/** Giữ đề riêng hợp lệ khi thầy cô sửa đề trong lúc học sinh đang làm */
export function fixPlan(t: Pick<Test, 'sections'>, p?: Plan | null): Plan {
  if (!p || !Array.isArray(p.order) || p.order.length !== t.sections.length) return fullPlan(t);
  const order = t.sections.map((s, si) => (p.order[si] || []).filter(i => Number.isInteger(i) && i >= 0 && i < s.items.length));
  if (order.some((o, si) => !o.length && t.sections[si].items.length)) return fullPlan(t);
  return { order, opts: p.opts || {} };
}
/** Đồng hồ đếm ngược mm:ss */
export const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export function duration(sec: number | null | undefined) {
  if (sec == null || !isFinite(sec)) return '—';
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)} phút ${String(s % 60).padStart(2, '0')} giây`;
}
/** Xáo các thẻ từ, cố gắng không trùng thứ tự đúng */
export function scramble(words: string[]) {
  if (words.length < 2) return [...words];
  for (let t = 0; t < 8; t++) {
    const a = [...words];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    if (a.join('\u0001') !== words.join('\u0001')) return a;
  }
  return [...words].reverse();
}
/** Tách câu đúng thành thẻ từ: dấu câu cuối câu thành thẻ riêng */
export function splitSentence(s: string) {
  return s.trim().replace(/\s*([?.!])$/, ' $1').split(/\s+/).filter(Boolean);
}

export const newTestId = () => 'kt-' + Math.random().toString(36).slice(2, 9);
export const blankSection = (kind: TestKind): TestSection => ({
  kind, name: KIND_LABEL[kind], title: kind === 'write' ? 'Write the sentences.' : kind === 'choose' ? 'Choose the correct answer.' : 'Put the words in order.',
  guide: '', example: '', items: [blankItem(kind)],
});
export function blankItem(kind: TestKind, prev?: TestItem): TestItem {
  if (kind === 'choose') return { cue: '', answers: [''], options: prev?.options ? [...prev.options] : ['', '', '', ''] };
  if (kind === 'order') return { cue: '', answers: [''], words: [] };
  return { cue: '', answers: [''] };
}

// --- Học sinh (qua hàm RPC, không đọc trực tiếp bảng lượt làm) ---
export async function startAttempt(test: string, name: string, classroom: string) {
  return await must(sb.rpc('test_start', { p_test: test, p_name: name, p_class: classroom })) as string;
}
export async function saveAttempt(token: string, answers: AnswerRow[], score: number, max: number, done: boolean) {
  await must(sb.rpc('test_save', { p_token: token, p_answers: answers, p_score: score, p_max: max, p_done: done }));
}
export async function loadBoard(test: string, token: string | null) {
  return (await must(sb.rpc('test_board', { p_test: test, p_token: token }))) as BoardRow[];
}
