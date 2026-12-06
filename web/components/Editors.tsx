'use client';
/* Ô sửa từ vựng và câu hỏi A–D dùng chung cho trang Soạn bài và sửa ngay trên trang bài học */
import { useState } from 'react';
import { sb } from '@/lib/supabase';
import { LETTERS } from '@/lib/util';
import { CAT, type Question, type Vocab } from '@/lib/types';
import { EmojiField, MediaField } from './Media';

type Done = (msg: string, kind?: 'ok' | 'err') => void;

// ---------------- Từ vựng ----------------
type VDraft = { word: string; pos: string; ipa: string; meaning_vi: string; example: string; image_url: string; video_url: string; audio_url: string; emoji: string };
const vDraft = (v?: Vocab | null): VDraft => ({
  word: v?.word || '', pos: v?.pos || '', ipa: v?.ipa || '', meaning_vi: v?.meaning_vi || '', example: v?.example || '',
  image_url: v?.image_url || '', video_url: v?.video_url || '', audio_url: v?.audio_url || '', emoji: v?.emoji || '',
});

/** Form thêm/sửa một từ. v = null là thêm mới (ở vị trí `position`). */
export function VocabEditor({ lessonId, v, position, onSaved, onCancel, compact }: {
  lessonId: string; v: Vocab | null; position: number; onSaved: Done; onCancel: () => void; compact?: boolean;
}) {
  const [f, setF] = useState<VDraft>(() => vDraft(v));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [more, setMore] = useState(!compact);
  const set = (k: keyof VDraft) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    if (!f.word.trim()) { setErr('Hãy nhập từ.'); return; }
    if (!f.meaning_vi.trim()) { setErr('Hãy nhập nghĩa.'); return; }
    setBusy(true); setErr('');
    const row = Object.fromEntries(Object.entries(f).map(([k, x]) => [k, x.trim() || (['video_url', 'emoji'].includes(k) ? null : '')]));
    const { error } = v ? await sb.from('vocab_items').update(row).eq('id', v.id) : await sb.from('vocab_items').insert({ ...row, lesson_id: lessonId, position });
    setBusy(false);
    if (error) setErr('Không lưu được: ' + error.message); else onSaved(v ? `Đã lưu “${f.word.trim()}”.` : `Đã thêm “${f.word.trim()}”.`);
  };
  const del = async () => {
    if (!v || !confirm(`Xóa từ “${v.word}”?`)) return;
    setBusy(true); const { error } = await sb.from('vocab_items').delete().eq('id', v.id); setBusy(false);
    if (error) setErr('Không xóa được: ' + error.message); else onSaved(`Đã xóa “${v.word}”.`);
  };
  return (
    <form className="ed-card stack" onSubmit={e => { e.preventDefault(); save(); }} onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}>
      <div className="g4">
        <label className="f">Từ<input className="in" value={f.word} onChange={set('word')} autoFocus /></label>
        <label className="f">Loại từ<input className="in" value={f.pos} onChange={set('pos')} placeholder="n., v., adj." /></label>
        <label className="f">Phiên âm<input className="in" value={f.ipa} onChange={set('ipa')} placeholder="/…/" /></label>
        <label className="f">Nghĩa<input className="in" value={f.meaning_vi} onChange={set('meaning_vi')} /></label>
        <label className="f full">Câu ví dụ<input className="in" value={f.example} onChange={set('example')} /></label>
        {more ? <>
          <div style={{ gridColumn: 'span 2' }}><MediaField kind="image" folder={`vocab/${lessonId}`} value={f.image_url} onChange={u => setF({ ...f, image_url: u })} /></div>
          <div style={{ gridColumn: 'span 2' }}><MediaField kind="video" folder={`vocab/${lessonId}`} value={f.video_url} onChange={u => setF({ ...f, video_url: u })} /></div>
          <div style={{ gridColumn: 'span 2' }}><EmojiField value={f.emoji} onChange={u => setF({ ...f, emoji: u })} /></div>
          <div style={{ gridColumn: 'span 2' }}><MediaField kind="audio" folder={`vocab/${lessonId}`} value={f.audio_url} onChange={u => setF({ ...f, audio_url: u })} /></div>
        </> : <button type="button" className="btn ghost small full" style={{ justifySelf: 'start' }} onClick={() => setMore(true)}>
          + Ảnh, video, emoji, ghi âm{[f.image_url && 'có ảnh', f.video_url && 'có video', f.emoji, f.audio_url && 'có ghi âm'].filter(Boolean).map(x => ' · ' + x).join('')}</button>}
      </div>
      {err && <span className="msg err">{err}</span>}
      <div className="row">
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Đang lưu…' : v ? 'Lưu' : 'Thêm từ'}</button>
        <button className="btn ghost" type="button" onClick={onCancel}>Hủy</button>
        {v && <button className="btn danger small" type="button" onClick={del} disabled={busy} style={{ marginLeft: 'auto' }}>Xóa từ</button>}
      </div>
    </form>
  );
}

// ---------------- Câu hỏi A–D ----------------
type QDraft = { category: string; points: number; prompt: string; options: string[]; answer: number; explanation: string; passage: string };
const qDraft = (q: Question | null, category: string): QDraft => ({
  category: q?.category || category, points: q?.points || 200, prompt: q?.prompt || '', options: [0, 1, 2, 3].map(i => q?.options?.[i] || ''),
  answer: q?.status === 'draft' && q?.source !== 'ai' ? -1 : q?.answer ?? 0, explanation: q?.explanation || '', passage: q?.passage || '',
});

/** Form thêm/sửa một câu trắc nghiệm A–D. q = null là thêm mới. */
export function QuestionEditor({ lessonId, q, position, category = 'vocab', onSaved, onCancel }: {
  lessonId: string; q: Question | null; position: number; category?: string; onSaved: Done; onCancel: () => void;
}) {
  const [f, setF] = useState<QDraft>(() => qDraft(q, category));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const hasPassage = !!q?.passage_label || !!q?.passage;
  const save = async () => {
    const row = { kind: 'mcq' as const, category: f.category, points: f.points, prompt: f.prompt.trim(), options: f.options.map(o => o.trim()), answer: f.answer, answer_text: null, explanation: f.explanation.trim(), ...(hasPassage ? { passage: f.passage.trim() || null } : {}) };
    if (!row.prompt && !(hasPassage && f.passage.trim())) { setErr('Hãy nhập câu hỏi.'); return; }
    if (row.options.some(o => !o)) { setErr('Cần đủ 4 phương án A–D.'); return; }
    if (f.answer < 0) { setErr('Hãy chọn đáp án đúng (nút tròn cạnh phương án).'); return; }
    setBusy(true); setErr('');
    const { error } = q ? await sb.from('questions').update({ ...row, status: 'ready' }).eq('id', q.id) : await sb.from('questions').insert({ ...row, lesson_id: lessonId, position, status: 'ready' });
    setBusy(false);
    if (error) setErr('Không lưu được: ' + error.message); else onSaved(q ? 'Đã lưu câu hỏi.' : 'Đã thêm câu hỏi.');
  };
  const del = async () => {
    if (!q || !confirm('Xóa câu hỏi này?')) return;
    setBusy(true); const { error } = await sb.from('questions').delete().eq('id', q.id); setBusy(false);
    if (error) setErr('Không xóa được: ' + error.message); else onSaved('Đã xóa câu hỏi.');
  };
  return (
    <form className="ed-card stack" onSubmit={e => { e.preventDefault(); save(); }} onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}>
      {hasPassage && <label className="f">Câu trong đoạn văn (ghi chỗ trống dạng (29) ______)<textarea className="in" rows={2} value={f.passage} onChange={e => setF({ ...f, passage: e.target.value })} /></label>}
      <label className="f">Câu hỏi (dùng ______ cho chỗ trống){hasPassage && ' — có thể để trống'}<textarea className="in" rows={2} value={f.prompt} onChange={e => setF({ ...f, prompt: e.target.value })} autoFocus={!hasPassage} /></label>
      <div className="ed-opts">
        {f.options.map((o, i) => <label key={i} className={'ed-opt' + (f.answer === i ? ' on' : '')}>
          <input type="radio" name={`ans-${q?.id ?? 'new'}`} checked={f.answer === i} onChange={() => setF({ ...f, answer: i })} aria-label={`Đáp án đúng là ${LETTERS[i]}`} />
          <b>{LETTERS[i]}</b><input className="in" value={o} onChange={e => setF({ ...f, options: f.options.map((x, j) => (j === i ? e.target.value : x)) })} placeholder={`Phương án ${LETTERS[i]}`} /></label>)}
      </div>
      <span className="small muted">Chọn nút tròn cạnh phương án đúng.</span>
      <div className="g4">
        <label className="f full">Giải thích (không bắt buộc)<input className="in" value={f.explanation} onChange={e => setF({ ...f, explanation: e.target.value })} /></label>
        {!hasPassage && <label className="f">Dạng<select className="in" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{Object.entries(CAT).filter(([k]) => !['speak', 'read'].includes(k)).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select></label>}
        <label className="f">Điểm (độ khó)<select className="in" value={f.points} onChange={e => setF({ ...f, points: +e.target.value })}>{[100, 200, 300].map(p => <option key={p} value={p}>{p}</option>)}</select></label>
      </div>
      {err && <span className="msg err">{err}</span>}
      <div className="row">
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Đang lưu…' : q ? 'Lưu' : 'Thêm câu'}</button>
        <button className="btn ghost" type="button" onClick={onCancel}>Hủy</button>
        {q && <button className="btn danger small" type="button" onClick={del} disabled={busy} style={{ marginLeft: 'auto' }}>Xóa câu</button>}
      </div>
    </form>
  );
}
