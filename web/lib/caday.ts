// Ca dạy: lớp tôi dạy (day_lop) và ca đã dạy mỗi ngày (ca_day), xem supabase/019_ca_day.sql
export type Loai = 'chinh' | 'them' | 'bo_tro';
export type Buoi = '' | 'sang' | 'chieu' | 'toi';
export type DayLop = {
  id: number; owner_id: string; loai: Loai; name: string; danh_muc_id: number | null; don_gia: number; buoi: Buoi;
  note: string; sort_order: number; active: boolean; created_at: string;
};
export type CaDay = {
  id: number; owner_id: string; lop_id: number | null; ngay: string; loai: Loai; ten_lop: string; so_ca: number;
  buoi: Buoi; don_gia: number; note: string; hinh_thuc?: HinhThuc; created_at: string; updated_at: string;
};

/* ----- Thời khóa biểu theo kỳ (supabase/020_tkb.sql) ----- */
/** lich = dạy theo thời khóa biểu; còn lại là ca bổ sung ở trung tâm */
export type HinhThuc = 'lich' | 'tang_cuong' | 'day_thay' | 'doi_lich';
export const HT: { key: HinhThuc; label: string; short: string }[] = [
  { key: 'lich', label: 'Theo lịch', short: 'TKB' },
  { key: 'tang_cuong', label: 'Tăng cường', short: 'TC' },
  { key: 'day_thay', label: 'Dạy thay', short: 'DT' },
  { key: 'doi_lich', label: 'Đổi lịch', short: 'ĐL' },
];
export const EXTRA = HT.filter(h => h.key !== 'lich');
export const htOf = (e: { hinh_thuc?: HinhThuc | null }): HinhThuc => e.hinh_thuc || 'lich';
export const htLabel = (h: HinhThuc) => HT.find(x => x.key === h)!.label;
export type TkbKy = { id: number; owner_id: string; ten: string; tu_ngay: string; den_ngay: string; created_at: string };
export type TkbLich = { id: number; owner_id: string; ky_id: number; lop_id: number; thu: number; buoi: Buoi; so_ca: number };
/** 1 = Thứ 2 … 7 = Chủ nhật */
export const thuOf = (s: string) => ((parseDay(s).getDay() + 6) % 7) + 1;
export const THU_TKB = ['', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
export const THU_TKB_NGAN = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
/** Kỳ áp dụng cho ngày s (kỳ bắt đầu muộn nhất nếu chồng nhau) */
export const kyOf = (s: string, kys: TkbKy[]) =>
  kys.filter(k => k.tu_ngay <= s && s <= k.den_ngay).sort((a, b) => b.tu_ngay.localeCompare(a.tu_ngay))[0] || null;

/** Thứ tự các sheet (báo cáo, bảng chấm công, TKB xếp theo thứ tự này) — dạy bổ trợ: supabase/021_day_bo_tro.sql */
export const LOAIS: Loai[] = ['chinh', 'them', 'bo_tro'];
export const loaiOrder = (l: Loai) => LOAIS.indexOf(l);
export const LOAI_LABEL: Record<Loai, string> = { chinh: 'Ca dạy chính', them: 'Ca dạy thêm', bo_tro: 'Dạy bổ trợ' };
export const LOAI_SUB: Record<Loai, string> = { chinh: 'tại trung tâm', them: 'ngoài trung tâm', bo_tro: 'phụ đạo, ôn tập' };
/** Nhãn ngắn trong bảng báo cáo */
export const LOAI_SHORT: Record<Loai, string> = { chinh: 'Chính', them: 'Thêm', bo_tro: 'Bổ trợ' };
export const LOAI_ICON: Record<Loai, string> = { chinh: 'school', them: 'teacher', bo_tro: 'bookpen' };
export const BUOI: { key: Buoi; label: string }[] = [{ key: 'sang', label: 'Sáng' }, { key: 'chieu', label: 'Chiều' }, { key: 'toi', label: 'Tối' }];
export const buoiLabel = (b: Buoi) => BUOI.find(x => x.key === b)?.label || '';
export const THU = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
export const THU_NGAN = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

const pad = (n: number) => String(n).padStart(2, '0');
/** Ngày theo giờ máy (yyyy-mm-dd), không lệch múi giờ */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDay = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = parseDay(s); d.setDate(d.getDate() + n); return isoDay(d); };
export const today = () => isoDay(new Date());
/** 'yyyy-mm' */
export const monthOf = (s: string) => s.slice(0, 7);
export const addMonths = (ym: string, n: number) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
export const monthRange = (ym: string) => { const [y, m] = ym.split('-').map(Number); return { from: `${ym}-01`, to: isoDay(new Date(y, m, 0)) }; };
export const monthLabel = (ym: string) => { const [y, m] = ym.split('-').map(Number); return `Tháng ${m}/${y}`; };
export const dayLabel = (s: string) => { const d = parseDay(s); return `${THU[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
export const shortDay = (s: string) => { const d = parseDay(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };

const VND = new Intl.NumberFormat('vi-VN');
export const money = (n: number) => VND.format(Math.round(n || 0)) + ' đ';
export const num = (n: number) => VND.format(n || 0);
/** "150.000" / "150k" / "0,15tr" → 150000 */
export function parseMoney(s: string) {
  const t = (s || '').trim().toLowerCase().replace(/\s|đ|vnd/g, '');
  if (!t) return 0;
  const k = /k$/.test(t), tr = /(tr|m)$/.test(t);
  const base = t.replace(/(k|tr|m)$/, '');
  const n = k || tr ? Number(base.replace(',', '.')) : Number(base.replace(/[.,]/g, ''));
  if (!isFinite(n)) return 0;
  return Math.max(0, Math.min(100000000, Math.round(n * (k ? 1000 : tr ? 1000000 : 1))));
}
