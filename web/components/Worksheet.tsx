'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Question, Vocab } from '@/lib/types';
import { speak } from '@/game/core';
import { Icon } from './Icon';
import { QuestionEditor, VocabEditor } from './Editors';

/** Chế độ sửa ngay trên trang bài (chỉ giáo viên) */
export type EditCtx = { lessonId: string; onSaved: (msg: string, kind?: 'ok' | 'err') => void };

const LET = 'ABCD';

/** Băng tiêu đề kiểu phiếu: "UNIT 5: …" + "VOCABULARY & PRACTICE" */
export function UnitBanner({ unit, title, sub = 'Vocabulary & Practice' }: { unit: number | string; title: string; sub?: string }) {
  return (
    <div className="ws-banner">
      <span className="ws-badge" aria-hidden="true"><Icon name="book" size={40} /></span>
      <div className="ws-pills">
        <span className="ws-pill top">Unit {unit}: {title}</span>
        <span className="ws-pill bottom">{sub}</span>
      </div>
    </div>
  );
}

/** Nhóm từ theo loại từ để có dòng tiêu đề như phiếu (VERBS…, NOUNS…) */
function family(pos: string | null) {
  const p = (pos || '').toLowerCase().trim();
  if (/^phr\.?\s*v|^v/.test(p)) return 'Verbs & verb phrases';
  if (/^n/.test(p)) return 'Nouns & noun phrases';
  if (/^adj/.test(p)) return 'Adjectives';
  if (/^adv/.test(p)) return 'Adverbs';
  return 'Other words & phrases';
}

export function VocabTable({ vocab, edit }: { vocab: Vocab[]; edit?: EditCtx }) {
  const [open, setOpen] = useState<number | 'new' | null>(null);
  const done = (m: string, k?: 'ok' | 'err') => { setOpen(null); edit?.onSaved(m, k); };
  const nextPos = vocab.reduce((m, v) => Math.max(m, v.position), 0) + 1;
  const [zoom, setZoom] = useState<Vocab | null>(null);
  const groups = useMemo(() => {
    const m = new Map<string, Vocab[]>();
    for (const v of vocab) { const f = family(v.pos); m.set(f, [...(m.get(f) || []), v]); }
    return [...m.entries()];
  }, [vocab]);
  let n = 0;
  return (
    <>
    <div className="scroll">
      <table className={'ws-table' + (edit ? ' editing' : '')}>
        <colgroup><col style={{ width: 56 }} /><col /><col style={{ width: 90 }} /><col /><col /></colgroup>
        <thead><tr><th>STT</th><th>Words</th><th>POS</th><th>IPA</th><th>Meaning</th></tr></thead>
        <tbody>
          {groups.map(([g, list]) => [
            <tr key={g} className="grp"><td colSpan={5}>{g}</td></tr>,
            ...list.map(v => { n += 1; if (edit && open === v.id) return (
              <tr key={v.id} className="ed-row"><td colSpan={5}><VocabEditor compact lessonId={edit.lessonId} v={v} position={v.position} onSaved={done} onCancel={() => setOpen(null)} /></td></tr>);
              return (
              <tr key={v.id} {...(edit ? { className: 'ed-click', onClick: () => setOpen(v.id), title: 'Bấm để sửa từ này' } : {})}>
                <td className="c">{n}</td>
                <td>
                  <span className="ws-word">
                    {v.image_url || v.video_url ? <button className="ws-thumb" onClick={e => { e.stopPropagation(); setZoom(v); }} aria-label={`Phóng to hình ${v.word}`} title="Bấm để phóng to">
                      {v.image_url ? <img src={v.image_url} alt="" /> : <video src={v.video_url!} muted playsInline preload="metadata" />}
                      {v.video_url && <span className="ws-thumb-play" aria-hidden="true"><Icon name="play" size={12} /></span>}</button> : null}
                    {!v.image_url && v.emoji ? <span className="ws-emo">{v.emoji}</span> : null}
                    <b>{v.word}</b>
                    <button className="ws-say" onClick={e => { e.stopPropagation(); speak(v.word, v.audio_url || undefined); }} aria-label={`Nghe ${v.word}`} title="Nghe đọc"><Icon name="audio" size={16} /></button>
                  </span>
                </td>
                <td className="c">{v.pos}</td>
                <td className="ipa">{v.ipa}</td>
                <td>{v.meaning_vi}{edit && <span className="ed-pen" aria-hidden="true"><Icon name="edit" size={16} /></span>}</td>
              </tr>); }),
          ])}
        </tbody>
      </table>
    </div>
    <Zoom v={zoom} list={vocab.filter(x => x.image_url || x.video_url)} onPick={setZoom} />
    {edit && (open === 'new'
      ? <VocabEditor lessonId={edit.lessonId} v={null} position={nextPos} onSaved={done} onCancel={() => setOpen(null)} />
      : <button className="btn ghost ed-add" onClick={() => setOpen('new')}><Icon name="plus" size={18} />Thêm từ</button>)}
    </>
  );
}

/** Xem ảnh/video của từ phóng to; ←/→ để xem từ kế tiếp, Esc hoặc bấm ra ngoài để đóng */
function Zoom({ v, list, onPick }: { v: Vocab | null; list: Vocab[]; onPick: (v: Vocab | null) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (v && !d.open) d.showModal(); else if (!v && d.open) d.close(); }, [v]);
  const i = v ? list.findIndex(x => x.id === v.id) : -1;
  const go = (d: number) => { if (list.length > 1 && i >= 0) onPick(list[(i + d + list.length) % list.length]); };
  return (
    <dialog ref={ref} className="zoom" onClose={() => onPick(null)} onClick={e => { if (e.target === ref.current) onPick(null); }}
      onKeyDown={e => { if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); }}>
      {v && <div className="zoom-body">
        <button className="zoom-x" onClick={() => onPick(null)} aria-label="Đóng">×</button>
        {v.video_url ? <video key={v.video_url} src={v.video_url} poster={v.image_url || undefined} autoPlay muted loop playsInline controls />
          : <img src={v.image_url!} alt={v.word} />}
        <div className="zoom-cap">
          <b>{v.word}</b>{v.pos && <span className="zoom-pos">{v.pos}</span>}{v.ipa && <span className="ipa">{v.ipa}</span>}
          <button className="ws-say" onClick={() => speak(v.word, v.audio_url || undefined)} aria-label={`Nghe ${v.word}`}><Icon name="audio" size={18} /></button>
          <span className="zoom-vi">{v.meaning_vi}</span>
        </div>
        {list.length > 1 && <><button className="zoom-nav l" onClick={() => go(-1)} aria-label="Từ trước">‹</button><button className="zoom-nav r" onClick={() => go(1)} aria-label="Từ sau">›</button>
          <span className="zoom-n">{i + 1}/{list.length}</span></>}
      </div>}
    </dialog>
  );
}

/** Câu nhập từ Word mà chưa chọn đáp án (lưu nháp, đáp án tạm = A) */
const blankQ = (q: Question) => q.status === 'draft' && q.source !== 'ai';

type Ex = { key: string; items: Question[] };

const TITLE: Record<string, string> = {
  sent: 'Choose the best answer A, B, C or D to complete each sentence.',
  para: 'Choose the sentence that is closest in meaning to the given sentence.',
  read: 'Read the passage and choose the best answer A, B, C or D for each blank.',
  pron: 'Choose the word that is different from the others. Circle A, B, C or D.',
  vocab: 'Choose the correct word or meaning. Circle A, B, C or D.',
  listen: 'Listen and choose the best answer A, B, C or D.',
};
const keyOf = (q: Question) => q.passage_label ? 'read:' + q.passage_label : ['gram', 'ctx', 'form'].includes(q.category) ? 'sent' : q.category;
const kindOf = (key: string) => key.startsWith('read:') ? 'read' : key;

/** Gom các câu liên tiếp cùng dạng thành một bài tập, giữ thứ tự trên phiếu */
function buildExercises(qs: Question[]): Ex[] {
  const sorted = [...qs].sort((a, b) => (a.worksheet_no ?? 1e9) - (b.worksheet_no ?? 1e9) || a.position - b.position || a.id - b.id);
  const out: Ex[] = []; const loose = new Map<string, Ex>();
  for (const q of sorted) {
    const k = keyOf(q);
    if (q.worksheet_no == null) { // câu không có số trên phiếu: gom theo dạng
      const ex = loose.get(k); if (ex) { ex.items.push(q); continue; }
      const nx = { key: k, items: [q] }; loose.set(k, nx); out.push(nx); continue;
    }
    const last = out.at(-1);
    if (last && last.key === k) last.items.push(q); else out.push({ key: k, items: [q] });
  }
  return out;
}

/** Ghép các câu của đoạn văn, đánh số lại chỗ trống (1), (2)… theo bài tập */
function passageOf(ex: Ex) {
  const map = new Map<number, number>();
  ex.items.forEach((q, i) => { if (q.worksheet_no != null) map.set(q.worksheet_no, i + 1); });
  const seen = new Set<string>(); const parts: string[] = [];
  for (const q of ex.items) { const p = (q.passage || '').trim(); if (p && !seen.has(p)) { seen.add(p); parts.push(p); } }
  const text = parts.join(' ').replace(/\((\d+)\)/g, (m, d) => map.has(+d) ? `(${map.get(+d)})` : m);
  return text.split(/(\(\d+\)\s*_{2,})/).map((s, i) => /^\(\d+\)\s*_{2,}$/.test(s)
    ? <span key={i} className="ws-gap">{s.match(/\(\d+\)/)![0]} ______</span> : <span key={i}>{s}</span>);
}

function blanks(s: string) {
  return s.split(/(\(\d+\)\s*_{2,}|_{3,})/).map((p, i) => /^(\(\d+\)\s*)?_{2,}$/.test(p) ? <span key={i} className="ws-blank">______</span> : <span key={i}>{p}</span>);
}

function cols(opts: string[]) {
  const m = Math.max(...opts.map(o => o.length));
  return m <= 16 ? 'c4' : m <= 34 ? 'c2' : 'c1';
}

export function Practice({ qs, edit }: { qs: Question[]; edit?: EditCtx }) {
  const [show0, setShow] = useState(false);
  const [open, setOpen] = useState<number | 'new' | null>(null);
  const show = show0 || !!edit;
  const done = (m: string, k?: 'ok' | 'err') => { setOpen(null); edit?.onSaved(m, k); };
  const exercises = useMemo(() => buildExercises(qs.filter(q => q.kind === 'mcq' && q.options?.length === 4)), [qs]);
  const nextPos = qs.reduce((m, q) => Math.max(m, q.position), 0) + 1;
  const adder = edit && (open === 'new'
    ? <QuestionEditor lessonId={edit.lessonId} q={null} position={nextPos} onSaved={done} onCancel={() => setOpen(null)} />
    : <button className="btn ghost ed-add" onClick={() => setOpen('new')}><Icon name="plus" size={18} />Thêm câu hỏi</button>);
  if (!exercises.length) return <>{!edit && <p className="empty">Bài này chưa có câu hỏi trắc nghiệm.</p>}{adder}</>;
  return (
    <div className="ws-practice">
      <div className="ws-practice-head">
        <h2>Practice exercise</h2>
        {!edit && <button className={'btn small ' + (show ? 'good' : 'ghost')} onClick={() => setShow(v => !v)} aria-pressed={show}>
          <Icon name={show ? 'check' : 'eye'} size={16} />{show ? 'Đang hiện đáp án' : 'Hiện đáp án'}
        </button>}
      </div>
      {exercises.map((ex, ei) => {
        const kind = kindOf(ex.key);
        return (
          <section key={ex.key + ei} className="ws-ex">
            <h3><span>Exercise {ei + 1}.</span> {TITLE[kind] || 'Choose the best answer A, B, C or D.'}</h3>
            {kind === 'read' && <p className="ws-passage">{passageOf(ex)}</p>}
            <ol className="ws-qs">
              {ex.items.map((q, i) => edit && open === q.id ? (
                <li key={q.id} className="ed-li"><p className="ws-q"><b>Question {i + 1}.</b></p>
                  <QuestionEditor lessonId={edit.lessonId} q={q} position={q.position} onSaved={done} onCancel={() => setOpen(null)} /></li>
              ) : (
                <li key={q.id} {...(edit ? { className: 'ed-click' + (blankQ(q) ? ' ed-draft' : ''), onClick: () => setOpen(q.id), title: 'Bấm để sửa câu này' } : {})}>
                  <p className="ws-q"><b>Question {i + 1}.</b> {q.prompt ? blanks(q.prompt) : kind === 'read' && edit ? <span className="muted">{q.passage}</span> : null}
                    {edit && blankQ(q) && <span className="chip warn" style={{ marginLeft: 8 }}>Nháp · chưa chọn đáp án</span>}
                    {edit && <span className="ed-pen" aria-hidden="true"><Icon name="edit" size={16} /></span>}</p>
                  <div className={'ws-opts ' + cols(q.options!)}>
                    {q.options!.map((o, k) => (
                      <span key={k} className={show && k === q.answer && !blankQ(q) ? 'ok' : ''}>
                        <b>{LET[k]}.</b> {o}{show && k === q.answer && !blankQ(q) && <Icon name="check" size={16} />}
                      </span>
                    ))}
                  </div>
                  {show && q.explanation && <p className="ws-exp">{q.explanation}</p>}
                </li>
              ))}
            </ol>
          </section>
        );
      })}
      {adder}
    </div>
  );
}
