// Lớp học: học sinh theo lớp (lớp ở Ca dạy) và điểm các bài kiểm tra — xem supabase/023_lop_hoc_diem.sql
import { fold } from './util';
import type { Grid } from './tkb-import';
import type { DayLop } from './caday';

export type HocSinh = { id: number; owner_id: string; lop_id: number; name: string; ma: string; note: string; sort_order: number; active: boolean; created_at: string };
export type BaiDiem = { id: number; owner_id: string; lop_id: number; ngay: string; ten: string; thang_diem: number; note: string; test_id: string | null; created_at: string };
export type Diem = { id: number; owner_id: string; bai_id: number; hs_id: number; diem: number | null; note: string; updated_at: string };

/** Báo cáo: một dòng = một học sinh; cells = điểm theo bài; scores10 = các điểm đã quy về thang 10 */
export type RepRow = { hs: HocSinh; lop: DayLop; cells: Map<number, Diem>; scores10: number[]; avg: number | null };
export type RepData = { bais: BaiDiem[]; rows: RepRow[]; lopOf: Map<number, DayLop> };

export const LH_MISSING = 'Chưa có bảng Lớp học trên Supabase — cần chạy file supabase/023_lop_hoc_diem.sql.';
export const isMissing = (m: string) => /hoc_sinh|bai_diem|\bdiem\b|schema cache|does not exist/i.test(m);

/** Khóa so tên: bỏ dấu, bỏ khoảng trắng thừa, không phân biệt hoa/thường */
export const nameKey = (s: string) => fold(s).replace(/\s+/g, ' ').trim();

/** "8,5" / "8.5" / "8" → 8.5; trống → null; không phải số → NaN */
export function parseScore(s: string): number | null {
  const t = (s || '').trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
export const fmtScore = (n: number | null | undefined) => (n == null || !isFinite(n) ? '' : String(Math.round(n * 100) / 100).replace('.', ','));
/** Quy về thang 10 */
export const to10 = (d: number, thang: number) => (thang > 0 ? (d / thang) * 10 : d);
export const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
export const f1 = (n: number | null) => (n == null ? '—' : (Math.round(n * 10) / 10).toFixed(1).replace('.', ','));

/** Xếp loại theo điểm trung bình thang 10 */
export const BANDS = [
  { key: 'gioi', label: 'Giỏi', sub: '8 – 10', min: 8 },
  { key: 'kha', label: 'Khá', sub: '6,5 – dưới 8', min: 6.5 },
  { key: 'tb', label: 'Trung bình', sub: '5 – dưới 6,5', min: 5 },
  { key: 'yeu', label: 'Yếu', sub: 'dưới 5', min: -1 },
] as const;
export const bandOf = (n: number | null) => (n == null ? null : BANDS.find(b => n >= b.min)!);

const isNum = (s: string) => /^\s*\d+([.,]\d+)?\s*$/.test(s || '');
const cell = (r: string[] | undefined, i: number) => ((r || [])[i] ?? '').toString().trim();

/** Tìm dòng tiêu đề và cột họ tên (gộp "Họ và tên đệm" + "Tên" nếu tách 2 cột), cột mã HS */
function nameCols(grid: Grid) {
  for (let h = 0; h < Math.min(grid.length, 10); h++) {
    const head = (grid[h] || []).map(c => fold(String(c || '')).trim());
    const full = head.findIndex(c => /^(ho (va )?ten|ho ten|ten hoc sinh|hoc sinh|full ?name|name|student)/.test(c));
    const ho = head.findIndex(c => /^ho( va ten dem| ten dem| va dem| dem| lot| va ten lot)?$/.test(c));
    const ten = head.findIndex((c, i) => i !== ho && /^ten$/.test(c));
    const ma = head.findIndex(c => /^(ma( hs| hoc sinh)?|id|code)$/.test(c));
    if (ho >= 0 && ten >= 0) return { start: h + 1, cols: [ho, ten], ma };
    if (full >= 0) return { start: h + 1, cols: [full], ma };
  }
  // không có tiêu đề: cột đầu tiên có chữ (bỏ cột số thứ tự)
  const width = Math.max(0, ...grid.map(r => (r || []).length));
  for (let k = 0; k < width; k++) {
    const vals = grid.map(r => cell(r, k)).filter(Boolean);
    if (vals.length && vals.filter(v => !isNum(v)).length >= vals.length * 0.6) return { start: 0, cols: [k], ma: -1 };
  }
  return null;
}

/** Danh sách học sinh từ file Excel / nội dung dán: mỗi dòng một em */
export function parseRoster(grid: Grid): { name: string; ma: string }[] {
  const nc = nameCols(grid); if (!nc) return [];
  const out: { name: string; ma: string }[] = [];
  for (const r of grid.slice(nc.start)) {
    const name = nc.cols.map(k => cell(r, k)).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (!name || isNum(name) || /^(tong|cong|si so)/.test(fold(name))) continue;
    out.push({ name: name.slice(0, 80), ma: nc.ma >= 0 ? cell(r, nc.ma).slice(0, 30) : '' });
  }
  return out;
}

/** Bảng điểm từ file / nội dung dán: cột họ tên + cột điểm (cột có tiêu đề "điểm", không thì cột số cuối cùng) */
export function parseScores(grid: Grid): { rows: { name: string; diem: number | null; raw: string }[]; scoreCol: string } {
  const nc = nameCols(grid); if (!nc) return { rows: [], scoreCol: '' };
  const head = nc.start > 0 ? (grid[nc.start - 1] || []).map(c => fold(String(c || '')).trim()) : [];
  let sc = head.findIndex(c => /^(diem|score|mark|ket qua)/.test(c));
  if (sc < 0) {
    const width = Math.max(0, ...grid.map(r => (r || []).length));
    for (let k = width - 1; k >= 0; k--) {
      if (nc.cols.includes(k) || k === nc.ma) continue;
      const vals = grid.slice(nc.start).map(r => cell(r, k)).filter(Boolean);
      if (vals.length && vals.filter(isNum).length >= vals.length * 0.6) { sc = k; break; }
    }
  }
  if (sc < 0) return { rows: [], scoreCol: '' };
  const rows = grid.slice(nc.start).map(r => {
    const name = nc.cols.map(k => cell(r, k)).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    const raw = cell(r, sc);
    return { name, diem: parseScore(raw), raw };
  }).filter(x => x.name && !isNum(x.name));
  return { rows, scoreCol: nc.start > 0 ? String((grid[nc.start - 1] || [])[sc] || '') : `cột ${sc + 1}` };
}

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const shortDay = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
/** Khoảng thời gian nhanh cho báo cáo */
export function rangeOf(k: 'thang' | 'thang-truoc' | '7' | '30' | 'tuan'): { from: string; to: string } {
  const t = new Date(); const y = t.getFullYear(), m = t.getMonth();
  if (k === 'thang') return { from: isoDay(new Date(y, m, 1)), to: isoDay(new Date(y, m + 1, 0)) };
  if (k === 'thang-truoc') return { from: isoDay(new Date(y, m - 1, 1)), to: isoDay(new Date(y, m, 0)) };
  if (k === 'tuan') { const d = (t.getDay() + 6) % 7; return { from: isoDay(new Date(y, m, t.getDate() - d)), to: isoDay(new Date(y, m, t.getDate() - d + 6)) }; }
  const n = k === '7' ? 6 : 29;
  return { from: isoDay(new Date(y, m, t.getDate() - n)), to: isoDay(t) };
}
