'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { CAT, type Lesson, type Question, type Vocab } from '@/lib/types';
import { LETTERS } from '@/lib/util';
import { Icon } from './Icon';

type AiQ = { category: string; points: number; prompt: string; options: string[]; answer: number; explanation: string; passage?: string | null };
const KINDS = ['vocab', 'ctx', 'form', 'gram', 'para', 'read', 'pron'];

/** AI gợi ý câu trắc nghiệm A–D; câu được lưu ở trạng thái nháp, giáo viên duyệt rồi mới vào trò chơi */
export function AiPanel({ lesson, gradeName, vocab, qs, onSaved, say }: { lesson: Lesson; gradeName: string; vocab: Vocab[]; qs: Question[]; onSaved: () => void; say: (t: string, k?: 'ok' | 'err') => void }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [count, setCount] = useState(10);
  const [levels, setLevels] = useState([1, 2, 3]);
  const [cats, setCats] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [out, setOut] = useState<AiQ[]>([]);
  const [keep, setKeep] = useState<boolean[]>([]);
  useEffect(() => { fetch('/api/ai/cau-hoi').then(r => r.json()).then(j => setEnabled(!!j.enabled)).catch(() => setEnabled(false)); }, []);

  const run = async () => {
    setBusy(true); setErr(''); setOut([]);
    try {
      const { data } = await sb.auth.getSession();
      const r = await fetch('/api/ai/cau-hoi', {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token || ''}` },
        body: JSON.stringify({ lesson: { title: lesson.title, unit: lesson.unit, grade: gradeName }, vocab: vocab.map(v => ({ word: v.word, meaning: v.meaning_vi || '' })), count, levels, cats, note, avoid: qs.map(q => q.prompt).filter(Boolean).slice(0, 40) }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || r.status);
      setOut(j.questions); setKeep(j.questions.map(() => true));
    } catch (e) { setErr(String((e as Error).message || e)); }
    setBusy(false);
  };
  const save = async () => {
    const start = qs.reduce((m, q) => Math.max(m, q.position), 0) + 1;
    const rows = out.filter((_, i) => keep[i]).map((q, i) => ({ lesson_id: lesson.id, position: start + i, kind: 'mcq', category: q.category, points: q.points, prompt: q.prompt, options: q.options, answer: q.answer, explanation: q.explanation, passage: q.passage || null, source: 'ai', status: 'draft' }));
    if (!rows.length) return;
    const { error } = await sb.from('questions').insert(rows);
    if (error) { setErr('Không lưu được: ' + error.message); return; }
    say(`Đã lưu ${rows.length} câu vào bản nháp. Duyệt từng câu ở bảng bên dưới.`, 'ok'); setOut([]); onSaved();
  };
  const tog = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);

  return (
    <section className="ai-panel">
      <h3><Icon name="sparkle" />AI gợi ý câu trắc nghiệm</h3>
      {enabled === false && <p style={{ margin: 0 }}>Chưa bật AI cho app này. Muốn dùng, thêm biến <code>ANTHROPIC_API_KEY</code> (khóa Claude API của thầy/cô) trong Vercel → Settings → Environment Variables rồi deploy lại.</p>}
      {enabled && <>
        <p className="small muted" style={{ margin: 0 }}>AI chỉ tạo câu A–D bám theo {vocab.length} từ vựng của bài, đoạn văn tối đa 25 từ. Câu tạo ra là bản nháp, chưa vào trò chơi cho tới khi thầy/cô duyệt.</p>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <label className="f">Số câu<select className="in" value={count} onChange={e => setCount(+e.target.value)}>{[5, 10, 15].map(n => <option key={n} value={n}>{n} câu</option>)}</select></label>
          <div className="stack" style={{ gap: 6 }}><b className="small">Mức</b><div className="row">{[1, 2, 3].map(l => <label key={l} className="row small" style={{ gap: 6 }}><input type="checkbox" checked={levels.includes(l)} onChange={() => setLevels(x => tog(x, l))} />Mức {l} ({l * 100}đ)</label>)}</div></div>
        </div>
        <div className="stack" style={{ gap: 6 }}><b className="small">Dạng câu (để trống = trộn đều)</b>
          <div className="row">{KINDS.map(k => <label key={k} className="row small" style={{ gap: 6 }}><input type="checkbox" checked={cats.includes(k)} onChange={() => setCats(x => tog(x, k))} />{CAT[k]}</label>)}</div></div>
        <label className="f">Yêu cầu thêm (không bắt buộc)<input className="in" value={note} onChange={e => setNote(e.target.value)} placeholder="Ví dụ: tập trung cấu trúc stop + V-ing, chủ đề ngày Tết" /></label>
        <div className="row"><button className="btn" onClick={run} disabled={busy || !levels.length}><Icon name="sparkle" size={18} />{busy ? 'AI đang soạn…' : 'Gợi ý câu hỏi'}</button>{err && <span className="msg err">{err}</span>}</div>
        {out.length > 0 && <div className="stack">
          {out.map((q, i) => <label key={i} className="ai-item">
            <input type="checkbox" checked={!!keep[i]} onChange={e => setKeep(k => k.map((x, j) => (j === i ? e.target.checked : x)))} aria-label={`Giữ câu ${i + 1}`} />
            <div>
              <div className="row small"><span className="chip">{CAT[q.category] || q.category}</span><span className="chip">{q.points} điểm</span></div>
              {q.passage && <p className="small muted" style={{ margin: '6px 0 0' }}>{q.passage}</p>}
              <b>{q.prompt}</b>
              <ol>{q.options.map((o, k) => <li key={k} className={k === q.answer ? 'right' : ''}>{LETTERS[k]}. {o}{k === q.answer && ' ✓'}</li>)}</ol>
              {q.explanation && <span className="small muted">{q.explanation}</span>}
            </div>
          </label>)}
          <div className="row"><button className="btn good" onClick={save} disabled={!keep.some(Boolean)}><Icon name="check" size={18} />Lưu {keep.filter(Boolean).length} câu vào bản nháp</button><button className="btn ghost" onClick={() => setOut([])}>Bỏ hết</button></div>
        </div>}
      </>}
    </section>
  );
}
