'use client';
import { PageHead } from '@/components/PageHead';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { sb, must } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { LETTERS, letterToIndex, newLessonId, parseTable } from '@/lib/util';
import { CAT, KIND_LABEL, STAGES, type QKind, type Game, type Grade, type Lesson, type LessonPlan, type Question, type Template, type Vocab } from '@/lib/types';
import { Loading, Msg } from '@/components/ui';
import { GameBadge, Icon } from '@/components/Icon';
import { ShareDialog } from '@/components/Share';
import { VocabEditor } from '@/components/Editors';
import { AiPanel } from '@/components/Ai';
import { OwnerChip, loadNames, useMe } from '@/components/Auth';

type Say = (t: string, k?: 'ok' | 'err') => void;
type D = { lesson: Lesson; grades: Grade[]; vocab: Vocab[]; qs: Question[]; games: Game[]; templates: Template[]; plans: LessonPlan[]; names: Record<string, string> };
type TabKey = 'info' | 'vocab' | 'q' | 'games' | 'plans';

export default function LessonEditor() {
  const { id } = useParams<{ id: string }>();
  const { data, error, reload } = useLoad<D | { missing: true }>(async () => {
    const lesson = await must(sb.from('lessons').select('*').eq('id', id).maybeSingle()) as Lesson | null;
    if (!lesson) return { missing: true };
    const [grades, vocab, qs, games, templates, plans, names] = await Promise.all([
      must(sb.from('grades').select('*').order('sort_order')),
      must(sb.from('vocab_items').select('*').eq('lesson_id', id).order('position').order('id')),
      must(sb.from('questions').select('*').eq('lesson_id', id).order('position').order('id')),
      must(sb.from('games').select('*').eq('lesson_id', id).order('created_at')),
      must(sb.from('game_templates').select('*').order('sort_order')),
      sb.from('lesson_plans').select('*').eq('lesson_id', id).order('created_at').then(r => (r.error ? [] : r.data || [])),
      loadNames(),
    ]);
    return { lesson, grades, vocab, qs, games, templates, plans, names } as D;
  }, [id]);
  const params = useSearchParams();
  const me = useMe();
  const [tab, setTab] = useState<TabKey>('info');
  useEffect(() => { const t = params.get('tab'); if (t && ['info', 'vocab', 'q', 'games', 'plans'].includes(t)) setTab(t as TabKey); }, [params]);
  const [msg, setMsg] = useState<{ t: string; k?: 'ok' | 'err' }>({ t: '' });
  const say: Say = (t, k) => setMsg({ t, k });
  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  if (!data) return <main className="wrap page"><Loading /></main>;
  if ('missing' in data) return <main className="wrap page"><p className="empty">Không tìm thấy bài này. <Link href="/soan">Về trang soạn bài</Link></p></main>;
  const { lesson, grades, vocab, qs, games, templates, plans, names } = data;
  const canEdit = !!me?.canEdit(lesson.owner_id);
  const grade = grades.find(g => g.id === lesson.grade_id);
  const drafts = qs.filter(q => q.status === 'draft').length;
  const tabs = [['info', 'Thông tin', 'edit'], ['vocab', `Từ vựng (${vocab.length})`, 'book'], ['q', `Câu hỏi (${qs.length - drafts}${drafts ? ` + ${drafts} nháp` : ''})`, 'quiz'], ['games', `Trò chơi (${games.length})`, 'play'], ['plans', `Giáo án (${plans.length})`, 'plan']] as const;

  return (
    <main className="wrap page" style={{ ['--gc' as string]: grade?.color }}>
      <PageHead crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: grade?.name || 'Chưa xếp khối', href: grade ? `/k/${grade.id}` : undefined }, { label: `Unit ${lesson.unit}` }]}
        title={`Unit ${lesson.unit}: ${lesson.title}`} icon="bookpen" tone={grade?.color}
        sub={<OwnerChip owner={lesson.owner_id} names={names} />}
        right={<>
          <Link className="btn ghost small" href={`/in/phieu/${lesson.id}`}><Icon name="print" size={15} />In phiếu</Link>
          <Link className="btn ghost small" href={`/in/the/${lesson.id}`}><Icon name="flashcard" size={15} />In thẻ từ</Link>
          {canEdit && <Link className="btn ghost small" href={`/soan/nhap-word?bai=${lesson.id}`}><Icon name="wordimp" size={15} />Nhập thêm từ Word</Link>}
          <Link className="btn ghost small" href={`/b/${lesson.id}`}><Icon name="eye" size={15} />Xem trang bài</Link>
        </>}
        tabs={tabs.map(([k, l, ic]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); say(''); }}><Icon name={ic} size={16} />{l}</button>)} />
      <div style={{ height: 14 }} />
      <Msg text={msg.t} kind={msg.k} />
      {!canEdit && ['info', 'vocab', 'q'].includes(tab) && <p className="readonly-note"><Icon name="lock" size={18} />Bài này của {names[lesson.owner_id || ''] || 'giáo viên khác'} — thầy/cô chỉ xem được. Trò chơi và giáo án thì vẫn tạo được cho bài này.</p>}
      <fieldset className="ro" disabled={!canEdit}>
      {tab === 'info' && <InfoTab d={data} say={say} reload={reload} />}
      {tab === 'vocab' && <VocabTab lessonId={lesson.id} vocab={vocab} say={say} reload={reload} />}
      {tab === 'q' && <QuestionTab lesson={lesson} gradeName={grade?.name || ''} vocab={vocab} qs={qs} say={say} reload={reload} />}
      </fieldset>
      {tab === 'games' && <GamesTab lesson={lesson} games={games} templates={templates} names={names} say={say} reload={reload} />}
      {tab === 'plans' && <PlansTab lesson={lesson} plans={plans} names={names} say={say} reload={reload} />}
    </main>
  );
}

// ---------------- Thông tin bài ----------------
function InfoTab({ d, say, reload }: { d: D; say: Say; reload: () => void }) {
  const router = useRouter();
  const { lesson, grades } = d;
  const [f, setF] = useState({ grade_id: lesson.grade_id || '', unit: lesson.unit, title: lesson.title, summary: lesson.summary || '', tags: (lesson.topic_tags || []).join(', '), published: lesson.published });
  const save = async () => {
    if (!f.title.trim()) { say('Hãy nhập tên bài.', 'err'); return; }
    const g = grades.find(x => x.id === f.grade_id); const num = Number(g?.short);
    const { error } = await sb.from('lessons').update({
      grade_id: f.grade_id || null, grade: Number.isInteger(num) && num >= 1 && num <= 12 ? num : null, unit: f.unit, title: f.title.trim(), summary: f.summary.trim(),
      topic_tags: f.tags.split(',').map(s => s.trim()).filter(Boolean), published: f.published, updated_at: new Date().toISOString(),
    }).eq('id', lesson.id);
    if (error) say('Không lưu được: ' + error.message, 'err'); else { say('Đã lưu thông tin bài.', 'ok'); reload(); }
  };
  const duplicate = async () => {
    say('Đang nhân bản…');
    const nid = newLessonId();
    const { error: e1 } = await sb.from('lessons').insert({ id: nid, grade_id: lesson.grade_id, grade: (lesson as Lesson & { grade?: number }).grade ?? null, unit: lesson.unit, title: lesson.title + ' (bản sao)', summary: lesson.summary, topic_tags: lesson.topic_tags, published: false });
    if (e1) { say('Không nhân bản được: ' + e1.message, 'err'); return; }
    const strip = <T extends { id: unknown }>(rows: T[]) => rows.map(({ id: _id, ...r }) => ({ ...r, lesson_id: nid }));
    const res = await Promise.all([
      d.vocab.length ? sb.from('vocab_items').insert(strip(d.vocab).map(r => { const { created_at: _c, ...x } = r as typeof r & { created_at?: string }; return x; })) : Promise.resolve({ error: null }),
      d.qs.length ? sb.from('questions').insert(strip(d.qs).map(r => { const { created_at: _c, ...x } = r as typeof r & { created_at?: string }; return x; })) : Promise.resolve({ error: null }),
      d.games.length ? sb.from('games').insert(strip(d.games).map(r => { const { created_at: _c, updated_at: _u, ...x } = r as typeof r & { created_at?: string; updated_at?: string }; return x; })) : Promise.resolve({ error: null }),
    ]);
    const err = res.find(r => r.error)?.error;
    if (err) say('Đã tạo bài mới nhưng chép nội dung bị lỗi: ' + err.message, 'err'); else router.push(`/soan/bai/${nid}`);
  };
  const remove = async () => {
    if (!confirm(`Xóa bài “${lesson.title}” cùng ${d.vocab.length} từ, ${d.qs.length} câu hỏi và ${d.games.length} trò chơi? Không thể hoàn tác.`)) return;
    const { error } = await sb.from('lessons').delete().eq('id', lesson.id);
    if (error) say('Không xóa được: ' + error.message, 'err'); else router.push('/soan');
  };
  return (
    <form className="card stack" onSubmit={e => { e.preventDefault(); save(); }}>
      <div className="g4">
        <label className="f">Khối lớp<select className="in" value={f.grade_id} onChange={e => setF({ ...f, grade_id: e.target.value })}>{grades.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label className="f">Unit<input className="in" type="number" min={1} max={20} value={f.unit} onChange={e => setF({ ...f, unit: +e.target.value })} /></label>
        <label className="f" style={{ gridColumn: 'span 2' }}>Tên bài<input className="in" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
        <label className="f full">Mô tả ngắn<textarea className="in" rows={2} value={f.summary} onChange={e => setF({ ...f, summary: e.target.value })} /></label>
        <label className="f full">Chủ đề / từ khóa tìm kiếm (cách nhau bởi dấu phẩy)<input className="in" value={f.tags} onChange={e => setF({ ...f, tags: e.target.value })} placeholder="Tet, customs, family" /></label>
        <label className="row full" style={{ fontWeight: 600 }}><input type="checkbox" checked={f.published} onChange={e => setF({ ...f, published: e.target.checked })} />Hiện bài này cho học sinh</label>
      </div>
      <div className="row"><button className="btn" type="submit">Lưu thông tin</button><button className="btn ghost" type="button" onClick={duplicate}>Nhân bản bài</button><button className="btn danger" type="button" onClick={remove} style={{ marginLeft: 'auto' }}>Xóa bài</button></div>
    </form>
  );
}

// ---------------- Từ vựng ----------------
function VocabTab({ lessonId, vocab, say, reload }: { lessonId: string; vocab: Vocab[]; say: Say; reload: () => void }) {
  const [edit, setEdit] = useState<number | 'new' | null>(null);
  const [paste, setPaste] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const next = () => (vocab.at(-1)?.position ?? 0) + 1;
  const rows = parseTable(paste);
  const body = rows.length && /^(word|từ|tu|tu vung|từ vựng|new words?)$/i.test(rows[0][0] || '') ? rows.slice(1) : rows;
  const parsed = body.map(r => ({ word: r[0] || '', pos: r[1] || '', ipa: r[2] || '', meaning_vi: r[3] || '', example: r[4] || '', err: !r[0] ? 'Thiếu từ' : !r[3] ? 'Thiếu nghĩa' : '' }));
  const ok = parsed.filter(p => !p.err);

  const open = (v?: Vocab) => setEdit(v ? v.id : 'new');
  const del = async (v: Vocab) => { if (!confirm(`Xóa từ “${v.word}”?`)) return; const { error } = await sb.from('vocab_items').delete().eq('id', v.id); if (error) say(error.message, 'err'); else reload(); };
  const importRows = async () => {
    const start = next();
    const { error } = await sb.from('vocab_items').insert(ok.map((p, i) => ({ lesson_id: lessonId, position: start + i, word: p.word, pos: p.pos, ipa: p.ipa, meaning_vi: p.meaning_vi, example: p.example })));
    if (error) say('Không nhập được: ' + error.message, 'err'); else { say(`Đã thêm ${ok.length} từ.`, 'ok'); setPaste(''); setShowPaste(false); reload(); }
  };

  return (
    <div className="stack">
      <div className="row"><button className="btn" onClick={() => open()}>Thêm từ</button><button className="btn ghost" onClick={() => setShowPaste(s => !s)}>Dán từ Excel</button></div>
      {showPaste && <div className="card stack">
        <p style={{ margin: 0 }}>Chép các cột từ Excel / Google Sheets theo thứ tự: <b>Từ · Loại từ · Phiên âm · Nghĩa · Ví dụ</b> (2 cột cuối có thể để trống) rồi dán vào ô dưới.</p>
        <textarea className="in" rows={6} value={paste} onChange={e => setPaste(e.target.value)} placeholder={'Admire\tv.\t/ədˈmaɪr/\tNgưỡng mộ\nLongevity\tn.\t/lɑːnˈdʒevəti/\tSự trường thọ'} />
        {parsed.length > 0 && <>
          <div className="scroll"><table className="t"><thead><tr><th>Từ</th><th>Loại</th><th>Phiên âm</th><th>Nghĩa</th><th>Ví dụ</th><th>Kiểm tra</th></tr></thead>
            <tbody>{parsed.map((p, i) => <tr key={i} className={p.err ? 'bad' : ''}><td>{p.word}</td><td>{p.pos}</td><td>{p.ipa}</td><td>{p.meaning_vi}</td><td className="trunc">{p.example}</td><td>{p.err || 'OK'}</td></tr>)}</tbody></table></div>
          <div className="row"><button className="btn" disabled={!ok.length} onClick={importRows}>Lưu {ok.length} từ</button>{parsed.length > ok.length && <span className="muted">{parsed.length - ok.length} dòng lỗi sẽ bị bỏ qua</span>}</div>
        </>}
      </div>}
      {edit !== null && <VocabEditor key={String(edit)} lessonId={lessonId} v={edit === 'new' ? null : vocab.find(x => x.id === edit) || null} position={next()}
        onSaved={m => { say(m, 'ok'); setEdit(null); reload(); }} onCancel={() => setEdit(null)} />}
      {!vocab.length ? <p className="empty">Chưa có từ vựng. Bấm “Dán từ Excel” để nhập nhanh cả bảng.</p> :
        <div className="scroll"><table className="t"><thead><tr><th>#</th><th>Ảnh</th><th>Từ</th><th>Loại</th><th>Phiên âm</th><th>Nghĩa</th><th>Ví dụ</th><th /></tr></thead>
          <tbody>{vocab.map((v, i) => <tr key={v.id}><td className="n">{i + 1}</td><td>{v.image_url ? <img className="thumb" src={v.image_url} alt="" /> : v.emoji ? <span style={{ fontSize: 26 }}>{v.emoji}</span> : <span className="muted small">—</span>}</td><td><b>{v.word}</b>{v.video_url && <span className="muted" title="Có video"> <Icon name="play" size={14} /></span>}{v.audio_url && <span className="muted"> <Icon name="audio" size={14} /></span>}</td><td>{v.pos}</td><td>{v.ipa}</td><td>{v.meaning_vi}</td><td className="trunc">{v.example}</td>
            <td className="row" style={{ flexWrap: 'nowrap' }}><button className="btn ghost small" onClick={() => open(v)}>Sửa</button><button className="btn danger small" onClick={() => del(v)}>Xóa</button></td></tr>)}</tbody></table></div>}
    </div>
  );
}

// ---------------- Câu hỏi ----------------
type QDraft = { kind: QKind; category: string; points: number; position: number; prompt: string; options: string[]; answer: number; answer_text: string; explanation: string; worksheet_no: string; passage_label: string; passage: string };

function QuestionTab({ lesson, gradeName, vocab, qs, say, reload }: { lesson: Lesson; gradeName: string; vocab: Vocab[]; qs: Question[]; say: Say; reload: () => void }) {
  const lessonId = lesson.id;
  const [showAi, setShowAi] = useState(false);
  const draftIds = qs.filter(q => q.status === 'draft').map(q => q.id);
  const approve = async (ids: number[]) => { const { error } = await sb.from('questions').update({ status: 'ready' }).in('id', ids); if (error) say('Không duyệt được: ' + error.message, 'err'); else { say(`Đã duyệt ${ids.length} câu.`, 'ok'); reload(); } };
  const next = () => (qs.reduce((m, q) => Math.max(m, q.position), 0)) + 1;
  const blank = (): QDraft => ({ kind: 'mcq', category: 'vocab', points: 200, position: next(), prompt: '', options: ['', '', '', ''], answer: 0, answer_text: '', explanation: '', worksheet_no: '', passage_label: '', passage: '' });
  const [edit, setEdit] = useState<number | 'new' | null>(null);
  const [f, setF] = useState<QDraft>(blank);
  const [paste, setPaste] = useState('');
  const [showPaste, setShowPaste] = useState(false);

  const open = (q?: Question) => {
    setEdit(q ? q.id : 'new');
    // Mọi câu đều là trắc nghiệm A–D; câu cũ dạng khác được mở ra để đổi sang A–D
    setF(q ? { kind: 'mcq', category: q.category === 'speak' ? 'vocab' : q.category, points: q.points, position: q.position, prompt: q.prompt || '', options: [0, 1, 2, 3].map(i => q.options?.[i] || (i === 0 && q.kind === 'fill' ? q.answer_text?.split('|')[0].trim() || '' : '')), answer: q.kind === 'fill' ? 0 : q.answer ?? 0, answer_text: q.answer_text || '', explanation: q.explanation || '', worksheet_no: q.worksheet_no ? String(q.worksheet_no) : '', passage_label: q.passage_label || '', passage: q.passage || '' } : blank());
  };
  const save = async () => {
    const row = {
      kind: 'mcq' as const, category: f.category, points: f.points, position: f.position, prompt: f.prompt.trim(), explanation: f.explanation.trim(),
      worksheet_no: Number(f.worksheet_no) || null, passage_label: f.passage_label.trim() || null, passage: f.passage.trim() || null,
      options: f.options.map(o => o.trim()), answer: f.answer, answer_text: null,
    };
    if (!row.prompt && !row.passage) { say('Hãy nhập câu hỏi hoặc đoạn văn.', 'err'); return; }
    if (row.options.some(o => !o)) { say('Câu trắc nghiệm cần đủ 4 phương án A–D.', 'err'); return; }
    const { error } = edit === 'new' ? await sb.from('questions').insert({ ...row, lesson_id: lessonId }) : await sb.from('questions').update(row).eq('id', edit!);
    if (error) say('Không lưu được: ' + error.message, 'err'); else { say('Đã lưu câu hỏi.', 'ok'); setEdit(null); reload(); }
  };
  const del = async (q: Question) => { if (!confirm('Xóa câu hỏi này?')) return; const { error } = await sb.from('questions').delete().eq('id', q.id); if (error) say(error.message, 'err'); else reload(); };

  // Dán câu trắc nghiệm: Câu hỏi | A | B | C | D | Đáp án (A–D) | Giải thích | Điểm
  const rows = parseTable(paste);
  const body = rows.length && /^(câu hỏi|cau hoi|question|prompt)$/i.test(rows[0][0] || '') ? rows.slice(1) : rows;
  const parsed = body.map(r => {
    const ans = letterToIndex(r[5] || ''); const pts = Number(r[7]) || 200;
    const err = !r[0] ? 'Thiếu câu hỏi' : r.slice(1, 5).some(x => !x) ? 'Thiếu phương án' : ans === null ? 'Đáp án phải là A–D' : '';
    return { prompt: r[0] || '', options: r.slice(1, 5), answer: ans ?? 0, explanation: r[6] || '', points: [100, 200, 300].includes(pts) ? pts : 200, err };
  });
  const ok = parsed.filter(p => !p.err);
  const importRows = async () => {
    const start = next();
    const { error } = await sb.from('questions').insert(ok.map((p, i) => ({ lesson_id: lessonId, position: start + i, kind: 'mcq', category: 'vocab', points: p.points, prompt: p.prompt, options: p.options, answer: p.answer, explanation: p.explanation })));
    if (error) say('Không nhập được: ' + error.message, 'err'); else { say(`Đã thêm ${ok.length} câu hỏi.`, 'ok'); setPaste(''); setShowPaste(false); reload(); }
  };
  const legacy = qs.filter(q => q.kind !== 'mcq').length;

  return (
    <div className="stack">
      <div className="row"><button className="btn" onClick={() => open()}>Thêm câu hỏi</button><button className="btn ghost" onClick={() => setShowPaste(s => !s)}>Dán câu trắc nghiệm từ Excel</button>
        <button className="btn soft" onClick={() => setShowAi(s => !s)} aria-expanded={showAi}><Icon name="sparkle" size={18} />AI gợi ý</button>
        {draftIds.length > 0 && <button className="btn good" onClick={() => approve(draftIds)}><Icon name="check" size={18} />Duyệt tất cả {draftIds.length} câu nháp</button>}
        <span className="muted small" style={{ marginLeft: 'auto' }}>Mọi câu hỏi đều là trắc nghiệm A–B–C–D.</span></div>
      {showAi && <AiPanel lesson={lesson} gradeName={gradeName} vocab={vocab} qs={qs} onSaved={reload} say={say} />}
      {legacy > 0 && <Msg text={`Có ${legacy} câu chưa phải trắc nghiệm A–D nên sẽ không xuất hiện trong trò chơi. Bấm “Sửa” ở câu đó để đổi sang 4 phương án.`} kind="err" />}
      {showPaste && <div className="card stack">
        <p style={{ margin: 0 }}>Các cột theo thứ tự: <b>Câu hỏi · A · B · C · D · Đáp án (A–D) · Giải thích · Điểm</b>. Dùng ______ cho chỗ trống. Điểm để trống thì tính 200.</p>
        <textarea className="in" rows={6} value={paste} onChange={e => setPaste(e.target.value)} />
        {parsed.length > 0 && <>
          <div className="scroll"><table className="t"><thead><tr><th>Câu hỏi</th><th>Phương án</th><th>Đáp án</th><th>Điểm</th><th>Kiểm tra</th></tr></thead>
            <tbody>{parsed.map((p, i) => <tr key={i} className={p.err ? 'bad' : ''}><td className="trunc">{p.prompt}</td><td className="trunc">{p.options.join(' / ')}</td><td>{LETTERS[p.answer]}</td><td>{p.points}</td><td>{p.err || 'OK'}</td></tr>)}</tbody></table></div>
          <div className="row"><button className="btn" disabled={!ok.length} onClick={importRows}>Lưu {ok.length} câu</button>{parsed.length > ok.length && <span className="muted">{parsed.length - ok.length} dòng lỗi sẽ bị bỏ qua</span>}</div>
        </>}
      </div>}
      {edit !== null && <form className="card stack" onSubmit={e => { e.preventDefault(); save(); }}>
        <h3>{edit === 'new' ? 'Thêm câu hỏi' : 'Sửa câu hỏi'}</h3>
        <div className="g4">
          <label className="f">Nhóm<select className="in" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{Object.entries(CAT).filter(([k]) => k !== 'speak').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="f">Điểm<select className="in" value={f.points} onChange={e => setF({ ...f, points: +e.target.value })}>{[100, 200, 300].map(p => <option key={p}>{p}</option>)}</select></label>
          <label className="f">Thứ tự<input className="in" type="number" min={0} value={f.position} onChange={e => setF({ ...f, position: +e.target.value })} /></label>
          <label className="f full">Câu hỏi (dùng ______ cho chỗ trống)<textarea className="in" rows={2} value={f.prompt} onChange={e => setF({ ...f, prompt: e.target.value })} autoFocus /></label>
          <div className="full stack" style={{ gap: 8 }}>
            {f.options.map((o, i) => <label key={i} className="row" style={{ flexWrap: 'nowrap' }}><input type="radio" name="ans" checked={f.answer === i} onChange={() => setF({ ...f, answer: i })} aria-label={`Đáp án đúng là ${LETTERS[i]}`} /><b>{LETTERS[i]}</b>
              <input className="in" value={o} onChange={e => setF({ ...f, options: f.options.map((x, j) => (j === i ? e.target.value : x)) })} placeholder={`Phương án ${LETTERS[i]}`} /></label>)}
            <span className="small muted">Chọn nút tròn cạnh phương án đúng.</span></div>
          <label className="f full">Giải thích (hiện sau khi trả lời)<textarea className="in" rows={2} value={f.explanation} onChange={e => setF({ ...f, explanation: e.target.value })} /></label>
          <label className="f">Số câu trong phiếu<input className="in" type="number" min={1} value={f.worksheet_no} onChange={e => setF({ ...f, worksheet_no: e.target.value })} /></label>
          <label className="f">Nhãn đoạn văn<input className="in" value={f.passage_label} onChange={e => setF({ ...f, passage_label: e.target.value })} placeholder="A" /></label>
          <label className="f full">Đoạn văn (câu đọc hiểu; ghi chỗ trống dạng (29) ______)<textarea className="in" rows={3} value={f.passage} onChange={e => setF({ ...f, passage: e.target.value })} /></label>
        </div>
        <div className="row"><button className="btn" type="submit">Lưu câu hỏi</button><button className="btn ghost" type="button" onClick={() => setEdit(null)}>Hủy</button></div>
      </form>}
      {!qs.length ? <p className="empty">Chưa có câu hỏi.</p> :
        <div className="scroll"><table className="t"><thead><tr><th>#</th><th>Nhóm</th><th className="n">Điểm</th><th>Nội dung</th><th>Đáp án</th><th /></tr></thead>
          <tbody>{qs.map(q => <tr key={q.id} className={q.kind !== 'mcq' ? 'bad' : q.status === 'draft' ? 'draft' : ''}>
            <td className="n">{q.worksheet_no ? `Câu ${q.worksheet_no}` : q.position}</td><td>{CAT[q.category] || q.category}</td><td className="n">{q.points}</td>
            <td><div className="trunc" title={q.prompt || q.passage || ''}>{q.prompt || `Đoạn văn ${q.passage_label || ''}: ${q.passage || ''}`}</div></td>
            <td>{q.kind !== 'mcq' ? <span className="chip">{KIND_LABEL[q.kind]} – cần đổi sang A–D</span> : q.answer != null ? `${LETTERS[q.answer]}. ${q.options?.[q.answer] || ''}` : ''}</td>
            <td className="row" style={{ flexWrap: 'nowrap' }}>{q.status === 'draft' && <><span className="chip warn">{q.source === 'ai' ? 'Nháp AI' : 'Nháp'}</span><button className="btn good small" onClick={() => approve([q.id])}>Duyệt</button></>}<button className="btn ghost small" onClick={() => open(q)}>Sửa</button><button className="btn danger small" onClick={() => del(q)}>Xóa</button></td>
          </tr>)}</tbody></table></div>}
    </div>
  );
}

// ---------------- Trò chơi của bài ----------------
function GamesTab({ lesson, games, templates, names, say, reload }: { lesson: Lesson; games: Game[]; templates: Template[]; names: Record<string, string>; say: Say; reload: () => void }) {
  const me = useMe();
  const [share, setShare] = useState<Game | null>(null);
  const del = async (g: Game) => { if (!confirm(`Xóa trò chơi “${g.title}”? Kết quả các trận đã chơi vẫn được giữ.`)) return; const { error } = await sb.from('games').delete().eq('id', g.id); if (error) say(error.message, 'err'); else reload(); };
  return (
    <div className="stack">
      <div className="row"><Link className="btn" href={`/soan/bai/${lesson.id}/tro-choi/moi`}><Icon name="plus" size={18} />Tạo trò chơi</Link></div>
      {!games.length ? <p className="empty">Bài này chưa có trò chơi.</p> :
        <div className="grid wide">{games.map(g => (
          <div key={g.id} className="game-card">
            <div className="head"><GameBadge tpl={g.template_key} />
              <div><h3>{g.title}</h3><span className="small muted">{templates.find(t => t.key === g.template_key)?.name || g.template_key}{!g.published && ' · đang ẩn'}</span></div>
              {g.is_favorite && <span className="star">★</span>}</div>
            <div className="row"><OwnerChip owner={g.owner_id} names={names} /><span className="chip">{g.players}</span><span className="chip">{g.duration}</span>{g.practice && <span className="chip ok">Đang mở tự luyện</span>}</div>
            <div className="row">{me?.canEdit(g.owner_id) && g.template_key !== 'html' && <Link className="btn small" href={`/soan/bai/${lesson.id}/tro-choi/${g.id}`}><Icon name="edit" size={16} />Sửa</Link>}<Link className="btn ghost small" href={`/play/${g.id}`}>Chơi thử</Link>
              {me?.canEdit(g.owner_id) && g.template_key !== 'html' && <button className="btn ghost small" onClick={() => setShare(g)}><Icon name="share" size={16} />Chia sẻ</button>}{me?.canEdit(g.owner_id) && <button className="btn danger small" onClick={() => del(g)}>Xóa</button>}</div>
          </div>))}</div>}
      <ShareDialog game={share} open={!!share} onClose={() => setShare(null)} onChanged={reload} />
    </div>
  );
}

// ---------------- Giáo án ----------------
function PlansTab({ lesson, plans, names, say, reload }: { lesson: Lesson; plans: LessonPlan[]; names: Record<string, string>; say: Say; reload: () => void }) {
  const me = useMe();
  const dup = async (p: LessonPlan) => {
    const { id: _i, created_at: _c, updated_at: _u, owner_id: _o, ...rest } = p;
    const { error } = await sb.from('lesson_plans').insert({ ...rest, title: p.title + ' (bản sao)' });
    if (error) say('Không nhân bản được: ' + error.message, 'err'); else { say('Đã nhân bản giáo án.', 'ok'); reload(); }
  };
  const del = async (p: LessonPlan) => {
    if (!confirm(`Xóa giáo án “${p.title}”?`)) return;
    const { error } = await sb.from('lesson_plans').delete().eq('id', p.id);
    if (error) say(error.message, 'err'); else reload();
  };
  return (
    <div className="stack">
      <div className="row"><Link className="btn" href={`/soan/bai/${lesson.id}/giao-an/moi`}><Icon name="plus" size={18} />Soạn giáo án mới</Link>
        <span className="muted small">Mỗi giáo án gồm 5 bước Warm-up → Presentation → Practice → Production → Wrap-up, gắn được trò chơi vào từng bước.</span></div>
      {!plans.length ? <p className="empty">Bài này chưa có giáo án. Bấm “Soạn giáo án mới” để bắt đầu từ mẫu 45 phút.</p> :
        <div className="grid wide">{plans.map(p => {
          const sum = p.steps.reduce((s, x) => s + (Number(x.minutes) || 0), 0);
          return <div key={p.id} className="plan-card">
            <div><h3>{p.title}</h3><OwnerChip owner={p.owner_id} names={names} /> <span className="small muted">{p.class_name ? `Lớp ${p.class_name} · ` : ''}{sum} / {p.minutes} phút · {p.steps.filter(s => s.game_id).length} trò chơi</span></div>
            <div className="plan-bar" aria-hidden="true">{p.steps.map((s, i) => <i key={i} className={`st-${s.stage}`} style={{ width: `${(Number(s.minutes) || 0) / Math.max(sum, 1) * 100}%`, background: 'var(--sc)' }} />)}</div>
            <div className="row">
              <Link className="btn small" href={`/day/${p.id}`}><Icon name="teach" size={16} />Dạy</Link>
              {me?.canEdit(p.owner_id) && <Link className="btn ghost small" href={`/soan/bai/${lesson.id}/giao-an/${p.id}`}><Icon name="edit" size={16} />Sửa</Link>}
              <Link className="btn ghost small" href={`/in/giao-an/${p.id}`}><Icon name="print" size={16} />In</Link>
              <button className="btn ghost small" onClick={() => dup(p)}><Icon name="copy" size={16} />Nhân bản</button>
              {me?.canEdit(p.owner_id) && <button className="btn danger small" onClick={() => del(p)}>Xóa</button>}
            </div>
          </div>;
        })}</div>}
      <div className="plan-legend">{STAGES.map(s => <span key={s.key} className={`st-${s.key}`}><i style={{ background: 'var(--sc)' }} />{s.name}</span>)}</div>
    </div>
  );
}
