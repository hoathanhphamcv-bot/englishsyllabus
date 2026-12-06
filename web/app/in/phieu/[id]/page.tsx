'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { sb, must, configured } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { CAT, type Grade, type Lesson, type Question } from '@/lib/types';
import { LETTERS, plainBlank, rng, shuffleWith } from '@/lib/util';
import { Icon } from '@/components/Icon';
import { NotConfigured } from '@/components/ui';

type PQ = { q: Question; options: string[]; answer: number };
const LEVEL = { 100: 'Mức 1 · Nhận biết', 200: 'Mức 2 · Thông hiểu', 300: 'Mức 3 · Vận dụng' } as Record<number, string>;
const keep = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch { /* bộ nhớ trình duyệt bị chặn */ } return v || ''; };

/** Chọn n câu chia đều các mức, xếp từ dễ đến khó, theo hạt giống cố định */
function pick(qs: Question[], n: number, r: () => number) {
  const lv = [...new Set(qs.map(q => q.points))].sort((a, b) => a - b);
  const pools = lv.map(p => shuffleWith(qs.filter(q => q.points === p), r));
  if (!n || n >= qs.length) return pools.flat();
  const take = lv.map(() => 0);
  for (let left = n; left > 0;) { let moved = false; for (let i = 0; i < lv.length && left > 0; i++) if (take[i] < pools[i].length) { take[i]++; left--; moved = true; } if (!moved) break; }
  return pools.flatMap((p, i) => p.slice(0, take[i]));
}

/** In phiếu trắc nghiệm A–D: chọn số câu, mức, đề A/B (trộn câu + phương án), trang đáp án riêng */
export default function PrintWorksheet() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useLoad(async () => {
    const lesson = await must(sb.from('lessons').select('*').eq('id', id).maybeSingle()) as Lesson | null;
    if (!lesson) return null;
    const [grade, qs] = await Promise.all([
      lesson.grade_id ? must(sb.from('grades').select('*').eq('id', lesson.grade_id).maybeSingle()) : Promise.resolve(null),
      must(sb.from('questions').select('*').eq('lesson_id', id).eq('kind', 'mcq').neq('status', 'draft').order('position').order('id')),
    ]);
    return { lesson, grade: grade as Grade | null, qs: (qs as Question[]).filter(q => q.status !== 'draft' && q.options?.length === 4 && q.answer != null) };
  }, [id]);
  const [n, setN] = useState(20);
  const [levels, setLevels] = useState([100, 200, 300]);
  const [two, setTwo] = useState(true);
  const [mix, setMix] = useState(true);
  const [keys, setKeys] = useState(true);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const [school, setSchool] = useState(() => keep('phieu-truong'));
  const [title, setTitle] = useState('');
  const [mins, setMins] = useState(15);

  const sets = useMemo(() => {
    if (!data) return [];
    const r = rng(seed);
    const base: PQ[] = pick(data.qs.filter(q => levels.includes(q.points)), n, r).map(q => ({ q, options: q.options!, answer: q.answer! }));
    const out = [{ code: 'A', list: base }];
    if (two) out.push({ code: 'B', list: shuffleWith(base, r).map(x => {
      if (!mix) return x;
      const order = shuffleWith([0, 1, 2, 3], r);
      return { q: x.q, options: order.map(k => x.options[k]), answer: order.indexOf(x.answer) };
    }) });
    return out;
  }, [data, n, levels, two, mix, seed]);

  if (!configured) return <main className="wrap page"><NotConfigured /></main>;
  if (error) return <main className="wrap page"><p className="empty">{error}</p></main>;
  if (data === null) return <main className="wrap page"><p className="empty">Không tìm thấy bài này.</p></main>;
  if (!data) return <main className="wrap page"><p className="muted">Đang tải câu hỏi…</p></main>;
  const { lesson, grade, qs } = data;
  const heading = title || `Phiếu trắc nghiệm Unit ${lesson.unit}: ${lesson.title}`;
  const available = qs.filter(q => levels.includes(q.points)).length;
  const tog = (p: number) => setLevels(l => (l.includes(p) ? l.filter(x => x !== p) : [...l, p]));
  const optClass = (o: string[]) => { const m = Math.max(...o.map(x => x.length)); return m > 34 ? 'op one' : m > 16 ? 'op two' : 'op'; };

  return (
    <>
      <div className="print-ui">
        <div className="wrap">
          <div className="row between"><div className="row"><Link className="btn ghost small" href={`/b/${lesson.id}`}>← Về bài</Link><h2 style={{ margin: 0 }}>In phiếu trắc nghiệm</h2></div>
            <div className="row"><button className="btn ghost" onClick={() => setSeed(Math.floor(Math.random() * 1e9))}><Icon name="reset" size={18} />Trộn đề khác</button>
              <button className="btn" onClick={() => window.print()}><Icon name="print" size={18} />In / Lưu PDF</button></div></div>
          <div className="opts">
            <label className="f">Số câu<select className="in" value={n} onChange={e => setN(+e.target.value)}>{[10, 15, 20, 25, 30, 40].map(x => <option key={x} value={x}>{x} câu</option>)}<option value={0}>Tất cả ({available})</option></select></label>
            <label className="f">Thời gian làm bài<select className="in" value={mins} onChange={e => setMins(+e.target.value)}>{[10, 15, 20, 30, 45].map(x => <option key={x} value={x}>{x} phút</option>)}</select></label>
            {[100, 200, 300].map(p => <label key={p} className="chk"><input type="checkbox" checked={levels.includes(p)} onChange={() => tog(p)} />{LEVEL[p]}</label>)}
            <label className="chk"><input type="checkbox" checked={two} onChange={e => setTwo(e.target.checked)} />2 đề (A và B)</label>
            {two && <label className="chk"><input type="checkbox" checked={mix} onChange={e => setMix(e.target.checked)} />Đề B trộn cả phương án</label>}
            <label className="chk"><input type="checkbox" checked={keys} onChange={e => setKeys(e.target.checked)} />Trang đáp án</label>
          </div>
          <div className="opts">
            <label className="f" style={{ flex: 1 }}>Tên trường / tổ<input className="in" value={school} onChange={e => { setSchool(e.target.value); keep('phieu-truong', e.target.value); }} placeholder="Trường THCS …" /></label>
            <label className="f" style={{ flex: 2 }}>Tiêu đề phiếu<input className="in" value={title} onChange={e => setTitle(e.target.value)} placeholder={heading} /></label>
          </div>
          <span className="small muted">{sets[0]?.list.length || 0} câu · chia đều các mức đã chọn, xếp từ dễ đến khó ở đề A. Mẹo khi in: chọn khổ A4, lề “Không”, bật “Đồ họa nền”.</span>
        </div>
      </div>

      <div className="papers">
        {!sets[0]?.list.length && <p className="empty no-print" style={{ maxWidth: 600 }}>Không có câu trắc nghiệm nào ở mức đã chọn.</p>}
        {sets.map(set => set.list.length > 0 && (
          <article key={set.code} className="paper">
            <div className="ph"><span><b>{school || 'Trường ……………………………'}</b><br />{grade?.name} · {grade?.curriculum}</span><span style={{ textAlign: 'right' }}>Thời gian: {mins} phút<br />{two && <span className="tag">ĐỀ {set.code}</span>}</span></div>
            <h1>{heading}</h1>
            <p className="sub">Khoanh tròn chữ cái A, B, C hoặc D trước đáp án đúng.</p>
            <div className="fill"><span>Họ và tên:</span><span style={{ flex: '0 0 35mm' }}>Lớp:</span><span style={{ flex: '0 0 30mm' }}>Điểm:</span></div>
            <ol className="qs">
              {set.list.map((x, k) => <li key={x.q.id}>
                {x.q.passage && <p className="psg">{plainBlank(x.q.passage)}</p>}
                <div className="qt"><b>Câu {k + 1}.</b><span>{x.q.prompt ? x.q.prompt : 'Chọn đáp án đúng cho chỗ trống trong đoạn văn trên.'}</span></div>
                <div className={optClass(x.options)}>{x.options.map((o, j) => <span key={j}><b>{LETTERS[j]}.</b> {o}</span>)}</div>
              </li>)}
            </ol>
            <p className="foot">English Syllabus · {grade?.name} Unit {lesson.unit}{two ? ` · Đề ${set.code}` : ''}</p>
          </article>))}
        {keys && sets[0]?.list.length > 0 && (
          <article className="paper">
            <h1>Đáp án · {heading}</h1>
            {sets.map(set => <div key={set.code}>
              {two && <h3>Đề {set.code}</h3>}
              <div className="keys">{set.list.map((x, k) => <span key={k}><b>{k + 1}.</b> {LETTERS[x.answer]}</span>)}</div>
            </div>)}
            <h3>Giải thích (theo đề A)</h3>
            <ol className="qs">{sets[0].list.map((x, k) => <li key={k}><div className="qt"><b>{k + 1}.</b><span>{LETTERS[x.answer]}. {x.options[x.answer]} — {x.q.explanation || CAT[x.q.category] || ''}</span></div></li>)}</ol>
          </article>)}
      </div>
    </>
  );
}
