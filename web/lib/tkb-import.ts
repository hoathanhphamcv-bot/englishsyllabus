// Nhập / xuất thời khóa biểu dạng bảng: cột = Thứ 2 … Chủ nhật, mỗi dòng là một ca, ô ghi tên lớp.
// Đọc .xlsx bằng fflate (giải nén) + DOMParser, không cần thư viện Excel.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { fold } from './util';
import type { Buoi } from './caday';

export type Grid = string[][];
export type ParsedSlot = { name: string; thu: number; buoi: Buoi; so_ca: number };
export type ParseResult = { slots: ParsedSlot[]; days: number[]; warnings: string[] };

const norm = (s: string) => fold(s).replace(/\s+/g, ' ').trim();

/* ---------------- đọc file ---------------- */
const colIndex = (ref: string) => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
const rowIndex = (ref: string) => Number(ref.replace(/^[A-Z]+/, '')) - 1;
const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml');
const byTag = (d: Document | Element, tag: string) => [...d.getElementsByTagName(tag)];

/** Mọi trang tính của file .xlsx, theo thứ tự trong file; ô gộp lấy giá trị ô đầu */
export function readXlsx(buf: ArrayBuffer): { name: string; grid: Grid }[] {
  const files = unzipSync(new Uint8Array(buf));
  const get = (p: string) => (files[p] ? strFromU8(files[p]) : '');
  if (!get('xl/workbook.xml')) throw new Error('Không đọc được file Excel (.xlsx).');
  const shared = byTag(xml(get('xl/sharedStrings.xml') || '<sst/>'), 'si').map(si => byTag(si, 't').map(t => t.textContent || '').join(''));
  const rels = new Map(byTag(xml(get('xl/_rels/workbook.xml.rels')), 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target') || '']));
  return byTag(xml(get('xl/workbook.xml')), 'sheet').map(sh => {
    const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    let target = rels.get(rid) || '';
    target = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
    const doc = xml(get(target) || '<worksheet/>');
    const grid: Grid = [];
    byTag(doc, 'c').forEach(c => {
      const ref = c.getAttribute('r') || ''; if (!ref) return;
      const t = c.getAttribute('t');
      const v = byTag(c, 'v')[0]?.textContent ?? '';
      const val = t === 's' ? shared[Number(v)] ?? '' : t === 'inlineStr' ? byTag(c, 't').map(x => x.textContent || '').join('') : v;
      const r = rowIndex(ref), k = colIndex(ref);
      (grid[r] ||= [])[k] = val;
    });
    byTag(doc, 'mergeCell').forEach(m => {
      const [a, b] = (m.getAttribute('ref') || '').split(':'); if (!a || !b) return;
      const v = grid[rowIndex(a)]?.[colIndex(a)] ?? '';
      for (let r = rowIndex(a); r <= rowIndex(b); r++) for (let k = colIndex(a); k <= colIndex(b); k++) if (r !== rowIndex(a) || k !== colIndex(a)) (grid[r] ||= [])[k] = v;
    });
    for (let r = 0; r < grid.length; r++) { grid[r] = Array.from(grid[r] || [], x => (x ?? '').toString()); }
    return { name: sh.getAttribute('name') || '', grid };
  });
}

/** CSV hoặc nội dung dán từ Excel (tab); hỗ trợ ô có xuống dòng trong ngoặc kép */
export function readText(text: string): Grid {
  const t = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const first = t.split('\n')[0] || '';
  const d = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
  const rows: Grid = []; let row: string[] = []; let cur = ''; let q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"' && cur === '') q = true;
    else if (ch === d) { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

/* ---------------- hiểu bảng ---------------- */
const DAY: Record<string, number> = { '2': 1, hai: 1, '3': 2, ba: 2, '4': 3, tu: 3, '5': 4, nam: 4, '6': 5, sau: 5, '7': 6, bay: 6 };
/** "Thứ 2", "T2", "thứ hai", "CN", "Chủ nhật" → 1…7 */
export function dayOf(s: string): number | null {
  const n = norm(s).replace(/[.:()]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^(cn|c\.n|chu nhat|chunhat|sunday|sun)$/.test(n)) return 7;
  const m = n.match(/^(?:thu|t)\s*(2|3|4|5|6|7|hai|ba|tu|nam|sau|bay)$/);
  if (m) return DAY[m[1]];
  const en = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].findIndex(x => n === x || n === x.slice(0, 3));
  return en >= 0 ? en + 1 : null;
}
export function buoiOf(s: string): Buoi | null {
  const n = norm(s);
  if (!n) return null;
  if (/\bsang\b/.test(n) || /^s\s*\d/.test(n)) return 'sang';
  if (/\bchieu\b/.test(n) || /^c\s*\d/.test(n)) return 'chieu';
  if (/\btoi\b/.test(n)) return 'toi';
  return null;
}
const SKIP = /^(-+|x|\.+|nghi|trong|off|0)$/;
/** "8A1", "8A1 (2)", "8A1 x2", "8A1 - 2 ca", "8A1 (chiều)" → tên + số ca + buổi */
export function tokenOf(raw: string): { name: string; so_ca: number; buoi: Buoi | null } | null {
  let s = raw.replace(/\s+/g, ' ').trim();
  let buoi: Buoi | null = null;
  s = s.replace(/\s*[-–(]?\s*(sáng|chiều|tối|sang|chieu|toi)\s*\)?\s*$/i, (_, b) => { buoi = buoiOf(b); return ''; }).trim();
  let so = 1;
  s = s.replace(/\s*(?:\((\d{1,2})\s*(?:ca|tiết|tiet)?\)|[x×*]\s*(\d{1,2})|[-–:]?\s+(\d{1,2})\s*(?:ca|tiết|tiet))\s*$/i, (_, a, b, c) => { so = Number(a || b || c) || 1; return ''; }).trim();
  s = s.replace(/^lớp\s+/i, '').trim();
  if (!s || SKIP.test(norm(s))) return null;
  return { name: s.slice(0, 80), so_ca: Math.max(1, Math.min(20, so)), buoi };
}

/** Tìm dòng tiêu đề có các thứ, mỗi dòng sau là một ca; ô = tên lớp (nhiều lớp cách bằng dấu phẩy / xuống dòng) */
export function parseTkb(grid: Grid): ParseResult | null {
  const hi = grid.findIndex(r => (r || []).filter(c => dayOf(c || '') !== null).length >= 3);
  if (hi < 0) return null;
  const head = grid[hi];
  const cols = new Map<number, number>(); head.forEach((c, k) => { const d = dayOf(c || ''); if (d && ![...cols.values()].includes(d)) cols.set(k, d); });
  const warnings: string[] = [];
  const acc = new Map<string, ParsedSlot>();
  let lastBuoi: Buoi = '';
  for (let r = hi + 1; r < grid.length; r++) {
    const row = grid[r] || [];
    // nhãn dòng: các ô không phải cột thứ (Sáng, Chiều – Ca 2, Tiết 1…); ô trống = giữ buổi dòng trên (ô gộp)
    const label = row.filter((_, k) => !cols.has(k)).join(' ').trim();
    if (label) lastBuoi = buoiOf(label) ?? (/\b(ca|tiet)\b/.test(norm(label)) ? lastBuoi : '');
    if (label && dayOf(label) !== null) continue;
    cols.forEach((thu, k) => {
      (row[k] || '').split(/[,;\n+]|\s\/\s/).forEach(part => {
        const tk = tokenOf(part); if (!tk) return;
        const key = `${norm(tk.name)}|${thu}`;
        const old = acc.get(key);
        if (old) { old.so_ca = Math.min(20, old.so_ca + tk.so_ca); if (!old.buoi) old.buoi = tk.buoi || lastBuoi; }
        else acc.set(key, { name: tk.name, thu, buoi: tk.buoi || lastBuoi, so_ca: tk.so_ca });
      });
    });
  }
  const days = [...new Set(cols.values())].sort();
  if (days.length < 7) warnings.push(`File chỉ có ${days.length} cột thứ (${days.map(d => (d === 7 ? 'CN' : 'T' + (d + 1))).join(', ')}).`);
  return { slots: [...acc.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi') || a.thu - b.thu), days, warnings };
}

/** Thử từng trang tính, lấy trang đầu tiên có dòng tiêu đề các thứ */
export function parseFirst(sheets: { name: string; grid: Grid }[]): (ParseResult & { sheet: string }) | null {
  for (const s of sheets) { const p = parseTkb(s.grid); if (p) return { ...p, sheet: s.name }; }
  return null;
}

/* ---------------- xuất file mẫu / TKB hiện tại ---------------- */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = (k: number) => { let s = ''; k++; while (k) { const m = (k - 1) % 26; s = String.fromCharCode(65 + m) + s; k = Math.floor((k - 1) / 26); } return s; };
function sheetXml(rows: Grid, widths: number[], headStyle: number[] = []) {
  const cols = `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`;
  const data = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, k) => {
    const st = headStyle.includes(ri) ? 1 : k === 0 && ri > 0 && widths.length > 2 ? 2 : 3;
    return `<c r="${colName(k)}${ri + 1}" t="inlineStr" s="${st}"><is><t xml:space="preserve">${esc(v || '')}</t></is></c>`;
  }).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${data}</sheetData></worksheet>`;
}
export type XlsxSheet = { name: string; rows: Grid; widths: number[]; head?: number[] };
const XLSX_STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="12"/><name val="Arial"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0E7490"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE6F2F5"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"><color rgb="FFC9D3DD"/></left><right style="thin"><color rgb="FFC9D3DD"/></right><top style="thin"><color rgb="FFC9D3DD"/></top><bottom style="thin"><color rgb="FFC9D3DD"/></bottom></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fillId="3" borderId="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf><xf borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
/** Tạo file .xlsx nhiều trang tính (chữ thường, dòng tiêu đề tô màu, cố định dòng đầu) */
export function makeXlsx(sheets: XlsxSheet[]): Uint8Array {
  const S = (s: string) => strToU8(s);
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': S('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'),
    '_rels/.rels': S('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': S('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
      + sheets.map((sh, i) => `<sheet name="${esc(sh.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': S('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    'xl/styles.xml': S(XLSX_STYLES),
  };
  sheets.forEach((sh, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = S(sheetXml(sh.rows, sh.widths, sh.head ?? [0])); });
  return zipSync(files);
}
/** Tạo file .xlsx: trang 1 = TKB, trang 2 = hướng dẫn */
export function makeTkbXlsx(tkb: Grid, guide: string[]): Uint8Array {
  return makeXlsx([
    { name: 'TKB', rows: tkb, widths: [22, ...Array(7).fill(16)] },
    { name: 'Hướng dẫn', rows: [['Hướng dẫn'], ...guide.map(g => [g])], widths: [110] },
  ]);
}

export const THU_COT = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
const BUOI_TEN: Record<Buoi, string> = { sang: 'Sáng', chieu: 'Chiều', toi: 'Tối', '': '' };
/** Lịch (tên lớp, thứ, buổi, số ca) → bảng: mỗi buổi có đủ số dòng "Ca n", lớp dạy 2 ca thì ghi 2 dòng */
export function tkbGrid(slots: { name: string; thu: number; buoi: Buoi; so_ca: number }[]): Grid {
  const out: Grid = [['Buổi / Ca', ...THU_COT]];
  (['sang', 'chieu', 'toi', ''] as Buoi[]).forEach(b => {
    const cols = THU_COT.map((_, i) => slots.filter(s => s.thu === i + 1 && s.buoi === b).flatMap(s => Array(s.so_ca).fill(s.name) as string[]));
    const n = Math.max(b === '' ? 0 : b === 'toi' ? 2 : 3, ...cols.map(c => c.length));
    for (let i = 0; i < n; i++) out.push([(b ? `${BUOI_TEN[b]} – ` : '') + `Ca ${i + 1}`, ...cols.map(c => c[i] || '')]);
  });
  return out;
}
export const TKB_GUIDE = [
  'Trang "TKB": mỗi cột là một thứ (Thứ 2 … Chủ nhật), mỗi dòng là một ca dạy. Điền tên lớp vào ô của ca đó, để trống nếu không dạy.',
  'Cột đầu ghi buổi (Sáng / Chiều / Tối – Ca 1, Ca 2…). Có thể thêm hoặc xóa dòng tùy ý; ô gộp cũng được.',
  'Một lớp dạy 2 ca trong ngày: ghi tên lớp ở 2 dòng, hoặc ghi "8A1 (2)" / "8A1 x2" trong một ô.',
  'Một ô có nhiều lớp: cách nhau bằng dấu phẩy, ví dụ "8A1, 8A3".',
  'Tên lớp nên giống tên trong "Lớp của tôi" trên web. Tên chưa có sẽ được tạo thành lớp mới khi nhập.',
  'Lưu file (.xlsx hoặc .csv), rồi vào Ca dạy → Thời khóa biểu → Nhập từ Excel.',
];
