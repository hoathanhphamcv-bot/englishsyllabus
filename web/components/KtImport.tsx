'use client';
import { useEffect, useMemo, useState } from 'react';
import { sb, must } from '@/lib/supabase';
import { LETTERS, letterToIndex } from '@/lib/util';
import { scramble, splitSentence, type TestItem, type TestKind } from '@/lib/kiemtra';
import { docxToTest, type DocTest } from '@/lib/docx';
import { Icon } from './Icon';

/** Đọc file Word người dùng chọn → câu chọn đáp án (đáp án đúng = phương án in đậm) */
export async function readTestDocx(f: File): Promise<DocTest> {
  if (!/\.docx$/i.test(f.name)) throw new Error(/\.doc$/i.test(f.name) ? 'File .doc cũ chưa đọc được: mở bằng Word rồi “Lưu thành” .docx.' : 'Hãy chọn file Word dạng .docx.');
  const d = docxToTest(await f.arrayBuffer(), f.name);
  if (!d.items.length) throw new Error('Không thấy câu hỏi nào. Mỗi câu cần dạng “Question 1. …” (hoặc “Câu 1. …”) và 4 phương án A. B. C. D.');
  return d;
}
/** "Câu 3, 7, 12" (rút gọn khi dài) */
export const qList = (ns: number[]) => ns.length > 12 ? `${ns.slice(0, 12).join(', ')}… (${ns.length} câu)` : ns.join(', ');

/** Tải file Word (.docx) đề trắc nghiệm lên, xem trước rồi thêm vào phần */
export function DocxImport({ onAdd, onClose }: { onAdd: (items: TestItem[], replace: boolean, instruction: string) => void; onClose: () => void }) {
  const [res, setRes] = useState<(DocTest & { name: string }) | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true); setErr('');
    try { setRes({ ...(await readTestDocx(f)), name: f.name }); }
    catch (e) { setRes(null); setErr(String((e as Error).message || e)); }
    setBusy(false);
  };
  const items = res?.items || [];
  return (
    <div className="kt-tool card stack">
      <div className="kt-panel-head">
        <h3 style={{ margin: 0 }}>Tải đề từ file Word</h3>
        <button className="icon-btn" onClick={onClose} aria-label="Đóng"><Icon name="close" size={15} /></button>
      </div>
      <p className="muted" style={{ margin: 0 }}>Mỗi câu dạng <b>Question 1. …</b> (hoặc <b>Câu 1. …</b>) với 4 phương án <b>A. B. C. D.</b> Đáp án đúng là phương án được <b>in đậm</b> (gạch chân hoặc tô màu nền cũng được). File chỉ đọc trên máy, không gửi đi đâu.</p>
      <label className="kt-drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}>
        <Icon name="upload" size={22} />
        <span><b>{busy ? 'Đang đọc…' : res ? 'Chọn file khác' : 'Chọn file Word (.docx)'}</b> hoặc kéo thả vào đây</span>
        {res && <small>{res.name}</small>}
        <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => { onFile(e.target.files?.[0]); e.target.value = ''; }} aria-label="Chọn file Word" />
      </label>
      {err && <p className="msg err" style={{ margin: 0 }}>{err}</p>}
      {res && (
        <div className="kt-tool-sum">
          <b>Đọc được {items.length} câu · {items.length - res.noAnswer.length} câu có đáp án in đậm</b>
          {(res.noAnswer.length > 0 || res.warnings.length > 0) && (
            <ul className="kt-issues">
              {res.noAnswer.length > 0 && <li className="bad">✗ Câu {qList(res.noAnswer)}: không thấy đúng một phương án in đậm — sau khi thêm, bấm chữ cái để chọn đáp án đúng.</li>}
              {res.warnings.slice(0, 6).map((w, i) => <li key={i}>⚠ {w}</li>)}
            </ul>
          )}
          <ol className="kt-tool-prev kt-docx-prev">
            {items.map((it, i) => (
              <li key={i} className={it.answers[0] ? '' : 'bad'}><b>{it.cue || '—'}</b> · {it.options.map((o, j) => <span key={j} className={o === it.answers[0] ? 'right' : ''}>{LETTERS[j]}. {o}</span>)}</li>
            ))}
          </ol>
        </div>
      )}
      <div className="row">
        <button className="btn small" disabled={!items.length} onClick={() => onAdd(items, false, res!.instruction)}><Icon name="plus" size={14} />Thêm {items.length || ''} câu vào cuối</button>
        <button className="btn ghost small" disabled={!items.length} onClick={() => { if (confirm(`Thay toàn bộ câu trong phần này bằng ${items.length} câu trong file?`)) onAdd(items, true, res!.instruction); }}>Thay toàn bộ câu trong phần</button>
      </div>
    </div>
  );
}

const SAMPLE: Record<TestKind, string> = {
  choose: `Lily | he | *she | it
the bus | he | she | *it

What colour is the sky?
A. red
B. blue
C. green
Answer: B`,
  write: `Grandma / young ✗ | Grandma isn't young.
Dan / sad ✓ | Dan is sad.
a red balloon | The balloon is red.`,
  order: `Is Lily short?
Answer | No, she isn't.
Is the snake long?`,
};
const HELP: Record<TestKind, string> = {
  choose: 'Mỗi dòng một câu: Đề | lựa chọn | lựa chọn … — đánh dấu * trước đáp án đúng. Hoặc dán kiểu đề Word: dòng đề, các dòng A. B. C. D., rồi dòng “Answer: B” (hoặc “Đáp án: B”), mỗi câu cách nhau một dòng trống.',
  write: 'Mỗi dòng một câu: Đề | đáp án đúng | cách viết đúng khác (nếu có).',
  order: 'Mỗi dòng một câu đúng — máy tự tách và xáo thẻ từ. Muốn có nhãn thì viết: Nhãn | câu đúng.',
};

type Parsed = { items: TestItem[]; errs: string[] };
const OPT = /^\s*\*?\s*([A-Da-d])\s*[.)]\s*(.+)$/;
const ANS = /^\s*(answer|đáp án|đa|key|correct)\s*[:：]\s*([A-Da-d])\b/i;

/** Đọc đề dán vào theo từng dạng câu */
export function parseBulk(kind: TestKind, text: string): Parsed {
  const items: TestItem[] = [], errs: string[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  if (kind === 'choose') {
    let block: { line: number; rows: string[] } | null = null;
    const flush = () => {
      if (!block) return;
      const { line, rows } = block; block = null;
      let cue = '', ans: number | null = null;
      const opts: string[] = [];
      rows.forEach(r => {
        const a = r.match(ANS), o = r.match(OPT);
        if (a) ans = letterToIndex(a[2]);
        else if (o) { if (/^\s*\*/.test(r)) ans = opts.length; opts.push(o[2].trim()); }
        else cue = (cue ? cue + ' ' : '') + r.trim().replace(/^\d+\s*[.)]\s*/, '');
      });
      if (opts.length < 2) return errs.push(`Dòng ${line}: cần ít nhất 2 lựa chọn A. B. …`);
      if (opts.length > 4) return errs.push(`Dòng ${line}: tối đa 4 lựa chọn (A–D).`);
      if (ans === null || ans >= opts.length) return errs.push(`Dòng ${line}: chưa có đáp án (thêm dòng “Answer: B” hoặc dấu * trước đáp án).`);
      items.push({ cue, answers: [opts[ans]], options: opts });
    };
    lines.forEach((raw, n) => {
      const l = raw.trim();
      if (!l) return flush();
      if (l.includes('|')) {
        flush();
        const [cue, ...rest] = l.split('|').map(x => x.trim());
        const opts = rest.filter(Boolean);
        const right = opts.findIndex(o => o.startsWith('*'));
        const clean = opts.map(o => o.replace(/^\*\s*/, ''));
        if (clean.length < 2 || clean.length > 4) return errs.push(`Dòng ${n + 1}: cần 2–4 lựa chọn.`);
        if (right < 0) return errs.push(`Dòng ${n + 1}: đánh dấu * trước đáp án đúng.`);
        items.push({ cue: cue.replace(/^\d+\s*[.)]\s*/, ''), answers: [clean[right]], options: clean });
        return;
      }
      if (!block) block = { line: n + 1, rows: [] };
      block.rows.push(l);
    });
    flush();
  } else {
    lines.forEach((raw, n) => {
      const l = raw.trim();
      if (!l) return;
      const parts = l.split('|').map(x => x.trim());
      if (kind === 'write') {
        const [cue, ...ans] = parts;
        const answers = ans.filter(Boolean);
        if (!answers.length) return errs.push(`Dòng ${n + 1}: thiếu đáp án (Đề | đáp án).`);
        items.push({ cue, answers });
      } else {
        const [cue, sentence] = parts.length > 1 ? [parts[0], parts.slice(1).join(' ')] : ['', parts[0]];
        const words = splitSentence(sentence);
        if (words.length < 2) return errs.push(`Dòng ${n + 1}: câu quá ngắn để xếp.`);
        items.push({ cue, answers: [sentence], words: scramble(words) });
      }
    });
  }
  return { items, errs };
}

export function BulkAdd({ kind, onAdd, onClose }: { kind: TestKind; onAdd: (items: TestItem[], replace: boolean) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const { items, errs } = useMemo(() => parseBulk(kind, text), [kind, text]);
  return (
    <div className="kt-tool card stack">
      <div className="kt-panel-head">
        <h3 style={{ margin: 0 }}>Nhập nhanh nhiều câu</h3>
        <button className="icon-btn" onClick={onClose} aria-label="Đóng"><Icon name="close" size={15} /></button>
      </div>
      <p className="muted" style={{ margin: 0 }}>{HELP[kind]}</p>
      <textarea className="in" rows={8} value={text} onChange={e => setText(e.target.value)} placeholder={SAMPLE[kind]} aria-label="Dán các câu hỏi" />
      {text.trim() && (
        <div className="kt-tool-sum">
          <b>Đọc được {items.length} câu</b>
          {errs.length > 0 && <ul className="kt-issues">{errs.slice(0, 8).map((e, i) => <li key={i} className="bad">✗ {e}</li>)}{errs.length > 8 && <li>… và {errs.length - 8} lỗi khác</li>}</ul>}
          {items.length > 0 && (
            <ol className="kt-tool-prev">
              {items.slice(0, 6).map((it, i) => (
                <li key={i}><b>{it.cue || '—'}</b>{kind === 'choose' ? <> · {(it.options || []).map((o, j) => <span key={j} className={o === it.answers[0] ? 'right' : ''}>{LETTERS[j]}. {o}</span>)}</> : <> → {it.answers.join(' / ')}</>}</li>
              ))}
              {items.length > 6 && <li className="muted">… và {items.length - 6} câu nữa</li>}
            </ol>
          )}
        </div>
      )}
      <div className="row">
        <button className="btn small" disabled={!items.length} onClick={() => onAdd(items, false)}><Icon name="plus" size={14} />Thêm {items.length || ''} câu vào cuối</button>
        <button className="btn ghost small" disabled={!items.length} onClick={() => { if (confirm(`Thay toàn bộ câu trong phần này bằng ${items.length} câu mới?`)) onAdd(items, true); }}>Thay toàn bộ câu trong phần</button>
        <button className="btn ghost small" onClick={() => setText(SAMPLE[kind])}>Xem ví dụ</button>
      </div>
    </div>
  );
}

type Lesson = { id: string; grade_id: string | null; unit: number; title: string };
type Q = { id: number; prompt: string; options: string[] | null; answer: number | null; kind: string; status?: string; passage_label?: string | null };

/** Lấy câu trắc nghiệm A–D từ ngân hàng câu hỏi của bài giảng */
export function BankImport({ onAdd, onClose }: { onAdd: (items: TestItem[]) => void; onClose: () => void }) {
  const [lessons, setLessons] = useState<Lesson[] | null>(null);
  const [lid, setLid] = useState('');
  const [qs, setQs] = useState<Q[] | null>(null);
  const [pick, setPick] = useState<Set<number>>(new Set());
  const [err, setErr] = useState('');

  useEffect(() => {
    must(sb.from('lessons').select('id,grade_id,unit,title').order('grade_id').order('unit'))
      .then(d => setLessons(d as Lesson[])).catch(e => setErr(String(e.message || e)));
  }, []);
  useEffect(() => {
    if (!lid) { setQs(null); return; }
    setQs(null); setPick(new Set());
    must(sb.from('questions').select('id,prompt,options,answer,kind,status,passage_label').eq('lesson_id', lid).eq('kind', 'mcq').order('position').order('id'))
      .then(d => setQs((d as Q[]).filter(q => (q.options || []).filter(Boolean).length >= 2 && q.answer !== null && (q.options || [])[q.answer!])))
      .catch(e => setErr(String(e.message || e)));
  }, [lid]);

  const toggle = (id: number) => setPick(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const add = () => {
    const items = (qs || []).filter(q => pick.has(q.id)).map(q => {
      const opts = (q.options || []).slice(0, 4);
      const right = opts[q.answer!];
      const options = opts.map(o => (o || '').trim()).filter(Boolean);
      return { cue: q.prompt.trim(), answers: [right.trim()], options } as TestItem;
    });
    onAdd(items);
  };

  return (
    <div className="kt-tool card stack">
      <div className="kt-panel-head">
        <h3 style={{ margin: 0 }}>Lấy từ ngân hàng câu hỏi</h3>
        <button className="icon-btn" onClick={onClose} aria-label="Đóng"><Icon name="close" size={15} /></button>
      </div>
      {err && <p className="msg err">{err}</p>}
      <label className="f">Bài giảng
        <select className="in" value={lid} onChange={e => setLid(e.target.value)} disabled={!lessons}>
          <option value="">{lessons ? '— Chọn bài giảng —' : 'Đang tải…'}</option>
          {(lessons || []).map(l => <option key={l.id} value={l.id}>{l.grade_id ? `Lớp ${String(l.grade_id).replace(/\D/g, '') || l.grade_id} · ` : ''}Unit {l.unit} · {l.title}</option>)}
        </select>
      </label>
      {lid && !qs && <p className="muted">Đang tải câu hỏi…</p>}
      {qs && !qs.length && <p className="muted">Bài này chưa có câu trắc nghiệm A–D.</p>}
      {qs && qs.length > 0 && (
        <>
          <div className="row">
            <button className="btn ghost small" onClick={() => setPick(new Set(qs.map(q => q.id)))}>Chọn tất cả ({qs.length})</button>
            {pick.size > 0 && <button className="btn ghost small" onClick={() => setPick(new Set())}>Bỏ chọn</button>}
          </div>
          <ul className="kt-bank">
            {qs.map(q => (
              <li key={q.id}>
                <label>
                  <input type="checkbox" checked={pick.has(q.id)} onChange={() => toggle(q.id)} />
                  <span><b>{q.prompt || '(không có đề)'}</b>{q.status === 'draft' && <span className="chip warn">nháp</span>}
                    <small>{(q.options || []).filter(Boolean).map((o, j) => <span key={j} className={j === q.answer ? 'right' : ''}>{LETTERS[j]}. {o}</span>)}</small>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="row">
        <button className="btn small" disabled={!pick.size} onClick={add}><Icon name="plus" size={14} />Thêm {pick.size || ''} câu đã chọn</button>
      </div>
    </div>
  );
}
