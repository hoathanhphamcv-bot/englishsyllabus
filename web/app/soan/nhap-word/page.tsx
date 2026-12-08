'use client';
/* Nhập giáo án từ file Word: đọc bảng từ vựng + câu trắc nghiệm A–D, giáo viên xem lại, chọn đáp án rồi lưu thành bài. */
import { PageHead } from '@/components/PageHead';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { sb, must } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { newLessonId } from '@/lib/util';
import { unitNames } from '@/lib/units';
import { readDocx, parseLesson, toRows, type DocLesson } from '@/lib/docx';
import type { Grade, Lesson } from '@/lib/types';
import { useMe } from '@/components/Auth';
import { Loading, Msg } from '@/components/ui';
import { Icon } from '@/components/Icon';

const LET = 'ABCD';
const KIND: Record<string, string> = { read: 'Đọc hiểu / điền vào đoạn văn', para: 'Câu đồng nghĩa', pron: 'Phát âm', ctx: 'Chọn đáp án đúng' };
const same = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() === b.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const blanks = (s: string) => s.split(/(\(\d+\)\s*_{2,}|_{3,})/).map((p, i) => /_{2,}/.test(p) ? <b key={i} className="imp-gap">{p.replace(/_+/, '______')}</b> : <span key={i}>{p}</span>);

export default function Page() {
  return <Suspense fallback={<main className="wrap page"><Loading /></main>}><ImportWord /></Suspense>;
}

function ImportWord() {
  const router = useRouter();
  const params = useSearchParams();
  const me = useMe();
  const { data, error } = useLoad(async () => {
    const [grades, lessons] = await Promise.all([
      must(sb.from('grades').select('*').order('sort_order').order('name')),
      must(sb.from('lessons').select('id,grade_id,unit,title,owner_id').order('unit')),
    ]);
    return { grades: grades as Grade[], lessons: lessons as Lesson[] };
  }, []);
  const [fname, setFname] = useState('');
  const [doc, setDoc] = useState<DocLesson | null>(null);
  const [ans, setAns] = useState<Record<string, number>>({});
  const [why, setWhy] = useState<Record<string, string>>({});
  const [skipV, setSkipV] = useState<Set<number>>(new Set());
  const [mode, setMode] = useState<'new' | 'old'>('new');
  const [f, setF] = useState({ grade_id: '', unit: 1, title: '', lesson: '' });
  const [msg, setMsg] = useState<{ t: string; k?: 'ok' | 'err' }>({ t: '' });
  const [busy, setBusy] = useState('');
  const [ai, setAi] = useState<boolean | null>(null);
  const [drag, setDrag] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => { fetch('/api/ai/cau-hoi').then(r => r.json()).then(j => setAi(!!j.enabled)).catch(() => setAi(false)); }, []);
  useEffect(() => { const b = params.get('bai'); if (b) { setMode('old'); setF(x => ({ ...x, lesson: b })); } }, [params]);

  const key = (si: number, qi: number) => `${si}-${qi}`;
  const all = useMemo(() => doc ? doc.sections.flatMap((s, si) => s.questions.map((q, qi) => ({ s, si, q, qi, k: key(si, qi) }))) : [], [doc]);
  const answerOf = (k: string, d: number | null) => (k in ans ? ans[k] : d);
  const missing = all.filter(x => answerOf(x.k, x.q.answer) == null);

  const open = async (file?: File) => {
    if (!file || !data) return;
    setMsg({ t: '' }); setDoc(null); setAns({}); setWhy({}); setSkipV(new Set());
    if (!/\.docx$/i.test(file.name)) { setMsg({ t: 'Hãy chọn file Word dạng .docx. File .doc cũ: mở bằng Word rồi Lưu thành (Save As) .docx.', k: 'err' }); return; }
    try {
      const d = parseLesson(readDocx(await file.arrayBuffer()), file.name);
      setFname(file.name); setDoc(d);
      // Đoán khối lớp theo tên Unit của sách Global Success
      const g = data.grades.find(g => d.unit && d.title && unitNames(g.curriculum, g.short)?.[d.unit - 1] && same(unitNames(g.curriculum, g.short)![d.unit - 1], d.title)) || data.grades.find(g => g.id === f.grade_id) || data.grades[0];
      const ex = g && d.unit ? data.lessons.find(l => l.grade_id === g.id && l.unit === d.unit && me?.canEdit(l.owner_id)) : undefined;
      setF(x => ({ ...x, grade_id: g?.id || '', unit: d.unit || 1, title: d.title || x.title, lesson: params.get('bai') || ex?.id || x.lesson }));
      if (!params.get('bai')) setMode('new');
      setTimeout(() => top.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (e) { setMsg({ t: String((e as Error).message || e), k: 'err' }); }
  };

  const runAi = async () => {
    if (!doc) return;
    setBusy('ai'); setMsg({ t: '' });
    try {
      const { data: s } = await sb.auth.getSession();
      const list = all.filter(x => answerOf(x.k, x.q.answer) == null).map((x, i) => ({ id: i, k: x.k, prompt: x.q.prompt, passage: x.q.passage, options: x.q.options }));
      const r = await fetch('/api/ai/dap-an', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${s.session?.access_token || ''}` }, body: JSON.stringify({ questions: list.map(({ k: _k, ...q }) => q) }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status);
      const na = { ...ans }, nw = { ...why };
      for (const a of j.answers as { id: number; answer: number; explanation: string }[]) { const it = list[a.id]; if (it) { na[it.k] = a.answer; nw[it.k] = a.explanation; } }
      setAns(na); setWhy(nw); setMsg({ t: `AI đã chọn đáp án cho ${j.answers.length} câu. Thầy/cô xem lại trước khi lưu nhé.`, k: 'ok' });
    } catch (e) { setMsg({ t: 'AI chưa chọn được: ' + String((e as Error).message || e), k: 'err' }); }
    setBusy('');
  };

  const save = async () => {
    if (!doc || !data) return;
    if (mode === 'new' && !f.title.trim()) { setMsg({ t: 'Hãy nhập tên bài.', k: 'err' }); return; }
    if (mode === 'old' && !f.lesson) { setMsg({ t: 'Hãy chọn bài để thêm vào.', k: 'err' }); return; }
    if (missing.length && !confirm(`Còn ${missing.length} câu chưa chọn đáp án. Các câu này sẽ lưu ở dạng nháp (học sinh chưa thấy), thầy/cô chọn đáp án sau trong trang Soạn bài. Lưu tiếp?`)) return;
    setBusy('save'); setMsg({ t: 'Đang lưu…' });
    try {
      let id = f.lesson;
      if (mode === 'new') {
        const g = data.grades.find(x => x.id === f.grade_id); const num = Number(g?.short);
        id = newLessonId();
        const { error: e } = await sb.from('lessons').insert({ id, grade_id: g?.id || null, grade: Number.isInteger(num) && num >= 1 && num <= 12 ? num : null, unit: f.unit, title: f.title.trim(), summary: '', published: true });
        if (e) throw new Error('Không tạo được bài: ' + e.message);
      }
      const [ev, eq] = await Promise.all([
        must(sb.from('vocab_items').select('word,position').eq('lesson_id', id)),
        must(sb.from('questions').select('position,worksheet_no').eq('lesson_id', id)),
      ]) as [{ word: string; position: number }[], { position: number; worksheet_no: number | null }[]];
      const have = new Set(ev.map(v => v.word.trim().toLowerCase()));
      const vPos = ev.reduce((m, v) => Math.max(m, v.position), 0);
      const vRows = doc.vocab.filter((v, i) => !skipV.has(i) && !have.has(v.word.trim().toLowerCase()))
        .map((v, i) => ({ lesson_id: id, position: vPos + i + 1, word: v.word, pos: v.pos, ipa: v.ipa, meaning_vi: v.meaning, example: v.example }));
      const qPos = eq.reduce((m, q) => Math.max(m, q.position), 0);
      const wStart = eq.reduce((m, q) => Math.max(m, q.worksheet_no || 0), 0) + 1;
      const rows = toRows(doc, wStart);
      const qRows = rows.map((r, i) => {
        const a = answerOf(all[i].k, r.answer);
        return { lesson_id: id, position: qPos + i + 1, kind: 'mcq', category: r.category, points: 200, prompt: r.prompt, options: r.options, answer: a ?? 0, explanation: why[all[i].k] || '',
          worksheet_no: r.worksheet_no, passage_label: r.passage_label, passage: r.passage, source: 'manual', status: a == null ? 'draft' : 'ready' };
      });
      if (vRows.length) { const { error: e } = await sb.from('vocab_items').insert(vRows); if (e) throw new Error('Không lưu được từ vựng: ' + e.message); }
      if (qRows.length) { const { error: e } = await sb.from('questions').insert(qRows); if (e) throw new Error('Không lưu được câu hỏi: ' + e.message); }
      setMsg({ t: `Đã lưu ${vRows.length} từ và ${qRows.length} câu hỏi.`, k: 'ok' });
      router.push(`/b/${id}`);
    } catch (e) { setMsg({ t: String((e as Error).message || e), k: 'err' }); setBusy(''); }
  };

  if (!data) return <main className="wrap page"><Loading /></main>;
  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  const { grades, lessons } = data;
  const nq = all.length;
  const dup = mode === 'new' && f.grade_id ? lessons.find(l => l.grade_id === f.grade_id && l.unit === f.unit) : undefined;

  return (
    <main className="wrap page stack" style={{ gap: 22 }}>
      <PageHead crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: 'Nhập từ Word' }]} title="Nhập bài học từ Word" icon="wordimp" tone="#2457c5"
        sub={<>Chọn file Word (.docx) có <b>bảng từ vựng</b> (cột Words, POS, IPA, Meaning) và <b>câu trắc nghiệm</b> dạng “Question 1. … A. … B. … C. … D. …”. App đọc file ngay trên máy, cho thầy/cô xem lại và chọn đáp án, rồi tạo thành bài học như các bài hiện có.</>} />

      <label className={'imp-drop' + (drag ? ' on' : '')} onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); open(e.dataTransfer.files?.[0]); }}>
        <Icon name="plan" size={34} />
        <b>{fname ? `Đã mở: ${fname}` : 'Kéo file Word vào đây'}</b>
        <span className="btn">{fname ? 'Chọn file khác' : 'Chọn file .docx'}</span>
        <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => { open(e.target.files?.[0]); e.target.value = ''; }} aria-label="Chọn file Word" />
      </label>
      <Msg text={msg.t} kind={msg.k} />

      {doc && <>
        <div ref={top} className="imp-sum card">
          <div className="row" style={{ gap: 18 }}>
            <span><b>{doc.vocab.length - skipV.size}</b> từ vựng</span>
            <span><b>{nq}</b> câu hỏi trong <b>{doc.sections.length}</b> bài tập</span>
            <span className={missing.length ? 'imp-warn' : 'imp-ok'}><b>{nq - missing.length}/{nq}</b> câu đã có đáp án</span>
          </div>
          {doc.warnings.length > 0 && <ul className="imp-warns">{doc.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
          {!doc.keyFound && nq > 0 && missing.length === nq && <p className="small muted" style={{ margin: '8px 0 0' }}>File không ghi đáp án. Bấm vào phương án đúng ở từng câu bên dưới{ai ? ', hoặc để AI chọn giúp rồi xem lại' : ''}. (Nếu trong Word gạch chân/tô màu đáp án đúng, hoặc có mục “Đáp án: 1.B 2.C…” ở cuối file, app sẽ tự nhận.)</p>}
        </div>

        <section className="card stack">
          <h2 style={{ margin: 0 }}>Lưu vào</h2>
          <div className="row" style={{ gap: 18 }}>
            <label className="row"><input type="radio" checked={mode === 'new'} onChange={() => setMode('new')} />Tạo bài mới</label>
            <label className="row"><input type="radio" checked={mode === 'old'} onChange={() => setMode('old')} />Thêm vào bài có sẵn</label>
          </div>
          {mode === 'new' ? <div className="g4">
            <label className="f">Khối lớp<select className="in" value={f.grade_id} onChange={e => setF({ ...f, grade_id: e.target.value })}>{grades.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
            <label className="f">Unit<input className="in" type="number" min={1} max={20} value={f.unit} onChange={e => setF({ ...f, unit: +e.target.value })} /></label>
            <label className="f" style={{ gridColumn: 'span 2' }}>Tên bài<input className="in" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
            {dup && <p className="full small imp-warn" style={{ margin: 0 }}>{grades.find(g => g.id === dup.grade_id)?.name} đã có bài Unit {dup.unit}: {dup.title}. Muốn gộp vào bài đó thì chọn “Thêm vào bài có sẵn”.</p>}
          </div> : <label className="f" style={{ maxWidth: 520 }}>Bài<select className="in" value={f.lesson} onChange={e => setF({ ...f, lesson: e.target.value })}>
            <option value="">— Chọn bài —</option>
            {grades.map(g => <optgroup key={g.id} label={g.name}>{lessons.filter(l => l.grade_id === g.id && me?.canEdit(l.owner_id)).map(l => <option key={l.id} value={l.id}>Unit {l.unit}: {l.title}</option>)}</optgroup>)}
          </select><span className="small muted">Từ đã có trong bài sẽ không thêm lại; câu hỏi được nối vào cuối phần bài tập.</span></label>}
        </section>

        {doc.vocab.length > 0 && <section className="stack" style={{ gap: 10 }}>
          <div className="sec-title"><h2>Từ vựng ({doc.vocab.length - skipV.size})</h2><span className="small muted">Bỏ chọn dòng không muốn lấy</span></div>
          <div className="scroll"><table className="t imp-vt"><thead><tr><th /><th>#</th><th>Từ</th><th>Loại</th><th>Phiên âm</th><th>Nghĩa</th></tr></thead>
            <tbody>{doc.vocab.map((v, i) => [
              v.group && v.group !== doc.vocab[i - 1]?.group ? <tr key={'g' + i} className="imp-grp"><td colSpan={6}>{v.group}</td></tr> : null,
              <tr key={i} className={skipV.has(i) ? 'off' : ''}>
                <td><input type="checkbox" checked={!skipV.has(i)} onChange={() => { const s = new Set(skipV); if (s.has(i)) s.delete(i); else s.add(i); setSkipV(s); }} aria-label={`Lấy từ ${v.word}`} /></td>
                <td className="n">{i + 1}</td><td><b>{v.word}</b></td><td>{v.pos}</td><td className="ipa">{v.ipa}</td><td>{v.meaning}</td>
              </tr>])}</tbody></table></div>
        </section>}

        {nq > 0 && <section className="stack" style={{ gap: 14 }}>
          <div className="sec-title"><h2>Bài tập ({nq} câu)</h2>
            {missing.length > 0 && <span className="small imp-warn">Còn {missing.length} câu chưa chọn đáp án</span>}</div>
          {ai && missing.length > 0 && <div className="row"><button className="btn soft" onClick={runAi} disabled={!!busy}><Icon name="ai" size={18} />{busy === 'ai' ? 'AI đang giải…' : `AI chọn đáp án cho ${missing.length} câu`}</button><span className="small muted">AI có thể sai — thầy/cô xem lại từng câu.</span></div>}
          {doc.sections.map((s, si) => (
            <div key={si} className="card imp-sec">
              <h3>{s.title || `Bài tập ${si + 1}`}{s.label ? ` · Đoạn ${s.label}` : ''} <span className="chip">{KIND[s.kind]}</span></h3>
              {s.instruction && <p className="imp-ins">{s.instruction}</p>}
              {s.subtitle && <p className="imp-sub">{s.subtitle}</p>}
              {s.kind === 'read' && <div className="imp-pass">{s.passage.map((p, i) => <p key={i}>{blanks(p)}</p>)}</div>}
              <ol className="imp-qs">{s.questions.map((q, qi) => {
                const k = key(si, qi); const a = answerOf(k, q.answer);
                return (
                  <li key={qi} className={a == null ? 'need' : ''}>
                    <p><b>Câu {q.no}.</b> {q.prompt ? blanks(q.prompt) : s.kind === 'read' ? <span className="muted">Chỗ trống ({q.no}) trong đoạn văn</span> : null}</p>
                    <div className="imp-opts">{q.options.map((o, oi) => (
                      <button key={oi} type="button" className={a === oi ? 'on' : ''} aria-pressed={a === oi} onClick={() => setAns({ ...ans, [k]: oi })}><b>{LET[oi]}.</b> {o}{a === oi && <Icon name="check" size={16} />}</button>))}</div>
                    {why[k] && <p className="small muted" style={{ margin: '6px 0 0' }}>AI: {why[k]}</p>}
                  </li>);
              })}</ol>
            </div>))}
        </section>}

        <div className="imp-bar">
          <span>{doc.vocab.length - skipV.size} từ · {nq} câu{missing.length ? ` · ${missing.length} câu chưa có đáp án (sẽ lưu nháp)` : ''}</span>
          <button className="btn" onClick={save} disabled={!!busy || (!nq && doc.vocab.length === skipV.size)}>{busy === 'save' ? 'Đang lưu…' : mode === 'new' ? 'Tạo bài học' : 'Thêm vào bài'}</button>
        </div>
      </>}
      {!doc && <p className="small muted">Mẫu file đọc được: phiếu “Vocabulary &amp; Practice” của trung tâm (bảng từ vựng + Practice exercise). Có thể <Link href="/soan">quay lại trang Soạn bài</Link>.</p>}
    </main>
  );
}
