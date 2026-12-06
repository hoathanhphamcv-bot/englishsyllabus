/** Bỏ dấu tiếng Việt, viết thường — dùng cho tìm kiếm */
export const fold = (s: string) =>
  (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export function shuffle<T>(a: T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

export const newLessonId = () => 'bai-' + Math.random().toString(36).slice(2, 10);

const fmt = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const fmtDate = (s: string) => fmt.format(new Date(s));

/** Đọc bảng dán từ Excel/Google Sheets (tab) hoặc CSV (dấu phẩy, có ngoặc kép) */
export function parseTable(text: string): string[][] {
  const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim());
  if (!lines.length) return [];
  const tab = lines.some(l => l.includes('\t'));
  return lines.map(line => {
    if (tab) return line.split('\t').map(c => c.trim());
    const out: string[] = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { out.push(cur.trim()); cur = ''; } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  });
}

export const LETTERS = 'ABCD';
export const letterToIndex = (s: string) => { const i = LETTERS.indexOf((s || '').trim().toUpperCase().charAt(0)); return i >= 0 ? i : null; };

/** Bộ sinh số ngẫu nhiên có hạt giống (để đề in giữ nguyên khi đổi tùy chọn khác) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffleWith<T>(a: T[], r: () => number): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
/** Bỏ số câu trong phiếu gốc ở chỗ trống: "(29) ______" → "______" */
export const plainBlank = (s: string) => (s || '').replace(/\(\d+\)\s*_{2,}/g, '______');
