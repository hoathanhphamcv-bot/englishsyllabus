/* Đọc file Word (.docx) giáo án / phiếu bài tập của giáo viên → từ vựng + câu trắc nghiệm A–D.
   Chạy trên trình duyệt (DOMParser); không gửi file đi đâu. */
import { unzipSync, strFromU8 } from 'fflate';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

// ---------- Kiểu dữ liệu ----------
type Seg = { t: string; k: string }; // k: định dạng của chữ (đậm, gạch chân, tô nền, màu)
type Para = { kind: 'p'; segs: Seg[] };
type Table = { kind: 't'; rows: string[][] };
export type Block = Para | Table;

export type DocVocab = { word: string; pos: string; ipa: string; meaning: string; example: string; group: string };
export type DocQuestion = { no: number; prompt: string; options: string[]; answer: number | null; passage: string | null; why?: string };
export type DocSection = { title: string; instruction: string; subtitle: string; label: string | null; kind: 'read' | 'para' | 'pron' | 'ctx'; passage: string[]; questions: DocQuestion[] };
export type DocLesson = { unit: number | null; title: string; vocab: DocVocab[]; sections: DocSection[]; warnings: string[]; keyFound: boolean };

// ---------- Đọc XML ----------
const kids = (el: Element) => Array.from(el.childNodes).filter((n): n is Element => n.nodeType === 1);
const is = (el: Element, name: string) => el.namespaceURI === W && el.localName === name;
const attr = (el: Element | null | undefined, name: string) => el ? (el.getAttributeNS(W, name) ?? el.getAttribute('w:' + name)) : null;
const SKIP = new Set(['drawing', 'pict', 'AlternateContent', 'txbxContent', 'object', 'instrText', 'delText', 'footnoteReference', 'endnoteReference']);

function runSig(r: Element): string {
  const pr = kids(r).find(e => is(e, 'rPr')); if (!pr) return '';
  const f = (n: string) => kids(pr).find(e => is(e, n));
  const on = (n: string) => { const e = f(n); if (!e) return false; const v = attr(e, 'val'); return v == null || !['0', 'false', 'none'].includes(v); };
  const parts: string[] = [];
  if (on('b')) parts.push('b');
  const u = f('u'); if (u && attr(u, 'val') !== 'none') parts.push('u');
  const hl = f('highlight'); if (hl && attr(hl, 'val') !== 'none') parts.push('h');
  const fill = attr(f('shd'), 'fill'); if (fill && !/^(auto|ffffff)$/i.test(fill)) parts.push('h');
  const c = attr(f('color'), 'val'); if (c && !/^(auto|000000)$/i.test(c)) parts.push('c' + c.toLowerCase());
  return parts.join(' ');
}

function paraSegs(p: Element): Seg[] {
  const out: Seg[] = [];
  const walk = (el: Element, sig: string) => {
    for (const k of kids(el)) {
      if (SKIP.has(k.localName)) continue;
      if (is(k, 'r')) { walk(k, runSig(k)); continue; }
      if (is(k, 't')) out.push({ t: k.textContent || '', k: sig });
      else if (is(k, 'tab')) out.push({ t: '\t', k: sig });
      else if (is(k, 'br') || is(k, 'cr')) out.push({ t: '\n', k: sig });
      else if (is(k, 'noBreakHyphen')) out.push({ t: '-', k: sig });
      else if (!is(k, 'rPr') && !is(k, 'pPr')) walk(k, sig);
    }
  };
  walk(p, '');
  return out;
}
const segText = (s: Seg[]) => s.map(x => x.t).join('');

function blocksOf(body: Element): Block[] {
  const out: Block[] = [];
  const walk = (el: Element) => {
    for (const k of kids(el)) {
      if (is(k, 'p')) out.push({ kind: 'p', segs: paraSegs(k) });
      else if (is(k, 'tbl')) {
        const rows = kids(k).filter(e => is(e, 'tr')).map(tr => kids(tr).filter(e => is(e, 'tc') || is(e, 'sdt')).map(tc =>
          Array.from(tc.getElementsByTagNameNS(W, 'p')).map(p => segText(paraSegs(p)).trim()).filter(Boolean).join('\n')));
        out.push({ kind: 't', rows });
      } else if (is(k, 'sdt') || is(k, 'sdtContent') || is(k, 'customXml')) walk(k);
    }
  };
  walk(body);
  return out;
}

/** Đọc file .docx thành các khối đoạn văn / bảng */
export function readDocx(buf: ArrayBuffer): Block[] {
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(new Uint8Array(buf), { filter: f => f.name === 'word/document.xml' }); }
  catch { throw new Error('Không mở được file. Hãy chọn file Word dạng .docx (không phải .doc cũ).'); }
  const xml = files['word/document.xml']; if (!xml) throw new Error('File không phải Word .docx.');
  const doc = new DOMParser().parseFromString(strFromU8(xml), 'application/xml');
  const body = doc.getElementsByTagNameNS(W, 'body')[0];
  if (!body) throw new Error('Không đọc được nội dung file Word.');
  return blocksOf(body);
}

const clean = (s: string) => s.replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim();
const norm = (s: string) => clean(s.toLowerCase().normalize('NFC'));

// ---------- Bảng từ vựng ----------
function vocabFromTable(t: Table): DocVocab[] | null {
  const hi = t.rows.slice(0, 3).findIndex(r => r.some(c => /\b(new )?words?\b|^từ( vựng| mới)?$|vocabulary/.test(norm(c))) && r.some(c => /meaning|nghĩa/.test(norm(c))));
  if (hi < 0) return null;
  const head = t.rows[hi].map(norm);
  const col = (re: RegExp) => head.findIndex(c => re.test(c));
  const ci = { word: col(/word|^từ|vocabulary/), pos: col(/^pos|part of speech|loại/), ipa: col(/ipa|phiên âm|pronunciation|transcription/), meaning: col(/meaning|nghĩa/), example: col(/example|ví dụ/) };
  const out: DocVocab[] = []; let group = '';
  for (const r of t.rows.slice(hi + 1)) {
    const get = (i: number) => (i >= 0 ? r[i] || '' : '').trim();
    const word = get(ci.word).split('\n').map(s => s.trim()).filter(Boolean).join(' ');
    const filled = r.filter(c => c.trim()).length;
    if (!word || filled <= 1 || !get(ci.meaning)) {
      const g = r.find(c => c.trim() && !/^\d+$/.test(c.trim())); if (g && filled <= 2) group = clean(g);
      continue;
    }
    out.push({
      word, pos: clean(get(ci.pos)), ipa: get(ci.ipa).split('\n').map(s => s.trim()).join(' '),
      meaning: get(ci.meaning).split('\n').map(s => s.trim().replace(/^[-–•]\s*/, '')).filter(Boolean).join(' · '), example: clean(get(ci.example)), group,
    });
  }
  return out;
}

// ---------- Câu hỏi ----------
const Q_START = /^\s*(?:question|câu|cau)\s*(\d{1,3})\s*[.:)\-–]?\s*/i;
const EX_START = /^\s*(?:exercise|bài tập|bài|ex\.?|part|task)\s*(\d{1,2}|[IVX]{1,4})\b\s*[.:)\-–]?\s*/i;
const KEY_START = /^\s*(?:đáp án|dap an|answer keys?|answers?|keys?)\b\s*[:.\-–]?/i;
const KEY_PAIR = /(\d{1,3})\s*[.:)\-–]?\s*([A-D])\b/g;
const isInstruction = (s: string) => /\b(choose|circle|read|select|chọn|khoanh|đọc)\b/i.test(s) && /(\bA\s*,\s*B\s*,\s*C\b|A\s*[–-]\s*D|closest in meaning|best (fits|answer|option)|correct answer|the letter)/i.test(s) && !Q_START.test(s);
const isLabel = (s: string) => /^\s*\(?([A-H])\s*[.)]?\s*$/.test(s);
const isCapsTitle = (s: string) => s.length >= 6 && s.length <= 90 && s === s.toUpperCase() && /[A-Z]{3}/.test(s) && !/_{2,}/.test(s);
const OPT_LINE = /^\s*[A-D]\s*[.)]/;
const GAP = /\(\d{1,3}\)\s*_{2,}/;

type Line = { text: string; sig: string[] };
/** Tách đoạn thành các dòng; cắt thêm ở chỗ “Question n” nằm giữa dòng */
function linesOf(b: Para): Line[] {
  const text = segText(b.segs); const sig: string[] = [];
  for (const s of b.segs) for (let i = 0; i < s.t.length; i++) sig.push(s.k);
  const cuts = new Set<number>([0, text.length]);
  for (const m of text.matchAll(/\n/g)) { cuts.add(m.index!); cuts.add(m.index! + 1); }
  for (const m of text.matchAll(/\s(?=(?:Question|Câu)\s*\d{1,3}\s*[.:)])/g)) cuts.add(m.index! + 1);
  const pts = [...cuts].sort((a, b) => a - b); const out: Line[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const t = text.slice(pts[i], pts[i + 1]);
    if (t.trim()) out.push({ text: t, sig: sig.slice(pts[i], pts[i + 1]) });
  }
  return out;
}

/** Tìm 4 phương án A–D trong chuỗi: vị trí kết thúc phần đề và khoảng chữ của từng phương án */
function findOptions(s: string): { stemEnd: number; spans: [number, number][] } | null {
  const re = /(^|[\s(])([A-D])\s*[.)]\s*/g; const found: { at: number; end: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const L = m[2]; const at = m.index + m[1].length;
    if (L === 'ABCD'[found.length]) { found.push({ at, end: re.lastIndex }); if (found.length === 4) break; }
    else if (L === 'A') { found.length = 0; found.push({ at, end: re.lastIndex }); }
  }
  if (found.length < 4) return null;
  return { stemEnd: found[0].at, spans: found.map((f, i): [number, number] => [f.end, i < 3 ? found[i + 1].at : s.length]) };
}

/** Đáp án được đánh dấu sẵn trong Word: gạch chân / tô nền, in đậm, hoặc định dạng khác hẳn 3 phương án còn lại */
function markedAnswer(sig: string[], text: string, spans: [number, number][]): number | null {
  const s = spans.map(([a, b]) => {
    const cnt = new Map<string, number>();
    for (let i = a; i < b; i++) if (/\S/.test(text[i] || '')) cnt.set(sig[i] || '', (cnt.get(sig[i] || '') || 0) + 1);
    return [...cnt.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || '';
  });
  const has = (x: string, t: string) => x.split(' ').includes(t);
  const only = (f: (x: string) => boolean) => { const idx = s.map((x, i) => (f(x) ? i : -1)).filter(i => i >= 0); return idx.length === 1 ? idx[0] : null; };
  const byMark = only(x => has(x, 'u') || has(x, 'h')) ?? only(x => has(x, 'b'));
  if (byMark != null) return byMark;
  for (let i = 0; i < 4; i++) {
    const others = s.filter((_, j) => j !== i);
    if (others.every(y => y === others[0]) && s[i] !== others[0] && s[i]) return i;
  }
  return null;
}

export function parseLesson(blocks: Block[], filename = ''): DocLesson {
  const warnings: string[] = [];
  let unit: number | null = null; let title = '';
  const unitRe = /^unit\s*0*(\d{1,2})\s*[:.\-–]\s*(.{2,60})$/i;

  // Từ vựng: mọi bảng có cột Words + Meaning
  const vocab: DocVocab[] = [];
  for (const b of blocks) if (b.kind === 't') {
    const v = vocabFromTable(b); if (v) { vocab.push(...v); continue; }
    for (const c of b.rows.flat()) { const um = clean(c).match(unitRe); if (um && unit == null) { unit = +um[1]; title = um[2]; } }
  }

  // Câu hỏi
  const sections: DocSection[] = [];
  let sec: DocSection | null = null;
  const newSec = (t = '', instruction = ''): DocSection => { const n: DocSection = { title: t, instruction, subtitle: '', label: null, kind: 'ctx', passage: [], questions: [] }; sections.push(n); sec = n; return n; };
  type Pending = { no: number; text: string; sig: string[] };
  let q: Pending | null = null;
  let keyMode = false; let keyEx = -1; const keys: { ex: number; no: number; L: number }[] = [];

  const finish = () => {
    const p = q; q = null; if (!p) return;
    const o = findOptions(p.text);
    if (!o) { warnings.push(`Câu ${p.no}: không tìm thấy đủ 4 phương án A–D nên bị bỏ qua.`); return; }
    const s = sec || newSec();
    const opts = o.spans.map(([a, b]) => clean(p.text.slice(a, b)).toLowerCase());
    if (new Set(opts).size < 4) warnings.push(`${s.title || 'Bài tập'} – Câu ${p.no}: có phương án bị trùng (${opts.join(' / ')}), nên kiểm tra lại trong file.`);
    s.questions.push({ no: p.no, prompt: clean(p.text.slice(0, o.stemEnd)), options: o.spans.map(([a, b]) => clean(p.text.slice(a, b))), answer: markedAnswer(p.sig, p.text, o.spans), passage: null });
  };
  const addKeys = (s: string) => { for (const m of s.matchAll(KEY_PAIR)) keys.push({ ex: keyEx, no: +m[1], L: 'ABCD'.indexOf(m[2]) }); };

  for (const b of blocks) {
    if (b.kind !== 'p') continue;
    for (const ln of linesOf(b)) {
      const t = ln.text; const tt = clean(t);
      if (!tt) continue;
      const um = tt.match(unitRe);
      if (um && unit == null && !q) { unit = +um[1]; title = um[2]; continue; }
      if (keyMode) { if (EX_START.test(tt)) keyEx++; addKeys(tt.replace(EX_START, '')); continue; }
      if (KEY_START.test(tt) && !Q_START.test(tt) && tt.length < 400) { finish(); keyMode = true; addKeys(tt.replace(KEY_START, '')); continue; }

      const qm = t.match(Q_START);
      if (qm) {
        finish();
        const off = qm[0].length;
        q = { no: +qm[1], text: t.slice(off), sig: ln.sig.slice(off) };
        if (findOptions(q.text)) finish();
        continue;
      }
      if (q) { // phương án (hoặc phần còn lại của đề) nằm ở các dòng sau
        const p: Pending = q;
        const noOptYet = !/(^|\s)A\s*[.)]/.test(p.text);
        if (OPT_LINE.test(t) || (noOptYet && !GAP.test(t) && !EX_START.test(tt) && !isInstruction(tt))) {
          p.text += '\n' + t; p.sig.push('', ...ln.sig);
          if (findOptions(p.text)) finish();
          continue;
        }
        finish();
      }
      const ex = tt.match(EX_START);
      if (ex && tt.length < 220) { newSec(clean(tt.slice(0, ex[0].length)).replace(/[.:\-–]\s*$/, ''), tt.slice(ex[0].length)); continue; }
      const cur = sec as DocSection | null;
      if (isInstruction(tt)) {
        if (cur && !cur.questions.length && !cur.passage.length && !cur.instruction) cur.instruction = tt; else newSec('', tt);
        continue;
      }
      if (isLabel(tt)) {
        const L = tt.match(/[A-H]/)![0];
        if (cur && !cur.questions.length && !cur.passage.length) cur.label = L; else newSec(cur?.title || '', cur?.instruction || '').label = L;
        continue;
      }
      if (!cur) continue; // phần đầu file: tên học sinh, tiêu đề…
      if (/^practice exercises?$/i.test(tt) || /^(name|class|score|họ tên|lớp|điểm)\s*:/i.test(tt)) continue;
      if (isCapsTitle(tt) && !cur.passage.length && !cur.questions.length) { cur.subtitle = tt; continue; }
      if (cur.questions.length && !cur.passage.length) { newSec(cur.title, cur.instruction).passage.push(tt); continue; }
      cur.passage.push(tt);
    }
  }
  finish();

  // Bỏ nhóm rỗng; xác định dạng; gắn đoạn văn cho từng câu
  const secs = sections.filter(s => s.questions.length);
  for (const s of secs) {
    const ins = s.instruction.toLowerCase();
    if (s.passage.length) {
      s.kind = 'read';
      for (const x of s.questions) x.passage = s.passage.find(p => p.includes(`(${x.no})`)) || null;
      if (s.questions.some(x => !x.passage && !x.prompt)) {
        const all = s.passage.join(' ');
        s.questions.forEach(x => { if (!x.passage && !x.prompt) x.passage = all; });
      }
    } else s.kind = /closest in meaning|same meaning|đồng nghĩa/.test(ins) ? 'para' : /pronunci|stress|underlined part|phát âm|trọng âm/.test(ins) ? 'pron' : 'ctx';
  }

  // Đáp án ở cuối file (nếu có)
  if (keys.length) {
    const all = secs.flatMap((s, si) => s.questions.map(x => ({ x, si })));
    const byEx = keys.some(k => k.ex >= 0);
    if (!byEx && keys.length === all.length) keys.forEach((k, i) => { all[i].x.answer = k.L; });
    else for (const k of keys) {
      const cand = all.filter(a => a.x.no === k.no && (!byEx || a.si === Math.min(Math.max(k.ex, 0), secs.length - 1)));
      const hit = cand.find(a => a.x.answer == null) || cand[0]; if (hit) hit.x.answer = k.L;
    }
  }

  // Tên bài lấy từ tên file khi trong file không ghi: Unit_5_Food_and_drink_exer_2.docx
  if (unit == null) {
    const m = filename.replace(/\.docx$/i, '').match(/unit[\s_\-]*0*(\d{1,2})[\s_\-]+(.+?)(?:[\s_\-]+(?:exer|exercise|ex|bai|practice|worksheet|test|review)(?=[\s_\-\d]|$).*)?$/i);
    if (m) { unit = +m[1]; title = m[2].replace(/[_\-]+/g, ' '); }
  }
  title = clean(title); if (title) title = title.charAt(0).toUpperCase() + title.slice(1).toLowerCase();
  if (!vocab.length) warnings.push('Không thấy bảng từ vựng (cần có cột “Words” và “Meaning”).');
  if (!secs.length) warnings.push('Không thấy câu hỏi dạng “Question 1. … A. … B. … C. … D. …”.');
  return { unit, title, vocab, sections: secs, warnings, keyFound: keys.length > 0 };
}

/* ---------- Bài kiểm tra: file Word → câu chọn đáp án ---------- */
export type DocTest = {
  items: { cue: string; answers: string[]; options: string[] }[];
  /** số thứ tự (1, 2, …) của các câu chưa thấy đáp án in đậm / gạch chân */
  noAnswer: number[];
  instruction: string;
  warnings: string[];
};
/** Đọc file Word đề trắc nghiệm A–D cho bài kiểm tra; đáp án đúng = phương án in đậm (hoặc gạch chân, tô nền, bảng đáp án cuối file) */
export function docxToTest(buf: ArrayBuffer, filename = ''): DocTest {
  const lesson = parseLesson(readDocx(buf), filename);
  const items: DocTest['items'] = [], noAnswer: number[] = [];
  for (const s of lesson.sections) for (const q of s.questions) {
    const cue = q.prompt || (q.passage ? clean(q.passage) : '');
    items.push({ cue, options: q.options, answers: [q.answer != null ? q.options[q.answer] : ''] });
    if (q.answer == null) noAnswer.push(items.length);
  }
  const instruction = lesson.sections.find(s => s.instruction)?.instruction || '';
  return { items, noAnswer, instruction: clean(instruction), warnings: lesson.warnings.filter(w => !/bảng từ vựng/.test(w)) };
}

export type QRow = { worksheet_no: number; prompt: string; options: string[]; answer: number | null; category: string; passage_label: string | null; passage: string | null };
/** Đánh số câu liên tục cả bài (bắt đầu từ `start`) và đổi số chỗ trống trong đoạn văn cho khớp */
export function toRows(lesson: DocLesson, start = 1): QRow[] {
  let n = start - 1;
  return lesson.sections.flatMap((s, si) => {
    const map = new Map<number, number>(); s.questions.forEach(x => map.set(x.no, ++n));
    const label = s.kind === 'read' ? (s.label || String(si + 1)) : null;
    const fix = (p: string | null) => (p ? p.replace(/\((\d{1,3})\)(?=\s*_)/g, (m, d) => (map.has(+d) ? `(${map.get(+d)})` : m)) : null);
    return s.questions.map(x => ({ worksheet_no: map.get(x.no)!, prompt: x.prompt, options: x.options, answer: x.answer, category: s.kind, passage_label: label, passage: s.kind === 'read' ? fix(x.passage) : null }));
  });
}
